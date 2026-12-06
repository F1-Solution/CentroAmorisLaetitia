#!/bin/sh
# Comandi dell'agente sul server (1F-W5, DR-456): l'unico programma che la chiave SSH dell'account `agente` può eseguire.
#
# Installazione (HO-076): copia di root in /opt/amoris/agente/amoris-agente (root:root 0755), comando forzato in
# authorized_keys (authorized_keys.esempio) e una sola regola di sudo (sudoers.esempio). Mai la copia dentro `rilasci/`.
# Da `agente` valida il comando e si rilancia con sudo; da root (sudo o unità di systemd) rivalida ed esegue.
# Uscita standard: righe d'esito senza dati personali né segreti; l'uscita di docker va nel registro sul server.
# Codici: 0 riuscito, 64 comando rifiutato, 75 un altro comando del backup è in corso, 78 configurazione
# mancante o non valida, altri = codice del passo fallito.
set -u
umask 022
# Ambiente fisso anche fuori da sudo (unità di systemd): niente configurazioni di docker o compose ereditate.
unset IFS CDPATH ENV BASH_ENV DOCKER_CONFIG DOCKER_HOST DOCKER_CONTEXT COMPOSE_FILE COMPOSE_PROJECT_NAME \
  COMPOSE_PROFILES COMPOSE_ENV_FILES
LC_ALL=C
HOME=/root
PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin
export LC_ALL HOME PATH

VERSIONE=1
SE=/opt/amoris/agente/amoris-agente
RADICE=/opt/amoris
UNITA=/etc/systemd/system
BLOCCO=/run/lock/amoris-agente-backup.lock
# Durata massima di un comando di docker (secondi); oltre, il comando si ferma con 124.
DURATA_MAX=10800

rifiuta() {
  printf 'amoris-agente: comando non consentito\n' >&2
  exit 64
}

# Solo minuscole, cifre, trattino e spazi singoli, al più 64 caratteri e 3 parole: mai valutato da una shell.
valida() {
  [ -n "$1" ] || rifiuta
  [ ${#1} -le 64 ] || rifiuta
  case $1 in
    *[!abcdefghijklmnopqrstuvwxyz0123456789' '-]* | ' '* | *' ' | *'  '* | -*) rifiuta ;;
  esac
}

if [ "$(id -u)" -ne 0 ]; then
  CMD=${SSH_ORIGINAL_COMMAND-}
  valida "$CMD"
  exec sudo -n "$SE" "$CMD"
fi

[ $# -eq 1 ] || rifiuta
CMD=$1
valida "$CMD"
set -f
# shellcheck disable=SC2086
set -- $CMD
set +f
[ $# -le 3 ] || rifiuta
VERBO=$1
shift

json_ko() {
  printf '{"comando":"%s","esito":"errore","codice":%s,"passo":"%s"}\n' "$VERBO" "$1" "$2"
  exit "$1"
}

ambiente() {
  case ${1-} in production | staging) ;; *) rifiuta ;; esac
}

# Registro di questa esecuzione: cartella 700, file 600, mai stampato; i registri oltre 30 giorni si cancellano.
REG=
registro() {
  mkdir -p "$RADICE/agente/registri" && chmod 700 "$RADICE/agente/registri" || json_ko 74 registro
  find "$RADICE/agente/registri" -maxdepth 1 -type f -name '*.log' -mtime +30 -delete 2>/dev/null
  REG=$RADICE/agente/registri/$(date -u +%Y%m%dT%H%M%SZ)-$VERBO.log
  (umask 077 && : >>"$REG") || json_ko 74 registro
}

# Un solo comando del backup alla volta, anche fra timer e sessioni SSH.
blocca() {
  exec 9>"$BLOCCO" || json_ko 74 blocco
  flock -n 9 || json_ko 75 occupato
}

# Compose dell'ambiente dalla cartella reale del rilascio in uso, come rilascia.sh e il README §3.
dc() {
  amb=$1
  shift
  ril=$(readlink -f "$RADICE/rilasci/$amb/corrente") || json_ko 78 rilascio
  case $ril in "$RADICE/rilasci/$amb/"*) ;; *) json_ko 78 rilascio ;; esac
  [ -f "$ril/infra/deploy/compose.yml" ] && [ -f "$ril/rilascio.env" ] || json_ko 78 rilascio
  [ -r "$RADICE/segreti/$amb.env" ] || json_ko 78 segreti
  timeout "$DURATA_MAX" docker compose -f "$ril/infra/deploy/compose.yml" --env-file "$RADICE/segreti/$amb.env" \
    --env-file "$ril/rilascio.env" "$@" 2>>"$REG" </dev/null
}

# Servizio `backup` di produzione (DR-372): stampa solo le righe JSON del servizio, il resto va nel registro.
servizio_backup() {
  blocca
  registro
  out=$(dc production --profile backup run --rm -T "$@")
  rc=$?
  printf '%s\n' "$out" | grep '^{"' || true
  printf '%s\n' "$out" | grep -v '^{"' >>"$REG"
  return $rc
}

# Valore di una sola chiave del file dei segreti, senza leggere né stampare il resto.
segreto() {
  sed -n "s/^$1=//p" "$RADICE/segreti/production.env" | tr -d '\r' | tail -n 1 |
    sed "s/^\"\(.*\)\"\$/\1/;s/^'\(.*\)'\$/\1/"
}

