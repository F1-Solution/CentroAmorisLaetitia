# HO-070 — Primo rilascio sullo staging e certificato vero (Fase 1F, W5, T7)

**Stato:** ✅ **eseguito** il 2026-12-05 (§12), con le due conferme in chat.

**Scopo:** avviare lo staging sul server con il candidato del primo rilascio, il commit
`41fa537b49951c7b63ba024ac0ba6cd8a85a7673` (Caddy 2.11.9, DR-420), e passare l'ingresso dalla
directory ACME di prova a quella vera di Let's Encrypt, così che `staging.centroamorislaetitia.it`
abbia un certificato valido. La produzione **non** si tocca: il suo nome resta vuoto fino alla W8.

**Stile:** come HO-063: una azione per passo, forma imperativa; avvertenze **prima** del passo.

**Dove si lavora:** **[agente]** lo fa l'agente dal PC con `gh`; **[PC]** in PowerShell;
**[server]** sul server, in `bash`, come `gestore`.

**Tempo:** 30 minuti.

---

## 1. Decisioni già prese

- Il candidato è il commit con Caddy 2.11.9; le immagini sono quelle della sua CI (DR-420).
- Il rilascio parte da GitHub Actions, solo da `main`; l'approvazione è la tua conferma (DR-411).
- **Nessuna migrazione**: lo schema arriva con il ripristino della T9, che rifiuta un database con
  tabelle (W5-PLAN T7). Lo staging resta quindi senza contenuti: le pagine possono rispondere con
  un errore, e va bene. Questa T7 verifica l'infrastruttura.
- Lo staging sta dietro `basic_auth` (DR-375) e non fa backup (DR-372).

## 2. Fatti già verificati dall'agente (2026-12-05)

| Voce | Esito |
|---|---|
| Cinque immagini `amoris-*` con l'hash del candidato su GHCR | ✅ tutte e cinque |
| CI del candidato (run 45138699319) | ✅ verde |
| Segreto `RILASCIO_SSH_KEY`, variabili `RILASCIO_HOST` e `RILASCIO_KNOWN_HOSTS`, `sha_pinning_required` | ✅ presenti, `true` (HO-069) |
| DNS di `staging` | ✅ un record A, nessun AAAA (HO-063) |
| `http://staging…` / `https://staging…` | 308 / 502 (staging non ancora avviato) |

## 3. Prerequisiti

