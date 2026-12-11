#!/bin/sh
# Comandi dell'agente sul server (1F-W5, DR-456): l'unico programma che la chiave SSH dell'account `agente` può eseguire.
#
# Installazione (HO-076): copia di root in /opt/amoris/agente/amoris-agente (root:root 0755), comando forzato in
# authorized_keys (authorized_keys.esempio) e una sola regola di sudo (sudoers.esempio). Mai la copia dentro `rilasci/`.
# Da `agente` valida il comando e si rilancia con sudo; da root (sudo o unità di systemd) rivalida ed esegue.
# Uscita standard: righe d'esito senza dati personali né segreti; l'uscita di docker va nel registro sul server.
# Come root esegue il compose.yml e le immagini del rilascio in uso: rischio accettato da DR-458.
# Codici: 0 riuscito, 64 comando rifiutato, 75 un altro comando del backup è in corso, 78 configurazione
# mancante o non valida, altri = codice del passo fallito.
set -u
umask 022
# Ambiente fisso anche fuori da sudo (unità di systemd): niente configurazioni di docker o compose ereditate.
unset IFS CDPATH ENV BASH_ENV DOCKER_CONFIG DOCKER_HOST DOCKER_CONTEXT COMPOSE_FILE COMPOSE_PROJECT_NAME \
  COMPOSE_PROFILES COMPOSE_ENV_FILES SSH_ASKPASS SSH_ASKPASS_REQUIRE DISPLAY
LC_ALL=C
HOME=/root
PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin
export LC_ALL HOME PATH

VERSIONE=9
SE=/opt/amoris/agente/amoris-agente
ASKPASS=/opt/amoris/agente/amoris-askpass
RADICE=/opt/amoris
SEGRETI=$RADICE/segreti/production.env
CHIAVI=/etc/amoris/backup-chiavi
UNITA=/etc/systemd/system
BLOCCO=/run/lock/amoris-agente-backup.lock
BLOCCO_SEGRETI=/run/lock/amoris-agente-segreti.lock
# Utente del contenitore `backup`, che deve leggere chiave e known_hosts (README §8).
UID_BACKUP=10003
# Repository di prova (DR-410, DR-472): destinazione e known_hosts propri, chiave del server riusata.
PROVA_ENV=$RADICE/segreti/prova.env
PROVA_DIR=/etc/amoris/backup-prova
# File temporanei (0700): mai fuori da /run, cancellati all'uscita.
TEMP_DIR=/run/amoris-agente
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

# File temporaneo in uso (cancellato all'uscita), terzo file d'ambiente del compose e ingresso standard di dc.
TMP_F=
ENV_EXTRA=
DC_IN=/dev/null
trap 'rm -f "$TMP_F"' EXIT
trap 'exit 1' HUP INT TERM

json_ok() {
  printf '{"comando":"%s","esito":"ok"%s}\n' "$CMD" "${1-}"
}

json_ko() {
  printf '{"comando":"%s","esito":"errore","codice":%s,"passo":"%s"}\n' "$CMD" "$1" "$2"
  exit "$1"
}

ambiente() {
  case ${1-} in production | staging) ;; *) rifiuta ;; esac
}

# Registro di questa esecuzione: cartella 700, file 600, mai stampato; i registri oltre 30 giorni si cancellano.
REG=
registro() {
  mkdir -p "$RADICE/agente/registri" && chmod 700 "$RADICE/agente/registri" || json_ko 74 registro
  find "$RADICE/agente/registri" -maxdepth 1 -type f -name '*.log*' -mtime +30 -delete 2>/dev/null
  REG=$RADICE/agente/registri/$(date -u +%Y%m%dT%H%M%SZ)-$VERBO.log
  (umask 077 && : >>"$REG") || json_ko 74 registro
}

# Un solo comando del backup alla volta, anche fra timer e sessioni SSH.
blocca() {
  exec 9>"$BLOCCO" || json_ko 74 blocco
  flock -n 9 || json_ko 75 occupato
}

# Un solo comando alla volta su file dei segreti e chiavi del backup.
blocca_segreti() {
  exec 8>"$BLOCCO_SEGRETI" || json_ko 74 blocco
  flock -n 8 || json_ko 75 occupato
}

# Cartella reale del rilascio in uso di un ambiente, mai fuori da rilasci/<ambiente>/.
rilascio() {
  ril=$(readlink -f "$RADICE/rilasci/$1/corrente") || json_ko 78 rilascio
  case $ril in "$RADICE/rilasci/$1/"*) ;; *) json_ko 78 rilascio ;; esac
  [ -f "$ril/infra/deploy/compose.yml" ] && [ -f "$ril/rilascio.env" ] || json_ko 78 rilascio
  printf '%s\n' "$ril"
}