unita() {
  # $1 nome, $2 descrizione, $3 verbo, $4 calendario
  cat >"$UNITA/$1.service" <<EOF
[Unit]
Description=$2 (DR-456, scritta da amoris-agente $VERSIONE)
Requires=docker.service amoris-backup-out-production.service
After=docker.service network-online.target amoris-backup-out-production.service
Wants=network-online.target

[Service]
Type=oneshot
ExecStart=$SE $3
TimeoutStartSec=3h
EOF
  cat >"$UNITA/$1.timer" <<EOF
[Unit]
Description=$2, calendario (DR-456)

[Timer]
OnCalendar=$4
Persistent=true

[Install]
WantedBy=timers.target
EOF
  chmod 644 "$UNITA/$1.service" "$UNITA/$1.timer"
}

case $VERBO in
  versione)
    [ $# -eq 0 ] || rifiuta
    printf '{"comando":"versione","versione":%s}\n' "$VERSIONE"
    ;;

  stato)
    [ $# -eq 1 ] || rifiuta
    ambiente "$1"
    registro
    dc "$1" ps -a --format '{{.Service}} {{.State}} {{.Health}}' || json_ko $? compose
    ;;

  backup)
    [ $# -eq 0 ] || rifiuta
    servizio_backup backup backup
    ;;

  check)
    [ $# -eq 0 ] || rifiuta
    servizio_backup --no-deps backup check
    ;;

  esito)
    [ $# -eq 1 ] || rifiuta
    case $1 in backup | check | init | restore) ;; *) rifiuta ;; esac
    servizio_backup --no-deps --entrypoint cat backup "/backup/state/last-$1.json"
    ;;

  timer)
    [ $# -eq 1 ] || rifiuta
    case $1 in
      installa)
        # Backup ogni giorno alle 02:00, prima del riavvio delle 04:30 (DR-437) e delle istantanee delle 05:00
        # (DR-452); check il lunedì alle 03:00, a backup finito. Se si sovrappongono, il blocco ferma il secondo (75).
        unita amoris-backup "Backup giornaliero di produzione" backup '*-*-* 02:00:00' &&
          unita amoris-backup-check "Check settimanale del backup" check 'Mon *-*-* 03:00:00' ||
          json_ko 73 unita
        systemctl daemon-reload || json_ko $? daemon-reload
        systemctl enable --now amoris-backup.timer amoris-backup-check.timer >/dev/null 2>&1 ||
          json_ko 1 enable
        printf '{"comando":"timer installa","esito":"ok","versione":%s}\n' "$VERSIONE"
        ;;
      stato)
        systemctl list-timers --all --no-pager 'amoris-*'
        for u in amoris-backup amoris-backup-check; do
          printf '%s %s\n' "$u" "$(systemctl show -p Result -p ExecMainStatus --value "$u.service" | tr '\n' ' ')"
        done
        ;;
      *) rifiuta ;;
    esac
    ;;

  journal)
    [ $# -eq 0 ] || rifiuta
    journalctl -u amoris-backup.service -u amoris-backup-check.service -n 40 --no-pager -o cat
    ;;

  istantanee)
    # Il sotto-account del server non deve vedere le istantanee (DR-438): se le vedesse, non prova a cancellarle.
    [ $# -eq 1 ] && [ "$1" = confine ] || rifiuta
    registro
    host=$(segreto BACKUP_SFTP_HOST)
    user=$(segreto BACKUP_SFTP_USER)
    port=$(segreto BACKUP_SFTP_PORT)
    key=$(segreto BACKUP_SSH_KEY_PATH)
    kh=$(segreto BACKUP_KNOWN_HOSTS_PATH)
    # Valori ammessi prima di diventare argomenti di sftp: niente opzioni, spazi o caratteri di shell.
    for v in "$host" "$user"; do
      case $v in '' | -* | *[!ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789._-]*) json_ko 78 configurazione ;; esac
    done
    case ${port:=23} in *[!0123456789]* | 0*) json_ko 78 configurazione ;; esac
    for v in "$key" "$kh"; do
      case $v in /etc/amoris/*) ;; *) json_ko 78 configurazione ;; esac
      case $v in *[!ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789/._-]* | *..*) json_ko 78 configurazione ;; esac
    done
    sf() {
      printf 'ls %s\n' "$1" | sftp -F /dev/null -b - -q -P "$port" -i "$key" -o BatchMode=yes -o IdentitiesOnly=yes \
        -o StrictHostKeyChecking=yes -o UserKnownHostsFile="$kh" -- "$user@$host" >"$REG.sf" 2>&1
      r=$?
      cat "$REG.sf" >>"$REG"
      return $r
    }
    # Controllo positivo: senza accesso alla propria cartella la prova non dice nulla.
    sf . || { rm -f "$REG.sf"; json_ko 1 accesso; }
    for d in /.zfs/snapshot /.zfs; do
      if sf "$d"; then
        rm -f "$REG.sf"
        printf '{"comando":"istantanee confine","esito":"errore","visibile":"%s"}\n' "$d"
        exit 1
      fi
      # Il rifiuto deve venire dal server, non da una connessione caduta.
      if ! grep -qi 'not found\|no such file\|permission denied' "$REG.sf"; then
        rm -f "$REG.sf"
        json_ko 1 rete
      fi
    done
    rm -f "$REG.sf"
    printf '{"comando":"istantanee confine","esito":"ok","visibili":false}\n'
    ;;

  *) rifiuta ;;
esac
