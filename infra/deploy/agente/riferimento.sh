#!/bin/sh
# Riferimento del ripristino (1F-W5 T9, criterio 1F-2): righe di ogni tabella, estensioni e impronta aggregata
# degli oggetti di ogni bucket. Gira nel contenitore `backup` (ruoli di sola lettura), dall'agente sul server
# (`riferimento <ambiente>`) e in locale sull'insieme sintetico; due ambienti uguali danno righe identiche.
# Stampa solo righe JSON: nomi di tabelle ed estensioni, conteggi e impronte, mai nomi di oggetti né contenuti.
set -eu
LC_ALL=C
export LC_ALL
W=$(mktemp -d)
trap 'rm -rf "$W"' EXIT

q() {
  psql --no-password -XAtq -v ON_ERROR_STOP=1 -c "$1"
}

# Tabelle di tutti gli schemi utente, compreso quello delle migrazioni.
q "SELECT table_schema || '.' || table_name || '|' || format('%I.%I', table_schema, table_name)
   FROM information_schema.tables
   WHERE table_type = 'BASE TABLE' AND table_schema NOT IN ('pg_catalog', 'information_schema')
   ORDER BY 1" >"$W/tabelle"
while IFS='|' read -r nome ident; do
  n=$(q "SELECT count(*) FROM $ident" </dev/null)
  printf '{"tabella":"%s","righe":%s}\n' "$nome" "$n"
done <"$W/tabelle"

q "SELECT extname || '|' || extversion FROM pg_extension ORDER BY 1" | while IFS='|' read -r nome versione; do
  printf '{"estensione":"%s","versione":"%s"}\n' "$nome" "$versione"
done

# Credenziali nell'ambiente, non negli argomenti di mc.
MC_CONFIG_DIR=$W/mc
MC_HOST_rif="http://$S3_ACCESS_KEY:$S3_SECRET_KEY@${S3_ENDPOINT#http://}"
export MC_CONFIG_DIR MC_HOST_rif
for b in "$S3_BUCKET_PUBLIC" "$S3_BUCKET_PRIVATE"; do
  mc --quiet ls --recursive --json "rif/$b" >"$W/elenco"
  : >"$W/impronte"
  byte=0
  while IFS= read -r riga; do
    case $riga in *'"type":"file"'*) ;; *) continue ;; esac
    chiave=$(printf '%s\n' "$riga" | sed -n 's/.*"key":"\([^"]*\)".*/\1/p')
    dim=$(printf '%s\n' "$riga" | sed -n 's/.*"size":\([0-9]*\).*/\1/p')
    [ -n "$chiave" ] && [ -n "$dim" ] || exit 65
    h=$(mc --quiet cat "rif/$b/$chiave" </dev/null | sha256sum | cut -d ' ' -f 1)
    printf '%s %s %s\n' "$h" "$dim" "$chiave" >>"$W/impronte"
    byte=$((byte + dim))
  done <"$W/elenco"
  n=$(wc -l <"$W/impronte" | tr -d ' ')
  impronta=$(sort "$W/impronte" | sha256sum | cut -d ' ' -f 1)
  printf '{"bucket":"%s","oggetti":%s,"byte":%s,"impronta":"%s"}\n' "$b" "$n" "$byte" "$impronta"
done
