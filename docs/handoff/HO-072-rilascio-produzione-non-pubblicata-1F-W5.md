# HO-072 — Rilascio della produzione non pubblicata (Fase 1F, W5, T8)

**Stato:** ✅ **eseguito** il 2026-12-05 (run 47525344694 verde; verifiche del §4 riuscite). Il rilascio (§3) era un **deploy in produzione**,
confermato in chat il 2026-12-05.

**Scopo:** avviare sul server l'ambiente `production` con lo **stesso** candidato già provato sullo
staging (`41fa537b49951c7b63ba024ac0ba6cd8a85a7673`, HO-070), **senza pubblicarlo**: il nome della
produzione nell'ingresso resta vuoto fino alla W8, quindi nessun visitatore lo raggiunge e il sito
WordPress resta quello pubblico. Nessuna migrazione: lo schema arriva con il ripristino della T9.

**Dove si lavora:** **[agente]** dal PC con `gh`; **[server]** in `bash`, come `gestore`.

**Tempo:** 15 minuti.

> **AVVERTENZA:** Non inviare all'agente valori dei file d'ambiente o righe del registro del
> rilascio. I comandi di questo documento stampano solo stati, codici e conteggi.

## 1. Fatti già verificati

- Candidato rilasciato e verificato sullo staging il 2026-12-05 (HO-070, run 47494404956).
- Il nome della produzione nell'ingresso è vuoto (HO-070 §7.2, grep 1).
- `production.env` ha le chiavi vuote attese (HO-069 §4.1): `RESTIC_PASSWORD` e `BACKUP_SFTP_*`
  servono solo al backup, che si configura dopo con HO-059.

## 2. Riepilogo per la conferma

| | |
|---|---|
| Comando | `gh workflow run rilascio.yml --ref main -f ambiente=production -f hash=41fa537b49951c7b63ba024ac0ba6cd8a85a7673 -f migrazioni=false` |
| File coinvolti | sul server `/opt/amoris/rilasci/production/` (cartella dell'hash e `corrente`) |
| Impatto | nascono i contenitori `amoris-production-*` e i loro volumi vuoti; staging, ingresso, DNS e sito WordPress non cambiano |
| Backup | nessun dato: la produzione è vuota |
| Ritorno indietro | §5: `down` della produzione **senza** `-v` |
| Verifica | §4 |

Per confermare scrivi in chat: «Confermo il rilascio della produzione non pubblicata».

## 3. Procedura A — Rilascio

1. **[agente]** Dopo la conferma l'agente avvia il workflow e ne segue l'esito.

   **Esito atteso:** lavoro verde.

## 4. Procedura B — Verifiche sul server

1. **[server]** Comando del Compose (README §3):

   ```bash
   R=$(sudo readlink -f /opt/amoris/rilasci/production/corrente)
   C="sudo docker compose -f $R/infra/deploy/compose.yml --env-file /opt/amoris/segreti/production.env --env-file $R/rilascio.env"
   basename "$R"
   ```

   **Esito atteso:** `41fa537b49951c7b63ba024ac0ba6cd8a85a7673`.

2. **[server]** Servizi e lavori d'avvio:

   ```bash
   $C ps --format '{{.Service}} {{.State}} {{.Health}}'
   $C ps -a --format '{{.Service}} {{.State}} {{.ExitCode}}' db-init objects-init
   ```

   **Esito atteso:** sette servizi `running healthy`; `db-init exited 0`, `objects-init exited 0`.

3. **[server]** Salute dell'API dall'interno:

   ```bash
   $C exec api node -e "fetch('http://127.0.0.1:3002/health/ready').then((r) => { console.log(r.status); process.exit(r.ok ? 0 : 1); })"
   ```

   **Esito atteso:** `200`.

4. **[server]** Registro del rilascio:

   ```bash
   sudo bash -c 'f=$(ls -t /opt/amoris/rilasci/production/registri/*.log | head -n 1); basename "$f"; grep -c "pool overlaps" "$f"'
   ```

   **Esito atteso:** il nome del registro, poi `0`.

5. **[server]** L'ingresso non instrada la produzione e lo staging è ancora in piedi:

   ```bash
   sudo grep -c '^INGRESS_PRODUCTION_NAME=$' /opt/amoris/ingresso/ingresso.env
   sudo docker ps --filter name=amoris-staging --format '{{.Names}} {{.Status}}' | grep -c healthy
   ```

   **Esito atteso:** `1`; `7`.

6. **[server]** Memoria con i due ambienti accesi (misura per W5-8):

   ```bash
   free -m | awk 'NR==2 {print "totale " $2 " MB, disponibile " $7 " MB"}'
   sudo docker stats --no-stream --format '{{.Name}} {{.MemUsage}}' | sort
   ```

   Riporta le righe: non contengono segreti.

## 5. Ritorno indietro

```bash
R=$(sudo readlink -f /opt/amoris/rilasci/production/corrente)
sudo docker compose -f $R/infra/deploy/compose.yml --env-file /opt/amoris/segreti/production.env --env-file $R/rilascio.env down
```

## 6. Che cosa fare se qualcosa non va

| Sintomo | Causa probabile | Cosa fare |
|---|---|---|
| `"fase":"configurazione"` | chiave obbligatoria mancante in `production.env` | `sudo tail -n 5` del registro; riporta **solo** il nome della chiave |
| `"fase":"rete"` | `INGRESS_SUBNET` diverso da `10.77.88.0/24` | `sudo docker network inspect amoris-ingresso-production -f '{{range .IPAM.Config}}{{.Subnet}}{{end}}'` |
| `"fase":"avvio"` | un servizio non diventa `healthy`, anche per memoria | §4.2 e §4.6; riassumi la riga d'errore del registro, senza incollarlo |

## 7. Come segnalare il completamento

Scrivi all'agente, **e salva** il messaggio:

```text
HO-072 fatto.
Data: <data>
§4.1 hash: <uscita>
§4.2 servizi: <righe>; db-init: <codice>; objects-init: <codice>
§4.3 health/ready: <codice>
§4.4 registro: <nome>; pool overlaps: <numero>
§4.5 nome produzione vuoto: <numero>; staging healthy: <numero>
§4.6 memoria: <riga di free>; docker stats: <righe>
```

## 8. Esito

2026-12-05: §3 eseguito dall'agente, run 47525344694 verde. Segnalazione del §4 (data scritta 05/12/2025, refuso per 2026): hash `41fa537…`; sette servizi `running healthy`; `db-init` e `objects-init` 0; health/ready 200; registro `20261205T133034Z-41fa537….log` senza «pool overlaps»; nome della produzione vuoto (1); staging con 7 contenitori healthy. Memoria con i due ambienti accesi: totale 7941 MB, disponibile 6566 MB; i 15 contenitori usano circa 0,7 GiB (il più grande, `production-objects`, 80 MiB). La somma dei limiti è circa 6,9 GiB: sta sotto la RAM, ma senza margine per un terzo carico.
