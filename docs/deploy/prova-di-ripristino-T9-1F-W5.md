# Prova di ripristino della T9 — 1F-W5

Procedura della T9 della W5 secondo DR-410 (solo dati sintetici), DR-412 (lo staging usa solo
`restore`), DR-472 (ripristini con lo script dell'agente versione 9) e DR-473 (candidato nuovo da
`main`, con la W6 e la posta spenta). Criterio 1F-2: il ripristino nello staging dà **zero
differenze** rispetto al riferimento.

Nessun dato reale in nessun passo. Nessun indirizzo IP, nome di sotto-account o host della Storage
Box in questo documento né nel verbale.

## 1. Ordine dei passi

| # | Passo | Dove | Chi | Conferma |
|---|---|---|---|---|
| 1 | Insieme sintetico e riferimento (§2) | PC | agente | no |
| 2 | Commit della versione 9 e di `riferimento.sh`, CI verde | GitHub | agente | sì |
| 3 | Rilascio del candidato nello staging, poi nella produzione non pubblicata, senza migrazioni | server | tu, con il workflow | sì, una per ambiente |
| 4 | Installazione dello script versione 9 (HO-076 §8) | server | tu | è l'approvazione |
| 5 | Sotto-account di prova con l'API e token temporaneo (DR-457); chiave locale e chiave pubblica del server installate nel sotto-account | Hetzner | tu il token, l'agente l'API | sì |
| 6 | Backup locale dell'insieme sintetico nel repository di prova (§3) | PC | agente | sì |
| 7 | `prova imposta <sotto-account>`, `ripristino prova`, `riferimento production` uguale al §2 | server | agente | sì |
| 8 | Primo backup vero (`backup`), `check` | server | agente | sì |
| 9 | `ripristino staging`, `riferimento staging` uguale al §2: **zero differenze** | server | agente | sì |
| 10 | HO-059 §10: `check` e `restore` con la copia del Centro | PC | tu | sì |
| 11 | Smoke test, primo account sintetico, misure W5-8, riavvio del server | server | agente e tu | sì, per le scritture |
| 12 | `prova cancella`, cancellazione del sotto-account di prova con l'API, revoca del token | server, Hetzner | agente e tu | sì |

I passi 3–5 e 10 hanno ciascuno un handoff, scritto quando il passo precedente è chiuso.

## 2. Insieme sintetico e riferimento (passo 1, PC)

Stack d'immagini locale del README §6, costruito dal commit del candidato:

1. Immagini `amoris-<app>:t9` per `web`, `admin`, `api`, `scrub`, `backup`. Le immagini di base sono fissate per digest e devono essere presenti sul PC: `node`, `postgres`, `caddy` e `minio-client` del Dockerfile e del Compose.
2. File d'ambiente sintetici nella scratchpad dell'agente (mai nel repository), `IMAGE_TAG=t9`,
   `POSTGRES_DB=amoris` come sul server.
3. Ingresso e stack avviati come al README §6; migrazioni con il servizio `migrate`.
4. Seme sintetico scritto direttamente nel database `amoris` migrato al punto 3:
   `pnpm --filter @amoris/api exec tsx tools/seedSintetico.ts` con `DATABASE_URL` verso
   `127.0.0.1:<E2E_DB_PORT>/amoris`, `SEED_PASSWORD` generata e l'archivio a oggetti dello stack
   (`S3_ENDPOINT=http://127.0.0.1:<E2E_OBJECTS_PORT>`, `S3_ACCESS_KEY=amoris-api`,
   `S3_SECRET_KEY` uguale a `S3_API_SECRET_KEY`); poi `run --rm db-init`. Senza archivio il seme
   si ferma a metà e non si può rilanciare: il database va ricreato e rimigrato.
   `tests/e2e/prepara.ts` non serve qui: lavora solo su `amoris_e2e` e lo ricrea.
5. Un video MP4 di circa 100 MB generato con `ffmpeg` (sorgente di prova `testsrc`, nessuna
   ripresa reale), caricato dall'area amministrativa come un media qualunque: è il caricamento
   sintetico di N2. Il file deve stare fra 100 MB e `MEDIA_MAX_VIDEO_BYTES` (104.857.600 byte),
   per esempio 60 secondi di `testsrc`. In locale il caricamento passa da `POST /api/media`
   attraverso l'ingresso, con l'account sintetico della redazione; il secondo fattore si segna nel
   database locale come fanno gli e2e. Il progetto Compose locale si chiama `amoris-production`.
6. Riferimento: `infra/deploy/agente/riferimento.sh` eseguito nel servizio `backup` dello stack
   locale, con lo script sull'ingresso standard:

   ```
   docker compose -f infra/deploy/compose.yml -f infra/deploy/tests/compose.e2e.yml --env-file <ambiente> `
     --profile backup run --rm -T --no-deps --entrypoint sh backup -s < infra/deploy/agente/riferimento.sh
   ```

   L'uscita (righe di tabelle, estensioni, bucket) va nella scratchpad come `riferimento-t9.jsonl`.
   È il termine di confronto dei passi 7 e 9.

**Esito atteso:** le tabelle dello schema con righe maggiori di zero dove il seme scrive, le
estensioni del database, due bucket con oggetti, byte e impronta; il bucket pubblico supera i
100 MB.

## 3. Backup nel repository di prova (passo 6, PC)

Dopo il passo 5. Il servizio `backup` dello stack locale con un file d'ambiente aggiuntivo nella
scratchpad: sotto-account di prova, `BACKUP_SFTP_PATH=repo`, chiave SSH locale usa e getta,
`known_hosts` con la stessa impronta della Storage Box, password del repository di prova generata
per questa prova (64 esadecimali, la stessa che `prova imposta` riceve sull'ingresso standard).
Poi `init` e `backup`; la riga d'esito `{"command":"backup","outcome":"ok",...}` chiude il passo.

La password del repository di prova e quella del sotto-account di prova proteggono solo dati
sintetici e spariscono al passo 12; non sono la password del repository vero, che l'agente non
conosce (DR-456).

## 4. Confronto (passi 7 e 9)

`ssh amoris-agente riferimento production` e `ssh amoris-agente riferimento staging` stampano le
stesse righe del §2. Il confronto si fa riga per riga sul PC; ogni differenza ferma la T9.
Differenze attese e ammesse: nessuna. Le sessioni del dump risultano revocate dopo il ripristino
(R25), ma il conteggio delle righe non cambia.

## 5. Che cosa fare se qualcosa non va

| Sintomo | Causa probabile | Cosa fare |
|---|---|---|
| `ripristino …` con `target_db_not_empty` | il database di destinazione ha già tabelle | fermarsi: lo svuota solo `gestore`, con un handoff |
| `ripristino …` con `repository` | rete di `backup-out` o chiave non accettata | `firewall verifica <ambiente>`, poi controllare l'installazione della chiave nel sotto-account |
| `prova imposta` con `impronta-diversa` | l'host del sotto-account di prova risponde con un'altra chiave | fermarsi e segnalarlo: non si scrive nessun `known_hosts` |
| `riferimento` diverso dal §2 | ripristino incompleto | non procedere; `esito restore` e il registro sul server |