# Compose dell'ambiente dalla cartella reale del rilascio in uso, come rilascia.sh e il README §3.
dc() {
  amb=$1
  shift
  ril=$(rilascio "$amb") || { printf '%s\n' "$ril"; exit 78; }
  [ -r "$RADICE/segreti/$amb.env" ] || json_ko 78 segreti
  # Il terzo file d'ambiente prevale sui due di sempre; DC_IN è l'ingresso standard del comando.
  [ -z "$ENV_EXTRA" ] || set -- --env-file "$ENV_EXTRA" "$@"
  timeout "$DURATA_MAX" docker compose -f "$ril/infra/deploy/compose.yml" --env-file "$RADICE/segreti/$amb.env" \
    --env-file "$ril/rilascio.env" "$@" 2>>"$REG" <"$DC_IN"
}

# Servizio `backup` di un ambiente (DR-372): stampa solo le righe JSON del servizio, il resto va nel registro.
servizio_in() {
  amb_s=$1
  shift
  blocca
  registro
  out=$(dc "$amb_s" --profile backup run --rm -T "$@")
  rc=$?
  printf '%s\n' "$out" | grep '^{"' || true
  printf '%s\n' "$out" | grep -v '^{"' >>"$REG"
  return $rc
}

servizio_backup() {
  servizio_in production "$@"
}

# Valore di una sola chiave del file dei segreti, senza leggere né stampare il resto.
segreto() {
  sed -n "s/^$1=//p" "$SEGRETI" | tr -d '\r' | tail -n 1 |
    sed "s/^\"\(.*\)\"\$/\1/;s/^'\(.*\)'\$/\1/;s/^[[:space:]]*\$//"
}

# Scrive una chiave del file dei segreti senza stamparla: completa la riga esistente o la aggiunge.
# I valori arrivano già validati (niente `|`, spazi o a capo); sed -i conserva proprietario e permessi.
# Il valore non passa mai negli argomenti di un processo (/proc/*/cmdline): a sed arriva sull'ingresso standard
# da printf, che è un comando interno della shell.
imposta() {
  if grep -q "^$1=" "$SEGRETI"; then
    printf 's|^%s=.*|%s=%s|\n' "$1" "$1" "$2" | sed -i -f - "$SEGRETI" || json_ko 73 segreti
  else
    # Una riga nuova non si incolla mai all'ultima, se il file non termina con un a capo.
    if [ -s "$SEGRETI" ] && [ "$(tail -c 1 "$SEGRETI" | od -An -c | tr -d ' ')" != '\n' ]; then
      printf '\n' >>"$SEGRETI" || json_ko 73 segreti
    fi
    printf '%s=%s\n' "$1" "$2" >>"$SEGRETI" || json_ko 73 segreti
  fi
}