- [x] HO-063, HO-064, HO-067, HO-068 e HO-069 eseguiti.
- [ ] Password di `gestore` e una sessione SSH aperta.
- [ ] Utente e password dello staging (quelli di cui `STAGING_BASIC_AUTH_HASH` è l'hash) nel gestore
  di password.

> **AVVERTENZA:** Non inviare all'agente password, valori dei file d'ambiente, righe del registro
> del rilascio o l'uscita di un comando che li stampa. I comandi di questo documento stampano solo
> stati, codici e conteggi.

## 4. Riepilogo per le due conferme

| | Deploy sullo staging (§5) | Certificato vero (§7) |
|---|---|---|
| Comando | `gh workflow run rilascio.yml --ref main -f ambiente=staging -f hash=41fa537b49951c7b63ba024ac0ba6cd8a85a7673 -f migrazioni=false` | `sed` di `INGRESS_ACME_CA` nel file dell'ingresso e ricreazione dell'ingresso |
| File coinvolti | sul server `/opt/amoris/rilasci/staging/` (nuova cartella dell'hash e `corrente`) | `/opt/amoris/ingresso/ingresso.env` |
| Impatto | nascono i contenitori `amoris-staging-*` e i loro volumi vuoti; la produzione e l'ingresso non cambiano | Let's Encrypt emette un certificato vero per il solo nome dello staging; l'ingresso si riavvia per pochi secondi |
| Backup | nessun dato da salvare: lo staging è vuoto | copia del file prima del `sed` (§7.1) |
| Ritorno indietro | §8.1: `down` dello staging **senza** `-v` | §8.2: directory di prova rimessa e ingresso ricreato |
| Verifica | §6 | §7.4–§7.5 |

Per confermare scrivi in chat, anche nello stesso messaggio:
«Confermo il rilascio dello staging» e «Confermo il certificato vero».

## 5. Procedura A — Rilascio sullo staging

1. **[agente]** Dopo «Confermo il rilascio dello staging», l'agente avvia il workflow con il
   comando del §4 e ne segue l'esito.

   **Esito atteso:** lavoro verde; nel riepilogo la riga JSON con `"esito":"ok"`.

   Se fallisce, l'agente ti dice la `fase` e il nome del registro: vai al §9.

## 6. Procedura B — Verifiche sul server

1. **[server]** Prepara il comando del Compose (README §3):

   ```bash
   R=$(sudo readlink -f /opt/amoris/rilasci/staging/corrente)
   C="sudo docker compose -f $R/infra/deploy/compose.yml --env-file /opt/amoris/segreti/staging.env --env-file $R/rilascio.env"
   basename "$R"
   ```

   **Esito atteso:** `41fa537b49951c7b63ba024ac0ba6cd8a85a7673`.

2. **[server]** Stato dei servizi e dei due lavori d'avvio:

   ```bash
   $C ps --format '{{.Service}} {{.State}} {{.Health}}'
   $C ps -a --format '{{.Service}} {{.State}} {{.ExitCode}}' db-init objects-init
   ```

   **Esito atteso:** ogni servizio `running healthy`; `db-init exited 0` e `objects-init exited 0`.

3. **[server]** Salute dell'API dall'interno (README §4):

   ```bash
   $C exec api node -e "fetch('http://127.0.0.1:3002/health/ready').then((r) => { console.log(r.status); process.exit(r.ok ? 0 : 1); })"
   ```

   **Esito atteso:** `200`.

4. **[server]** Nessun conflitto di reti nel registro del rilascio:

   ```bash
   sudo bash -c 'f=$(ls -t /opt/amoris/rilasci/staging/registri/*.log | head -n 1); basename "$f"; grep -c "pool overlaps" "$f"'
   ```

   **Esito atteso:** il nome del registro, poi `0`.

## 7. Procedura C — Certificato vero

> **AVVERTENZA:** Con la directory vera ogni errore conta nei tetti di Let's Encrypt (5 convalide
> fallite all'ora per nome). Fai questa procedura solo dopo che il §6 è tutto come atteso e il
> certificato di prova di HO-063 è arrivato.

1. **[server]** Copia il file e controlla che oggi punti alla directory di prova:

   ```bash
   sudo cp -p /opt/amoris/ingresso/ingresso.env /opt/amoris/ingresso/ingresso.env.prima-ho070
   sudo grep -c '^INGRESS_ACME_CA=https://acme-staging-v02.api.letsencrypt.org/directory$' /opt/amoris/ingresso/ingresso.env
   ```

   **Esito atteso:** `1`.

2. **[server]** Passa alla directory vera:

   ```bash
   sudo sed -i 's|^INGRESS_ACME_CA=.*|INGRESS_ACME_CA=https://acme-v02.api.letsencrypt.org/directory|' /opt/amoris/ingresso/ingresso.env
   sudo grep -c '^INGRESS_ACME_CA=https://acme-v02.api.letsencrypt.org/directory$' /opt/amoris/ingresso/ingresso.env
   sudo grep -c '^INGRESS_PRODUCTION_NAME=$' /opt/amoris/ingresso/ingresso.env
   ```

   **Esito atteso:** `1` e `1`.

3. **[server]** Ricrea l'ingresso:

   ```bash
   sudo docker compose -f /opt/amoris/ingresso/compose.yml --env-file /opt/amoris/ingresso/ingresso.env up -d --wait --force-recreate ingresso
   ```

4. **[server]** Dopo un minuto:

   ```bash
   sudo docker compose -f /opt/amoris/ingresso/compose.yml --env-file /opt/amoris/ingresso/ingresso.env logs --since 10m ingresso 2>&1 | grep -c 'certificate obtained successfully'
   ```

   **Esito atteso:** `1` o più.

5. **[PC]** Controlla dall'esterno, **senza** `-k`:

   ```powershell
   curl.exe -s -o NUL -w "%{http_code}`n" http://staging.centroamorislaetitia.it/
   curl.exe -s -o NUL -w "%{http_code}`n" https://staging.centroamorislaetitia.it/robots.txt
   ```

   **Esito atteso:** `308` e `401`. Un errore di certificato (`000`) vuol dire che il certificato
   vero non c'è ancora: attendi 5 minuti e ripeti il §7.4.

6. **[server]** Se tutto è come atteso, cancella la copia:

   ```bash
   sudo rm /opt/amoris/ingresso/ingresso.env.prima-ho070
   ```

Le altre verifiche dall'esterno (`robots.txt` con la password, `X-Robots-Tag`, 404 su
`/api/openapi.json` e `/api/health/ready`) le fa l'agente con le tue credenziali dello staging
**solo se** decidi di dargliele; altrimenti trovi i comandi al §10.

## 8. Ritorno indietro

1. **Rilascio:** ferma lo staging senza cancellare i volumi.

   ```bash
   R=$(sudo readlink -f /opt/amoris/rilasci/staging/corrente)
   sudo docker compose -f $R/infra/deploy/compose.yml --env-file /opt/amoris/segreti/staging.env --env-file $R/rilascio.env down
   ```

2. **Certificato:** rimetti il file di prima e ricrea l'ingresso.

   ```bash
   sudo cp -p /opt/amoris/ingresso/ingresso.env.prima-ho070 /opt/amoris/ingresso/ingresso.env
   sudo docker compose -f /opt/amoris/ingresso/compose.yml --env-file /opt/amoris/ingresso/ingresso.env up -d --wait --force-recreate ingresso
   ```

## 9. Che cosa fare se qualcosa non va

| Sintomo | Causa probabile | Cosa fare |
|---|---|---|
| Il lavoro fallisce prima del server | immagine mancante, hash non su `main` | l'agente legge il riepilogo del lavoro; nessun passo sul server |
| `"fase":"rete"` | `INGRESS_SUBNET` diverso dalla rete dell'ingresso | `sudo docker network inspect amoris-ingresso-staging -f '{{range .IPAM.Config}}{{.Subnet}}{{end}}'` e segnala l'uscita |
| `"fase":"pull"` o `"login"` | GHCR non raggiungibile o token | segnala la fase; riprova più tardi |
| `"fase":"avvio"` | un servizio non diventa `healthy` | §6.2 e `sudo tail -n 50` del registro (README §10): **non** incollarlo, riassumi la riga d'errore |
| Il §7.4 stampa `0` dopo 10 minuti | convalida fallita | `... logs --since 10m ingresso 2>&1 \| grep -ci error`; poi §8.2 e segnala il numero |

## 10. Verifiche con la password dello staging (se le fai tu)

```powershell
$u = Read-Host 'Utente dello staging'
$p = Read-Host 'Password dello staging' -AsSecureString
$c = New-Object System.Management.Automation.PSCredential($u, $p)
(Invoke-WebRequest https://staging.centroamorislaetitia.it/robots.txt -Authentication Basic -Credential $c).Content
(Invoke-WebRequest https://staging.centroamorislaetitia.it/ -Authentication Basic -Credential $c -SkipHttpErrorCheck).Headers['X-Robots-Tag']
(Invoke-WebRequest https://staging.centroamorislaetitia.it/api/openapi.json -Authentication Basic -Credential $c -SkipHttpErrorCheck).StatusCode
(Invoke-WebRequest https://staging.centroamorislaetitia.it/api/health/ready -Authentication Basic -Credential $c -SkipHttpErrorCheck).StatusCode
```

**Esito atteso:** `robots.txt` con `Disallow: /`; `X-Robots-Tag` con `noindex`; `404` e `404`.

### 10.1 Dove sono utente e password, e come rifarli

`staging.env` contiene l'**utente** (`STAGING_BASIC_AUTH_USER`) e solo l'**hash** bcrypt della
password (`STAGING_BASIC_AUTH_HASH`): dall'hash la password non si ricava. La password è quella
digitata in `caddy hash-password` quando hai compilato il file (HO-061 §4, durante HO-062); cercala
nel gestore di password.

Per leggere l'utente sul server, senza incollarlo all'agente:

```bash
sudo grep '^STAGING_BASIC_AUTH_USER=' /opt/amoris/segreti/staging.env
```

Se la password non c'è più, fanne una nuova:

1. **[server]** Genera l'hash con l'immagine di Caddy già presente sul server (nessun download).
   Digita due volte la password nuova, poi salvala nel gestore di password:

   ```bash
   sudo docker run --rm -it --pull never caddy:2.11.9-alpine@sha256:003a97808e781aa9f7e75cc2f43d34d461099031faf5e20faefb9f61126836f0 caddy hash-password
   ```

2. **[server]** Apri il file e sostituisci il valore di `STAGING_BASIC_AUTH_HASH` con l'hash
   stampato, **tra apici singoli** (contiene `$`):

   ```bash
   sudo nano /opt/amoris/segreti/staging.env
   ```

3. **[server]** Ricrea il solo Caddy dello staging:

   ```bash
   R=$(sudo readlink -f /opt/amoris/rilasci/staging/corrente)
   sudo docker compose -f $R/infra/deploy/compose.yml --env-file /opt/amoris/segreti/staging.env --env-file $R/rilascio.env up -d --wait --no-deps caddy
   sudo stat -c '%U:%G %a' /opt/amoris/segreti/staging.env
   ```

   **Esito atteso:** `caddy` ricreato e `healthy`; `root:deploy 640`.

### 10.2 Cambiare solo l'utente

L'hash bcrypt copre **solo la password**: per correggere l'utente basta cambiare
`STAGING_BASIC_AUTH_USER`, senza rifare l'hash. Il valore si cambia **solo in `staging.env`**: in
`production.env` la chiave resta vuota (HO-067 §4).

1. **[server]** Correggi il valore di `STAGING_BASIC_AUTH_USER` e salva. Non toccare
   `STAGING_BASIC_AUTH_HASH`:

   ```bash
   sudo nano /opt/amoris/segreti/staging.env
   ```

2. **[server]** Caddy legge l'utente solo quando nasce: ricrealo con il passo 3 del §10.1. Lo
   staging resta irraggiungibile per pochi secondi; gli altri servizi non si fermano.

3. **[PC]** Ripeti il §10 con l'utente nuovo, poi aggiorna la voce nel gestore di password.

   **Esito atteso:** come il §10. Con l'utente vecchio la risposta diventa `401`.

## 11. Come segnalare il completamento

Scrivi all'agente un messaggio come questo, **e salvalo** prima di inviarlo:

```text
HO-070 fatto.
Data: <data>
§6.1 hash: <uscita>
§6.2 servizi: <righe>; db-init: <codice>; objects-init: <codice>
§6.3 health/ready: <codice>
§6.4 registro: <nome>; pool overlaps: <numero>
§7.1 grep: <numero>; §7.2 grep: <numero> e <numero>
§7.4 certificato: grep <numero>
§7.5 HTTP: <codice>; robots.txt senza password: <codice>
§10 (se fatto): Disallow: <sì/no>; X-Robots-Tag: <valore>; openapi: <codice>; health: <codice>
```

## 12. Esito

2026-12-05, §5, primo tentativo (conferma «Confermo il rilascio dello staging»): run 47493392872
fallito al passo «Rilascio sul server» con `Permission denied (publickey)` per `deploy`. Controlli,
immagini e chiave dell'host erano a posto; sul server non è cambiato nulla. La chiave si rifà con
HO-071, poi il §5 si ripete.

2026-12-05, §5, secondo tentativo dopo HO-071 (conferma «Confermo di nuovo il rilascio dello
staging»): run 47494404956 **verde**, tutti i passi riusciti. Controllo dell'agente dal PC con il
certificato di prova (`-k`): HTTP 308; `/`, `/robots.txt`, `/health/live/`, `/api/openapi.json` e
`/api/health/ready` rispondono 401 con `WWW-Authenticate: Basic`, come vuole DR-375. Restano il §6
sul server e il §7.

2026-12-05, §6, §7 e §10 (segnalazione dell'utente; conferma «Confermo il certificato vero»):

- §6: rilascio in uso `41fa537…`; `admin`, `api`, `caddy`, `db`, `objects`, `scrub` e `web`
  `running healthy`; `db-init` e `objects-init` usciti con 0; `health/ready` 200 dall'interno;
  registro `20261205T073055Z-41fa537….log` senza «pool overlaps»;
- §7: directory di prova prima (1), directory vera e nome della produzione vuoto dopo (1 e 1);
  certificato ottenuto (1); HTTP 308, `robots.txt` senza password 401;
- §10: `robots.txt` con `User-agent: *` e `Disallow: /`; `X-Robots-Tag: noindex, nofollow`;
  `/api/openapi.json` e `/api/health/ready` 404.

Ricontrollo dell'agente dal PC, senza `-k`: certificato verificato da Windows, emesso da Let's
Encrypt (intermedio `YE1`) per `staging.centroamorislaetitia.it`, scadenza 2027-03-05; `robots.txt`
401. Copia del §7.6 cancellata (segnalato il 2026-12-05). §10 ripetuto con lo stesso esito; per il §10.2 non è stato riportato il `401` con l'utente vecchio.