# Destinazione SFTP dal file dei segreti, controllata prima di diventare argomento di ssh o sftp.
destinazione() {
  host=$(segreto BACKUP_SFTP_HOST)
  user=$(segreto BACKUP_SFTP_USER)
  port=$(segreto BACKUP_SFTP_PORT)
  key=$(segreto BACKUP_SSH_KEY_PATH)
  kh=$(segreto BACKUP_KNOWN_HOSTS_PATH)
  for v in "$host" "$user"; do
    case $v in '' | -* | *[!ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789._-]*) json_ko 78 configurazione ;; esac
  done
  case ${port:=23} in *[!0123456789]* | 0*) json_ko 78 configurazione ;; esac
  for v in "$key" "$kh"; do
    case $v in /etc/amoris/*) ;; *) json_ko 78 configurazione ;; esac
    case $v in *[!ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789/._-]* | *..*) json_ko 78 configurazione ;; esac
  done
}

# File d'ambiente temporaneo dello staging con le sole 7 chiavi del repository vero (DR-412); i valori solo con printf.
# Con `percorsi` solo chiave e known_hosts, che il Compose interpola: niente password per `riferimento`.
env_staging() {
  destinazione
  if [ "${1-}" = percorsi ]; then
    install -d -o root -g root -m 0700 "$TEMP_DIR" || json_ko 73 cartella
    TMP_F=$(umask 077 && mktemp "$TEMP_DIR/staging.XXXXXX") || json_ko 73 temporaneo
    printf 'BACKUP_SSH_KEY_PATH=%s\nBACKUP_KNOWN_HOSTS_PATH=%s\n' "$key" "$kh" >"$TMP_F" || json_ko 73 temporaneo
    ENV_EXTRA=$TMP_F
    return 0
  fi
  sp=$(segreto BACKUP_SFTP_PATH)
  rp=$(segreto RESTIC_PASSWORD)
  case $sp in '' | . | .. | *[!ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789._-]*) json_ko 78 configurazione ;; esac
  case $rp in *[!0123456789abcdef]*) json_ko 78 configurazione ;; esac
  [ ${#rp} -eq 64 ] || json_ko 78 configurazione
  install -d -o root -g root -m 0700 "$TEMP_DIR" || json_ko 73 cartella
  TMP_F=$(umask 077 && mktemp "$TEMP_DIR/staging.XXXXXX") || json_ko 73 temporaneo
  {
    printf 'RESTIC_PASSWORD=%s\n' "$rp"
    printf 'BACKUP_SFTP_HOST=%s\n' "$host"
    printf 'BACKUP_SFTP_PORT=%s\n' "$port"
    printf 'BACKUP_SFTP_USER=%s\n' "$user"
    printf 'BACKUP_SFTP_PATH=%s\n' "$sp"
    printf 'BACKUP_SSH_KEY_PATH=%s\n' "$key"
    printf 'BACKUP_KNOWN_HOSTS_PATH=%s\n' "$kh"
  } >"$TMP_F" || json_ko 73 temporaneo
  rp=
  ENV_EXTRA=$TMP_F
}

# Un comando sftp in modalità batch con la chiave del server; l'uscita resta in $REG.sf e nel registro.
sf() {
  printf '@%s\n' "$1" | sftp -F /dev/null -b - -q -P "$port" -i "$key" -o BatchMode=yes -o IdentitiesOnly=yes \
    -o StrictHostKeyChecking=yes -o UserKnownHostsFile="$kh" -o GlobalKnownHostsFile=/dev/null -- "$user@$host" >"$REG.sf" 2>&1
  r=$?
  cat "$REG.sf" >>"$REG"
  return $r
}

impronta() {
  ssh-keygen -lf "$1" 2>/dev/null | awk 'NR == 1 { print $2 }'
}

# Unità di systemd con contenuto costante; $1 nome, $2 descrizione, $3 dipendenze, $4 comando, $5 calendario.
unita() {
  cat >"$UNITA/$1.service" <<EOF || json_ko 73 unita
[Unit]
Description=$2 (DR-456, scritta da amoris-agente $VERSIONE)
Requires=docker.service $3
After=docker.service network-online.target $3
Wants=network-online.target

[Service]
Type=oneshot
ExecStart=$SE "$4"
TimeoutStartSec=3h
EOF
  cat >"$UNITA/$1.timer" <<EOF || json_ko 73 unita
[Unit]
Description=$2, calendario (DR-456)

[Timer]
$5
Persistent=true

[Install]
WantedBy=timers.target
EOF
  chmod 644 "$UNITA/$1.service" "$UNITA/$1.timer"
}

attiva() {
  systemctl daemon-reload || json_ko $? daemon-reload
  systemctl enable --now "$@" >/dev/null 2>&1 || json_ko 1 enable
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
    dc "$1" ps -a --format '{{.Service}} {{.State}} {{.Health}} {{.ExitCode}}' || json_ko $? compose
    ;;

  backup)
    [ $# -eq 0 ] || rifiuta
    servizio_backup backup backup
    ;;

  check | init)
    [ $# -eq 0 ] || rifiuta
    servizio_backup --no-deps backup "$VERBO"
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
        # Il backup richiede il firewall di backup-out (HO-061 §6): senza la sua unità non partirebbe mai.
        [ -f "$UNITA/amoris-backup-out-production.service" ] || json_ko 78 firewall-mancante
        unita amoris-backup "Backup giornaliero di produzione" amoris-backup-out-production.service backup \
          'OnCalendar=*-*-* 02:00:00' &&
          unita amoris-backup-check "Check settimanale del backup" amoris-backup-out-production.service check \
            'OnCalendar=Mon *-*-* 03:00:00' || json_ko 73 unita
        attiva amoris-backup.timer amoris-backup-check.timer
        json_ok ",\"versione\":$VERSIONE"
        ;;
      stato)
        systemctl list-timers --all --no-pager 'amoris-*'
        for u in amoris-backup amoris-backup-check amoris-backup-out-production amoris-backup-out-staging \
          amoris-auth-purge-production amoris-auth-purge-staging; do
          printf '%s %s\n' "$u" "$(systemctl show -p Result -p ExecMainStatus --value "$u.service" | tr '\n' ' ')"
        done
        ;;
      *) rifiuta ;;
    esac
    ;;

  journal)
    [ $# -eq 0 ] || rifiuta
    journalctl -u amoris-backup.service -u amoris-backup-check.service -u 'amoris-backup-out-*' \
      -u 'amoris-auth-purge-*' -n 40 --no-pager -o cat
    ;;

  sottoaccount)
    # HO-059 §5: destinazione del backup nel file dei segreti, dal nome del sotto-account creato con l'API (DR-457).
    [ $# -eq 2 ] && [ "$1" = imposta ] || rifiuta
    printf '%s\n' "$2" | grep -Eqx 'u[0-9]{1,10}-sub[0-9]{1,3}' || rifiuta
    [ -w "$SEGRETI" ] || json_ko 78 segreti
    blocca_segreti
    attuale=$(segreto BACKUP_SFTP_USER)
    # Cambiare destinazione è un'azione di gestore, non dell'agente.
    [ -z "$attuale" ] || [ "$attuale" = "$2" ] || json_ko 78 gia-impostato
    imposta BACKUP_SFTP_USER "$2"
    imposta BACKUP_SFTP_HOST "$2.your-storagebox.de"
    imposta BACKUP_SFTP_PATH repo
    imposta BACKUP_SSH_KEY_PATH "$CHIAVI/ssh_key"
    imposta BACKUP_KNOWN_HOSTS_PATH "$CHIAVI/known_hosts"
    json_ok
    ;;

  password-repository)
    # HO-059 §8: nasce sul server e non si stampa mai (DR-456); l'utente la copia nel gestore e nelle copie cifrate.
    [ $# -eq 1 ] && [ "$1" = crea ] || rifiuta
    [ -w "$SEGRETI" ] || json_ko 78 segreti
    blocca_segreti
    if [ -n "$(segreto RESTIC_PASSWORD)" ]; then
      json_ok ',"password":"presente"'
    else
      pw=$(openssl rand -hex 32) && [ ${#pw} -eq 64 ] || json_ko 1 openssl
      imposta RESTIC_PASSWORD "$pw"
      pw=
      json_ok ',"password":"creata"'
    fi
    ;;

  ripristino)
    # DR-472: `restore latest` dal repository di prova (produzione) o da quello vero (staging, DR-412).
    [ $# -eq 1 ] || rifiuta
    case $1 in
      prova)
        [ -r "$PROVA_ENV" ] || json_ko 78 prova-assente
        ENV_EXTRA=$PROVA_ENV
        servizio_in production restore restore latest
        ;;
      staging)
        env_staging
        servizio_in staging restore restore latest
        ;;
      *) rifiuta ;;
    esac
    ;;

  riferimento)
    # DR-472: lo script del rilascio in uso gira nel servizio `backup` e stampa solo righe JSON.
    [ $# -eq 1 ] || rifiuta
    ambiente "$1"
    ril=$(rilascio "$1") || { printf '%s\n' "$ril"; exit 78; }
    [ -f "$ril/infra/deploy/agente/riferimento.sh" ] || json_ko 78 script
    [ "$1" != staging ] || env_staging percorsi
    DC_IN=$ril/infra/deploy/agente/riferimento.sh
    servizio_in "$1" --no-deps --entrypoint sh backup -s
    ;;

  prova)
    case ${1-} in
      imposta)
        # DR-472: destinazione del repository di prova; l'host deve avere la stessa chiave di quello di produzione.
        [ $# -eq 2 ] || rifiuta
        printf '%s\n' "$2" | grep -Eqx 'u[0-9]{1,10}-sub[0-9]{1,3}' || rifiuta
        registro
        destinazione
        [ -w "$SEGRETI" ] && [ "$kh" = "$CHIAVI/known_hosts" ] && [ -s "$kh" ] && [ "$key" = "$CHIAVI/ssh_key" ] ||
          json_ko 78 configurazione
        [ "$user" != "$2" ] || json_ko 78 stesso-sotto-account
        blocca_segreti
        [ ! -e "$PROVA_ENV" ] || json_ko 78 gia-impostato
        pw=$(head -c 200 | head -n 1 | tr -d '\r')
        case $pw in *[!0123456789abcdef]*) json_ko 78 password ;; esac
        [ ${#pw} -eq 64 ] || json_ko 78 password
        install -d -o root -g root -m 0700 "$TEMP_DIR" || json_ko 73 cartella
        TMP_F=$(umask 077 && mktemp "$TEMP_DIR/keyscan.XXXXXX") || json_ko 73 temporaneo
        nuovo=$2.your-storagebox.de
        ssh-keyscan -p 23 -t ed25519 -- "$nuovo" >"$TMP_F" 2>>"$REG" || json_ko 1 keyscan
        [ "$(grep -c -F "[$nuovo]:23 ssh-ed25519 " "$TMP_F")" -eq 1 ] && [ "$(wc -l <"$TMP_F")" -eq 1 ] || json_ko 1 keyscan
        imp=$(impronta "$TMP_F")
        [ -n "$imp" ] || json_ko 1 keyscan
        [ "$imp" = "$(impronta "$kh")" ] || json_ko 1 impronta-diversa
        install -d -o root -g root -m 0755 "$PROVA_DIR" &&
          install -o "$UID_BACKUP" -g "$UID_BACKUP" -m 0444 "$TMP_F" "$PROVA_DIR/known_hosts" || json_ko 73 known_hosts
        # prova.env nasce per ultimo e root-only: se manca, il comando si può ripetere.
        if ! (
          umask 077
          {
            printf 'BACKUP_SFTP_USER=%s\n' "$2"
            printf 'BACKUP_SFTP_HOST=%s\n' "$nuovo"
            printf 'BACKUP_SFTP_PORT=23\n'
            printf 'BACKUP_SFTP_PATH=repo\n'
            printf 'RESTIC_PASSWORD=%s\n' "$pw"
            printf 'BACKUP_SSH_KEY_PATH=%s\n' "$CHIAVI/ssh_key"
            printf 'BACKUP_KNOWN_HOSTS_PATH=%s\n' "$PROVA_DIR/known_hosts"
          } >"$PROVA_ENV"
        ); then
          rm -f "$PROVA_ENV"
          json_ko 73 prova
        fi
        pw=
        json_ok ",\"impronta\":\"$imp\""
        ;;
      cancella)
        [ $# -eq 1 ] || rifiuta
        blocca_segreti
        cancellato=false
        if [ -e "$PROVA_ENV" ] || [ -e "$PROVA_DIR" ]; then cancellato=true; fi
        rm -f "$PROVA_ENV" || json_ko 73 prova
        rm -rf "$PROVA_DIR" || json_ko 73 prova
        json_ok ",\"cancellato\":$cancellato"
        ;;
      *) rifiuta ;;
    esac
    ;;

  chiavi)
    [ $# -eq 1 ] || rifiuta
    if [ "$1" = pubblica ]; then
      # DR-472: la sola riga della chiave pubblica, per installarla nel sotto-account di prova.
      pubblica=$CHIAVI/ssh_key.pub
      [ -r "$pubblica" ] && [ "$(wc -l <"$pubblica")" -eq 1 ] || json_ko 78 chiave-pubblica
      riga=$(head -n 1 "$pubblica")
      case $riga in
        'ssh-ed25519 '*) ;;
        *) json_ko 78 chiave-pubblica ;;
      esac
      case $riga in *[!ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/=' '._@-]*) json_ko 78 chiave-pubblica ;; esac
      printf '%s\n' "$riga"
      exit 0
    fi
    # HO-059 §6: chiave SSH del sotto-account, senza frase d'accesso perché il backup parte da solo.
    [ "$1" = prepara ] || rifiuta
    install -d -o root -g root -m 0755 "$CHIAVI" || json_ko 73 cartella
    blocca_segreti
    stato_chiave=presente
    if [ -e "$CHIAVI/ssh_key" ] && [ ! -s "$CHIAVI/ssh_key.pub" ]; then
      ssh-keygen -y -f "$CHIAVI/ssh_key" >"$CHIAVI/ssh_key.pub" || json_ko 1 ssh-keygen
    fi
    if [ ! -e "$CHIAVI/ssh_key" ]; then
      ssh-keygen -q -t ed25519 -N '' -C amoris-backup -f "$CHIAVI/ssh_key" </dev/null || json_ko 1 ssh-keygen
      stato_chiave=creata
    fi
    chown "$UID_BACKUP:$UID_BACKUP" "$CHIAVI/ssh_key" "$CHIAVI/ssh_key.pub" &&
      chmod 0400 "$CHIAVI/ssh_key" && chmod 0444 "$CHIAVI/ssh_key.pub" || json_ko 73 permessi
    json_ok ",\"chiave\":\"$stato_chiave\",\"impronta\":\"$(impronta "$CHIAVI/ssh_key.pub")\""
    ;;

  host-chiave)
    # HO-059 §5: chiave dell'host fissata prima di qualunque accesso con password; l'impronta si confronta con
    # quella pubblicata da Hetzner. Un known_hosts esistente non si sovrascrive.
    [ $# -eq 1 ] && [ "$1" = fissa ] || rifiuta
    registro
    destinazione
    [ "$kh" = "$CHIAVI/known_hosts" ] || json_ko 78 configurazione
    install -d -o root -g root -m 0755 "$CHIAVI" || json_ko 73 cartella
    blocca_segreti
    trap 'rm -f "$kh.nuovo"' EXIT
    stato_kh=presente
    if [ -s "$kh" ]; then
      # Un known_hosts di un altro host non vale: lo toglie solo gestore (HO-059 §11).
      [ "$(grep -c -F "[$host]:$port ssh-ed25519 " "$kh")" -eq 1 ] || json_ko 78 known_hosts-altro-host
    else
      rm -f "$kh.nuovo"
      ssh-keyscan -p "$port" -t ed25519 -- "$host" >"$kh.nuovo" 2>>"$REG" || json_ko 1 keyscan
      n=$(grep -c -F "[$host]:$port ssh-ed25519 " "$kh.nuovo")
      [ "$n" -eq 1 ] && [ "$(wc -l <"$kh.nuovo")" -eq 1 ] && [ -n "$(impronta "$kh.nuovo")" ] || json_ko 1 keyscan
      mv "$kh.nuovo" "$kh" || json_ko 73 known_hosts
      stato_kh=creato
    fi
    chown "$UID_BACKUP:$UID_BACKUP" "$kh" && chmod 0444 "$kh" || json_ko 73 permessi
    json_ok ",\"known_hosts\":\"$stato_kh\",\"impronta\":\"$(impronta "$kh")\""
    ;;

  chiave)
    # HO-059 §6: la password del sotto-account arriva una sola volta sull'ingresso standard, non compare mai in
    # argomenti o file e la legge solo ssh tramite SSH_ASKPASS; poi la chiave deve entrare senza password.
    [ $# -eq 1 ] && [ "$1" = installa ] || rifiuta
    registro
    destinazione
    [ -s "$kh" ] && [ -s "$CHIAVI/ssh_key.pub" ] || json_ko 78 chiavi
    # Helper statico installato da root (HO-076): /run è noexec su Ubuntu e non ospita programmi.
    [ -x "$ASKPASS" ] || json_ko 78 askpass
    pw=$(head -c 200 | head -n 1 | tr -d '\r')
    [ -n "$pw" ] && [ ${#pw} -le 128 ] || json_ko 78 password
    (
      AMORIS_SUB_PW=$pw
      SSH_ASKPASS=$ASKPASS
      SSH_ASKPASS_REQUIRE=force
      DISPLAY=:0
      export AMORIS_SUB_PW SSH_ASKPASS SSH_ASKPASS_REQUIRE DISPLAY
      timeout 120 ssh -F /dev/null -p "$port" -o StrictHostKeyChecking=yes -o UserKnownHostsFile="$kh" \
        -o PubkeyAuthentication=no -o PreferredAuthentications=password,keyboard-interactive \
        -o NumberOfPasswordPrompts=1 -o GlobalKnownHostsFile=/dev/null -- "$user@$host" install-ssh-key <"$CHIAVI/ssh_key.pub" >>"$REG" 2>&1
    )
    rc=$?
    pw=
    [ $rc -eq 0 ] || json_ko $rc install-ssh-key
    sf 'ls -1 .' || { rm -f "$REG.sf"; json_ko 1 accesso-con-chiave; }
    rm -f "$REG.sf"
    json_ok
    ;;

  istantanee)
    # Il rifiuto deve venire dal server SFTP; una chiave rifiutata o una connessione caduta non valgono.
    rifiuto_del_server() {
      ! grep -qi 'publickey\|connection\|timed out\|host key' "$REG.sf" &&
        grep -qi 'not found\|no such file\|can.t ls\|denied\|not permitted\|unsupported\|failure\|read-only\|couldn.t create' "$REG.sf"
    }
    # Risposta non riconosciuta: errore con la fase e l'ultima riga di sftp, ripulita (nessun segreto passa da sftp).
    ko_rete() {
      m=$(grep -v '^[[:space:]]*$' "$REG.sf" | tail -n 1 | tr -cd 'A-Za-z0-9 .:/_-' | cut -c1-120)
      rm -f "$REG.sf" "$REG.casa"
      printf '{"comando":"%s","esito":"errore","codice":1,"passo":"rete","fase":"%s","messaggio":"%s"}\n' "$CMD" "$1" "$m"
      exit 1
    }
    # DR-438 e DR-459, criterio W5-6: con la chiave del server non si esce dalla cartella del sotto-account,
    # `.zfs` non compare negli elenchi e il server rifiuta la scrittura nelle istantanee; non si cancella mai nulla.
    [ $# -eq 1 ] && [ "$1" = confine ] || rifiuta
    registro
    destinazione
    # Controllo positivo: senza accesso alla propria cartella la prova non dice nulla.
    sf 'ls -1 .' || { rm -f "$REG.sf"; json_ko 1 accesso; }
    cp "$REG.sf" "$REG.casa"
    for d in / ..; do
      if sf "ls -1 $d"; then
        if ! cmp -s "$REG.sf" "$REG.casa"; then
          rm -f "$REG.sf" "$REG.casa"
          printf '{"comando":"%s","esito":"errore","fuori_cartella":"%s"}\n' "$CMD" "$d"
          exit 1
        fi
      elif ! rifiuto_del_server; then
        ko_rete "ls $d"
      fi
    done
    rm -f "$REG.casa"
    # Cartella nascosta dalla console: `.zfs` non compare nell'elenco completo della radice né della propria
    # cartella; una radice che il server non lascia elencare va bene.
    for d in / .; do
      if sf "ls -1a $d"; then
        if grep -Eq '(^|/)\.zfs/?$' "$REG.sf"; then
          rm -f "$REG.sf"
          printf '{"comando":"%s","esito":"errore","visibile":"/.zfs"}\n' "$CMD"
          exit 1
        fi
      else
        rifiuto_del_server || ko_rete "ls -1a $d"
      fi
    done
    # Scrittura: una cartella nuova con un nome casuale deve essere rifiutata dal server.
    nome=prova-amoris-$(od -An -N4 -tx1 /dev/urandom | tr -dc '0-9a-f')
    if sf "mkdir /.zfs/snapshot/$nome"; then
      rm -f "$REG.sf"
      printf '{"comando":"%s","esito":"errore","scrivibile":"/.zfs/snapshot"}\n' "$CMD"
      exit 1
    fi
    rifiuto_del_server || ko_rete mkdir
    # Raggiungibile per percorso: solo un'informazione, la sola lettura non è un rischio (DR-459).
    if sf 'ls -1 /.zfs/snapshot'; then
      pp=true
    else
      rifiuto_del_server || ko_rete 'ls /.zfs/snapshot'
      pp=false
    fi
    rm -f "$REG.sf"
    json_ok ",\"nascosta\":true,\"scrittura\":\"rifiutata\",\"per_percorso\":$pp"
    ;;

  firewall)
    # HO-061 §6 (R13, N6): copia di root dello script dal rilascio in uso (DR-458), regole applicate e
    # verificate, rinnovo all'avvio e ogni giorno.
    [ $# -eq 2 ] || rifiuta
    ambiente "$2"
    registro
    case $1 in
      installa)
        ril=$(rilascio "$2") || { printf '%s\n' "$ril"; exit 78; }
        [ -f "$ril/infra/deploy/firewall/backup-out.sh" ] || json_ko 78 script
        install -d -o root -g root -m 0755 "$RADICE/rilascio" &&
          install -o root -g root -m 0755 "$ril/infra/deploy/firewall/backup-out.sh" "$RADICE/rilascio/backup-out.sh" ||
          json_ko 73 copia
        sh "$RADICE/rilascio/backup-out.sh" --env "$2" --env-file "$RADICE/segreti/$2.env" >>"$REG" 2>&1 ||
          json_ko $? applica
        sh "$RADICE/rilascio/backup-out.sh" --env "$2" --env-file "$RADICE/segreti/$2.env" --check >>"$REG" 2>&1 ||
          json_ko $? verifica
        cat >"$UNITA/amoris-backup-out-$2.service" <<EOF || json_ko 73 unita
[Unit]
Description=Regole DOCKER-USER della rete backup-out, $2 (DR-456, scritta da amoris-agente $VERSIONE)
After=docker.service
Requires=docker.service

[Service]
Type=oneshot
ExecStart=/bin/sh $RADICE/rilascio/backup-out.sh --env $2 --env-file $RADICE/segreti/$2.env
EOF
        cat >"$UNITA/amoris-backup-out-$2.timer" <<EOF || json_ko 73 unita
[Unit]
Description=Rinnovo delle regole di backup-out, $2 (DR-456)

[Timer]
OnBootSec=2min
OnUnitActiveSec=1d

[Install]
WantedBy=timers.target
EOF
        chmod 644 "$UNITA/amoris-backup-out-$2.service" "$UNITA/amoris-backup-out-$2.timer" || json_ko 73 unita
        attiva "amoris-backup-out-$2.timer"
        json_ok
        ;;
      verifica)
        [ -f "$RADICE/rilascio/backup-out.sh" ] || json_ko 78 script
        sh "$RADICE/rilascio/backup-out.sh" --env "$2" --env-file "$RADICE/segreti/$2.env" --check >>"$REG" 2>&1
        rc=$?
        [ $rc -eq 0 ] || json_ko $rc verifica
        json_ok
        ;;
      *) rifiuta ;;
    esac
    ;;

  pulizia)
    # HO-061 §7 (R25, N4): sessioni e tentativi oltre 30 giorni, digest e registro (DR-461, DR-465); stampa solo le righe dei conteggi.
    [ $# -ge 1 ] || rifiuta
    case $1 in
      installa)
        [ $# -eq 1 ] || rifiuta
        unita amoris-auth-purge-production "Pulizia di sessioni e tentativi, production" '' \
          'pulizia esegui production' 'OnCalendar=*-*-* 03:30:00' &&
          unita amoris-auth-purge-staging "Pulizia di sessioni e tentativi, staging" '' \
            'pulizia esegui staging' 'OnCalendar=*-*-* 03:40:00' || json_ko 73 unita
        attiva amoris-auth-purge-production.timer amoris-auth-purge-staging.timer
        json_ok
        ;;
      esegui)
        [ $# -eq 2 ] || rifiuta
        ambiente "$2"
        registro
        ril=$(rilascio "$2") || { printf '%s\n' "$ril"; exit 78; }
        # D346: prima del ripristino della T9 il database non ha tabelle; si guarda solo se `sessions` esiste.
        t=$(dc "$2" exec -T db sh -c 'psql -X -tA -U "$POSTGRES_USER" -d "$POSTGRES_DB" -c "SELECT to_regclass('"'"'public.sessions'"'"') IS NOT NULL"' | tr -d '[:space:]')
        case $t in
          t) ;;
          f)
            json_ok ',"saltata":"schema assente"'
            exit 0
            ;;
          *) json_ko 1 schema ;;
        esac
        # auth-purge scrive conteggi ed errori su stderr, che `dc` manda nel registro: si leggono da lì.
        out=$(dc "$2" run --rm --no-deps -T api node bin/auth-purge.js)
        rc=$?
        printf '\n%s\n' "$out" >>"$REG"
        if [ $rc -ne 0 ]; then
          # Solo una parola da un elenco fisso, mai testo del registro (revisione di sicurezza, DR-450).
          if grep -qi 'permission denied' "$REG"; then motivo=permesso
          elif grep -qiE 'no such image|pull access denied|unable to find image' "$REG"; then motivo=immagine
          elif grep -qiE 'ECONNREFUSED|ENOTFOUND|connect|timeout' "$REG"; then motivo=connessione
          elif grep -q '^Pulizia non eseguita:' "$REG"; then motivo=query
          else motivo=sconosciuto
          fi
          printf '{"comando":"%s","esito":"errore","codice":%s,"passo":"pulizia","motivo":"%s"}\n' "$CMD" "$rc" "$motivo"
          exit $rc
        fi
        conteggi='^Pulizia eseguita: [0-9]+ sessioni e [0-9]+ righe di tentativi cancellate\.$'
        # Versione 8: seconda riga con le scadenze di compilazioni e registro (DR-461, DR-465).
        scadenze='^Scadenze eseguite: [0-9]+ digest di compilazioni azzerati e [0-9]+ righe di registro cancellate\.$'
        grep -E "$conteggi" "$REG" | tail -n 1 | grep . || json_ko 1 conteggi
        grep -E "$scadenze" "$REG" | tail -n 1 | grep . || json_ko 1 conteggi
        ;;
      *) rifiuta ;;
    esac
    ;;

  *) rifiuta ;;
esac
