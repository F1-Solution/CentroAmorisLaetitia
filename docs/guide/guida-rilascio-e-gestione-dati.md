# Guida al rilascio e alla gestione dei dati

Centro per la Famiglia Amoris Laetitia · nuovo sito · stato al 2026-12-06 (Fase 1F, wave W5).

Questa guida spiega come il nuovo sito arriva sul server e come si custodiscono i suoi dati. Descrive
il sistema di oggi e quello a regime. Il lettore è il proprietario del progetto.

La guida non sostituisce gli handoff. Ogni procedura che cambia il server ha un handoff in
`docs/handoff/`, con esito e segnalazione. Qui trovi il quadro e le procedure ricorrenti.

## Come leggere questa guida

- **AVVERTENZA** segnala un rischio di perdere dati o di esporre dati personali.
- **ATTENZIONE** segnala un rischio di errore o di blocco del servizio.
- I valori variabili sono segnaposto tra `<` e `>`. Sostituiscili prima di eseguire il comando.
- **[PC]** indica il tuo computer, in PowerShell. **[server]** indica il server, in `bash`, come
  utente `gestore`. **[GitHub]** indica il sito di GitHub, dal browser.
- I segni «✅ in funzione» e «🕓 pianificato» indicano lo stato di ogni parte (vedi §7).

> **AVVERTENZA:** Non inviare all'agente password, chiavi, file d'ambiente, registri del rilascio o
> righe del database. Riporta solo esiti, codici d'uscita, nomi di fase e conteggi.

---

## 1. Glossario

Ogni termine ha un solo significato in questa guida.

| Termine | Significato |
|---|---|
| **server** | La macchina virtuale Aruba che esegue il sito. Una sola (DR-334, DR-443) |
| **ambiente** | Un'installazione completa del sito sul server: `production` o `staging` |
| **produzione** | L'ambiente per il pubblico. Oggi è installato ma **non pubblicato** |
| **staging** | L'ambiente di prova, protetto da password e non indicizzato (DR-375) |
| **ingresso** | Il Caddy comune che riceve il traffico sulle porte 80 e 443 e lo smista per nome (DR-409) |
| **immagine** | Il pacchetto di un'applicazione, costruito dalla CI ed etichettato con l'hash del commit |
| **hash** | L'identificativo di 40 caratteri esadecimali minuscoli di un commit Git |
| **candidato** | Un hash con CI verde e cinque immagini pubblicate, pronto per un rilascio |
| **rilascio** | L'installazione di un candidato in un ambiente, avviata dal workflow `Rilascio` |
| **rientro** | Il ritorno a un rilascio precedente (in inglese *rollback*) |
| **migrazione** | Una modifica dello schema del database, eseguita solo su richiesta durante un rilascio |
| **segreto** | Un valore che dà accesso: password, chiave privata, token. Mai in Git |
| **file d'ambiente** | Il file con i segreti di un ambiente: `/opt/amoris/segreti/<ambiente>.env` |
| **archivio oggetti** | Il servizio MinIO che conserva media e documenti, in due bucket |
| **backup** | Una copia cifrata di database e archivio oggetti, scritta da restic sulla Storage Box |
| **repository** | Il contenitore restic dei backup sulla Storage Box |
| **istantanea** | Una fotografia automatica della Storage Box, gestita da Hetzner (DR-438) |
| **ripristino** | Il caricamento di un backup in un ambiente con database e bucket vuoti |
| **check** | La verifica restic che rilegge il 10 % dei dati del repository |
| **handoff** | Un documento `HO-<numero>` con le istruzioni per un'azione che esegui tu |
| **manutentore** | Chi gestisce server, rilasci e chiavi. Oggi è il proprietario del progetto |
| **gestore** | L'utente amministrativo del server, usato dal manutentore (HO-062 §4) |
| **deploy** | L'utente del server che esegue solo lo script di rilascio (DR-411) |

---

## 2. Quadro d'insieme

### 2.1 Componenti

Ogni ambiente ha gli stessi servizi, dallo stesso `infra/deploy/compose.yml` (DR-296). Cambia solo il
file d'ambiente.

| Componente | Servizio | Che cosa fa | Dati permanenti |
|---|---|---|---|
| Sito pubblico | `web` | Mostra le pagine del sito (Next.js) | no |
| Area amministrativa | `admin` | CMS per la redazione, sotto `/admin` | no |
| API | `api` | Legge e scrive il database; serve `/media` e `/forms` | no |
| Database | `db` | PostgreSQL 17 | volume `db-data` |
| Archivio oggetti | `objects` | MinIO, bucket `media-public` e `media-private` | volume `objects-data` |
| Contenitore media | `scrub` | Toglie i metadati da PDF e video caricati (DR-263) | no |
| Caddy dell'ambiente | `caddy` | Instrada verso `web`, `admin` e `api`; mette le intestazioni di sicurezza | no |
| Lavori d'avvio | `db-init`, `objects-init` | Creano ruoli, bucket e utenti di servizio a ogni avvio, poi escono | no |
| Migrazioni | `migrate` | Applica le migrazioni, solo su richiesta | no |
| Backup | `backup` | Fa il backup con restic, poi esce (solo produzione, DR-372) | no |
| Ripristino | `restore` | Carica un backup su database e bucket vuoti | no |
| Ingresso comune | progetto `amoris-ingresso` | Tiene i certificati e le porte 80/443; inoltra per nome | volume `ingresso-data` |
| Storage Box | fuori dal server | Contiene il repository dei backup, in Germania (DR-335, DR-376) | sì |

Ogni ambiente è un progetto Compose separato: `amoris-production` e `amoris-staging`. Volumi e reti
non si mescolano.

### 2.2 Disegno del sistema

```text
            Internet (visitatori, redazione)
                         |
                  porte 80 e 443
                         |
          +--------------v---------------+   server Aruba (Ubuntu 24.04)
          |  ingresso comune (Caddy)     |   firewall: 22, 80, 443
          |  certificati Let's Encrypt   |
          +------+----------------+------+
                 |                |
     nome produzione       nome staging (password)
                 |                |
     +-----------v-----+   +------v----------+
     | amoris-production|  | amoris-staging  |
     | caddy            |  | caddy           |
     | web  admin  api  |  | web  admin  api |
     | scrub            |  | scrub           |
     | db    objects    |  | db    objects   |
     +--------+---------+  +-----------------+
              |
       backup (ogni giorno, a regime)
              |  SFTP porta 23, rete backup-out
              v
     +---------------------------+
     | Storage Box Hetzner       |   istantanee giornaliere (10)
     | repository restic cifrato |
     +---------------------------+

  GitHub: CI -> immagini nel registro GHCR -> workflow Rilascio -> SSH come deploy
```

### 2.3 Server e ambienti

| Fatto | Valore | Fonte |
|---|---|---|
| Fornitore e piano | Aruba Cloud VPS, 4 vCPU, 8 GB di memoria, 80 GB di disco | DR-334 |
| Data center | `CZ-1`, Repubblica Ceca | DR-443 |
| Sistema operativo | Ubuntu Server 24.04 LTS | DR-353 |
| Porte aperte | 22 (con limite), 80, 443 TCP, 443 UDP | HO-062 §7 |
| Aggiornamenti | automatici, riavvio alle 04:30 se richiesto | DR-437, HO-062 §8 |
| Ambienti | produzione e staging sullo stesso server | DR-296 |
| Memoria | limiti di produzione, staging e ingresso: 7168 MiB in tutto | `infra/deploy/README.md` §7 |
| Storage Box | Hetzner BX11, Germania, DPA firmato | DR-335, DR-376, DR-445 |

Lo staging deve restare acceso solo per prove e rilasci (DR-439). Così libera memoria e riduce la
superficie esposta.

### 2.4 Chi fa cosa

| Chi | Che cosa fa | Che cosa non fa |
|---|---|---|
| **Proprietario** (manutentore) | Conferma ogni rilascio, avvia il workflow, esegue gli handoff sul server, custodisce le chiavi nel gestore di password | — |
| **Centro** | Firma i contratti, custodisce la copia istituzionale delle chiavi dei backup (DR-380), approva i rischi per iscritto (DR-394), gestisce i propri account | Non accede al server |
| **Agente** | Scrive codice, prove, documenti e handoff; legge esiti e codici d'uscita | Non riceve segreti; non esegue SSH, DNS o rilasci senza conferma puntuale |
| **GitHub Actions** | Verifica il codice, costruisce e pubblica le immagini, esegue il rilascio avviato a mano | Non rilascia da sé; non vede i file d'ambiente del server |

Ogni azione che cambia il server richiede una conferma puntuale. Una conferma vale per una sola
azione (ADR-009 §4.8, `CLAUDE.md`).

---

## 3. Dal codice al server

### 3.1 Il percorso in breve

```text
commit su main -> CI «Verifica» -> cinque immagini <app>:<hash> in GHCR -> candidato
   -> conferma del proprietario -> workflow «Rilascio» (ambiente, hash, migrazioni)
   -> SSH come deploy -> rilascia.sh -> pull, migrazioni, avvio -> collegamento «corrente»
```

### 3.2 CI e immagini ✅

1. Ogni push su `main` avvia il workflow `Verifica` (`.github/workflows/ci.yml`).
2. Il lavoro `verifica` esegue audit delle dipendenze, scansione dei segreti, lint, tipi, build,
   test, copertura ed e2e.
3. Se tutto è verde, il lavoro `immagini` costruisce cinque immagini: `web`, `admin`, `api`, `scrub`,
   `backup`.
4. Ogni immagine riceve come etichetta l'hash del commit, mai `latest` (ADR-009 §4.7).
5. Le immagini vanno nel registro privato di GitHub (DR-356), con questo nome:

```text
ghcr.io/<proprietario>/amoris-<app>:<hash>
```

Un hash diventa **candidato** quando la CI è verde e le cinque immagini esistono. Lo stesso candidato
va prima sullo staging, poi in produzione (`deployment-gate`).

### 3.3 Il workflow «Rilascio» ✅

Il file è `.github/workflows/rilascio.yml` (DR-411). Parte solo a mano, dal ramo `main`.

| Dato in ingresso | Valori |
|---|---|
| `ambiente` | `staging` o `production` |
| `hash` | 40 caratteri esadecimali minuscoli |
| `migrazioni` | spunta: esegue le migrazioni prima dell'avvio |

Prima di contattare il server, il workflow controlla:

1. il ramo è `main`;
2. l'hash ha la forma giusta ed è raggiungibile da `origin/main`;
3. le cinque immagini con quell'hash esistono nel registro.

Poi apre una connessione SSH come `deploy`. Invia utente GitHub, token del registro e la cartella
`infra/` del commit. Il risultato è una riga JSON nel riepilogo del lavoro. A fine lavoro il runner
cancella chiave e `known_hosts`.

Un solo rilascio alla volta per ambiente: il workflow e lo script hanno un blocco ciascuno.

### 3.4 Gli utenti del server ✅

| Utente | Uso | Accesso |
|---|---|---|
| `gestore` | Amministrazione da parte del manutentore, con `sudo` | Chiave SSH personale, niente password |
| `deploy` | Solo lo script di rilascio | Chiave SSH di GitHub con **comando forzato** |
| `root` | Nessun accesso SSH diretto | — |

Il **comando forzato** obbliga la chiave di `deploy` a eseguire solo `/opt/amoris/rilascio/rilascia.sh`.
Ogni altro comando esce con codice 64. La riga di `authorized_keys` ha questa forma:

```text
restrict,command="/opt/amoris/rilascio/rilascia.sh" ssh-ed25519 AAAA... rilascio-github
```

> **ATTENZIONE:** `deploy` è nel gruppo `docker`, quindi equivale a `root` sul server (rischio
> accettato, DR-411). Tratta la chiave del rilascio come un segreto di massimo livello.

### 3.5 Che cosa fa `rilascia.sh` sul server ✅

Lo script accetta una sola forma di comando:

```text
rilascia <production|staging> <hash di 40 caratteri minuscoli> [--migrazioni]
```

I passi sono questi. Tra parentesi c'è la `fase` che compare nella riga JSON se il passo fallisce.

| # | Passo | Fase |
|---|---|---|
| 1 | Prende il blocco dell'ambiente e pulisce i residui di rilasci interrotti | `blocco` |
| 2 | Legge utente GitHub e token, con un limite di 30 secondi | `credenziali` |
| 3 | Controlla il file d'ambiente | `configurazione` |
| 4 | Controlla l'archivio di `infra/` (dimensioni, voci, nomi) | `archivio` |
| 5 | Controlla la rete `amoris-ingresso-<ambiente>` | `rete` |
| 6 | Scrive la cartella del rilascio e `rilascio.env` | `archivio` |
| 7 | Entra nel registro GHCR con una configurazione temporanea | `login` |
| 8 | Scarica tutte le immagini, poi esce dal registro | `pull` |
| 9 | Esegue le migrazioni, solo con `--migrazioni` | `migrazioni` |
| 10 | Avvia i servizi e attende che siano sani | `avvio` |
| 11 | Sposta il collegamento `corrente` sul nuovo rilascio | `collegamento` |

Codici d'uscita: `0` riuscito, `64` comando rifiutato, `1` errore di un passo.

### 3.6 Cartelle del server, `corrente` e `rilascio.env` ✅

| Percorso | Contenuto |
|---|---|
| `/opt/amoris/rilascio/rilascia.sh` | Lo script, di `root` |
| `/opt/amoris/segreti/<ambiente>.env` | Il file d'ambiente, `root:deploy`, modo `0640` |
| `/opt/amoris/rilasci/<ambiente>/<hash>/` | La cartella `infra/` di quel commit e `rilascio.env` |
| `/opt/amoris/rilasci/<ambiente>/corrente` | Collegamento all'ultimo rilascio **riuscito** |
| `/opt/amoris/rilasci/<ambiente>/registri/` | Un registro per ogni rilascio, modo `0600` (DR-422) |
| `/opt/amoris/ingresso/` | L'ingresso comune, installato a parte (HO-062 §10) |
| `/etc/amoris/backup-chiavi/` | Chiave SSH e `known_hosts` del backup (HO-059) |

`rilascio.env` contiene due righe: `AMORIS_ENV` e `IMAGE_TAG`. Fissa quale versione gira. Va sempre
passato **per ultimo** nei comandi Compose.

Sul server non c'è un clone del repository. Ogni comando parte dal rilascio in uso. In questa guida
`<compose>` indica le due righe seguenti (`infra/deploy/README.md` §3):

```bash
R=$(sudo readlink -f /opt/amoris/rilasci/<ambiente>/corrente)
sudo docker compose -f "$R/infra/deploy/compose.yml" --env-file /opt/amoris/segreti/<ambiente>.env --env-file "$R/rilascio.env"
```

Esegui la prima riga dopo ogni rilascio. Poi aggiungi alla seconda il comando che ti serve.

### 3.7 Come si verifica un rilascio ✅

Verifica in tre punti: GitHub, server, browser.

| Dove | Controllo | Risultato atteso |
|---|---|---|
| [GitHub] | Riepilogo del lavoro «Rilascio» | `"esito":"ok"` |
| [server] | `basename "$R"` | L'hash rilasciato |
| [server] | `<compose> ps` | Ogni servizio `healthy`; `db-init` e `objects-init` usciti con 0 |
| [server] | Salute interna dell'API (comando in §6.1) | `200` |
| [server] | Registro del rilascio | Nessun errore; nessun «pool overlaps» |
| [PC] | `https://<nome-sito>/health/live/` | `200` |
| [PC] | `https://<nome-sito>/admin/health/live` | `200` |
| [PC] | `https://<nome-sito>/api/openapi.json` | `404` (non è pubblica) |
| [PC] | `https://<nome-staging>/robots.txt` | `401` senza password; `Disallow: /` con la password |

### 3.8 Come si fa il rientro ✅

Il rientro è un nuovo rilascio con l'hash precedente (`infra/deploy/README.md` §10, ADR-009 §4.7). Le
cartelle dei rilasci vecchi restano sul server.

Le migrazioni non si annullano. Se il rilascio da annullare ha eseguito migrazioni, il rientro è il
**ripristino** del backup fatto prima (ADR-009 §4.7). La procedura è in §6.2.

---

## 4. Segreti

### 4.1 Dove stanno

| Segreto | Dove sta | Chi lo usa | Chi lo custodisce |
|---|---|---|---|
| Password dei ruoli del database (`POSTGRES_PASSWORD`, `DB_OWNER_PASSWORD`, `DB_APP_PASSWORD`, `DB_BACKUP_PASSWORD`) | File d'ambiente sul server | `db`, `migrate`, `api`, `backup`, `restore` | Manutentore |
| Chiavi dell'archivio oggetti (`S3_ACCESS_KEY`, `S3_SECRET_KEY`, `S3_API_SECRET_KEY`, `S3_BACKUP_SECRET_KEY`) | File d'ambiente sul server | `objects`, `api`, `backup`, `restore` | Manutentore |
| Segreti dell'API (per esempio `TOTP_ENCRYPTION_KEY`, `SCRUB_SERVICE_TOKEN`) | File d'ambiente sul server | `api`, `scrub` | Manutentore |
| Utente e hash della password dello staging | `staging.env` sul server; la password nel gestore di password | Caddy dello staging | Manutentore |
| `RESTIC_PASSWORD` (password del repository) | `production.env`; gestore di password; due copie cifrate | `backup`, `restore` | Manutentore e Centro (DR-380) |
| Chiave SSH del sotto-account della Storage Box | `/etc/amoris/backup-chiavi/`; due copie cifrate | `backup`, `restore` | Manutentore e Centro (DR-380) |
| Password dell'utente principale della Storage Box | Solo gestore di password, **mai** sul server | Console di Hetzner | Manutentore (DR-438) |
| `RILASCIO_SSH_KEY` (chiave privata del rilascio) | Segreto del repository GitHub | Workflow «Rilascio» | Manutentore |
| `RILASCIO_HOST`, `RILASCIO_KNOWN_HOSTS` | Variabili del repository GitHub (non segrete) | Workflow «Rilascio» | Manutentore |
| Token del registro GHCR | `GITHUB_TOKEN`, creato e cancellato da GitHub a ogni lavoro | Workflow e `rilascia.sh` | GitHub |
| Chiave SSH personale di `gestore` | PC del manutentore | Accesso al server | Manutentore |

Regole fisse:

- Produzione e staging hanno file d'ambiente separati e nessun segreto in comune.
- Ogni servizio riceve solo la credenziale che gli serve (`infra/deploy/README.md` §2).
- Nessun segreto entra in Git, in un'immagine, in un registro o in una chat.
- I segreti nell'ambiente dei contenitori si leggono con `docker inspect`: rischio accettato per la
  Fase 1 (DR-387).

### 4.2 Rotazione

| Segreto | Quando ruotarlo | Come |
|---|---|---|
| Chiave del rilascio | Ogni anno, a ogni cambio di amministratori, a ogni sospetto di furto | §6.5, procedura A (HO-064 §10) |
| Chiave SSH dei backup | Se una persona con accesso alle copie lascia, se una copia si perde, se cambia il server | §6.5, procedura B (HO-059 §12) |
| Password del repository restic | Stessi casi della chiave dei backup | 🕓 Handoff dedicato da preparare e provare su un repository di prova (HO-059 §12) |
| Password dei ruoli e chiavi dell'archivio | A ogni sospetto | §6.5, procedura C (`infra/deploy/README.md` §2) |
| Password dello staging | Se si perde o si sospetta esposta | HO-070 §10.1 |

> **ATTENZIONE:** `TOTP_ENCRYPTION_KEY` non si ruota senza conseguenze. Se cambia o si perde, ogni
> secondo fattore attivato va reimpostato (`infra/deploy/README.md` §3).

---

## 5. Dati

### 5.1 Che cosa contengono database e archivio oggetti

| Dove | Contenuto | Dati personali |
|---|---|---|
| Database | Pagine, articoli, categorie, menu, redirect, impostazioni, SEO | no |
| Database | Account della redazione, sessioni, tentativi di accesso, registro delle operazioni | sì (indirizzi e nomi della redazione) |
| Database | `form_submissions`: compilazioni dei moduli, comprese le richieste di consulenza | **sì, di particolare delicatezza** |
| Database | `legacy_email_log`: destinatari delle email del vecchio sito | sì |
| Archivio oggetti, `media-public` | Immagini, documenti e video pubblicati | di norma no |
| Archivio oggetti, `media-private` | File non pubblici | possibile |

Le tabelle `form_submissions`, `legacy_email_log` e `users` contengono dati personali reali dopo
l'import (`docs/architecture/database-schema.md` §7).

Oggi il server **non contiene dati del Centro**. Lo staging ha il database vuoto. I contenuti del
Centro arrivano nella W7 (DR-410).

### 5.2 Regole sui dati personali

| Regola | Fonte |
|---|---|
| Il parere MI-06 è il parere validato del professionista; le sue 13 risposte guidano termini e testi | DR-449 |
| L'agente non accede a compilazioni, utenti, log o dump completi; lavora su un estratto del contenuto pubblico e su dati sintetici | DR-450, HO-073 |
| Lo storico con dati particolari si importa senza cifratura a riposo **solo** dopo un nuovo riesame scritto del professionista e del Centro, con classificazione dei dati e screening DPIA | DR-451 |
| Rotazione dei backup: 7 giornalieri e N settimanali in restic (N da D341), più 10 istantanee giornaliere della Storage Box; massimo effettivo entro circa 35 giorni | DR-452, D341 |
| Video e mappe di terzi si caricano solo dopo la scelta esplicita del visitatore | DR-453 |
| Nessuna cifratura a riposo del database in Fase 1; rischio approvato per iscritto dal Centro | DR-385, DR-394 |
| Dopo ogni ripristino si riapplicano le cancellazioni registrate prima di riaprire il sito | DR-381, MI-06 3e |
| Dopo un ripristino il sito resta chiuso finché il Centro ha verificato le cancellazioni | MI-06 3e |
| La password temporanea di un account si consegna su un canale sicuro | DR-398 |

> **AVVERTENZA:** Non usare mai dati reali in prove, schermate, registri, Git o chat. Usa solo dati
> sintetici (`CLAUDE.md`, skill `privacy-safe-development`).

### 5.3 Backup giornaliero 🕓

A regime il backup funziona così (DR-367, `infra/deploy/README.md` §8):

1. Un timer di systemd sull'host avvia `backup` una volta al giorno.
2. Il servizio legge il database con un ruolo di sola lettura e fa un dump coerente.
3. Il servizio copia i due bucket con un utente di sola lettura.
4. restic cifra dump e oggetti **prima** dell'invio e li scrive nel repository.
5. Il trasporto usa SFTP sulla porta 23, verso un sotto-account limitato a una cartella (DR-438).
6. Dopo ogni backup, `forget --prune` toglie le copie fuori dalla rotazione.
7. Il servizio scrive una riga JSON d'esito in `last-backup.json`, senza nomi di file né contenuti.
8. Il contenitore esce. Nessun processo di backup resta acceso.

Solo la produzione ha il backup. Lo staging contiene copie ricreabili (DR-372).

La rete `backup-out` esce solo verso la Storage Box e verso i DNS dell'host. Lo script
`firewall/backup-out.sh` applica la regola (DR-412, HO-061 §6).

L'orario del timer non è ancora deciso. Il backup deve finire prima del riavvio automatico delle 04:30
(HO-062 §8). La proposta dell'agente è 02:00.

### 5.4 Rotazione e istantanee

| Livello | Che cosa tiene | Chi lo gestisce |
|---|---|---|
| restic, `forget --prune` | 7 backup giornalieri e N settimanali (D341): con 4 settimanali al massimo 21 giorni | Il servizio `backup`, dal server |
| Istantanee della Storage Box | 10 istantanee giornaliere, al massimo 10 giorni (DR-438) | Hetzner, configurato dalla Console |
| Massimo effettivo | Entro circa 35 giorni dalla cancellazione di un dato (DR-452) | Da controllare: età delle copie su entrambi i livelli |

Il server conosce solo il sotto-account. Se il server viene compromesso, l'attaccante può cancellare
il repository ma non le istantanee. Le istantanee si gestiscono solo dalla Console, con l'utente
principale (HO-059 §1).

> **ATTENZIONE:** Lo script `infra/deploy/backup/amoris-backup` usa 7 giornalieri e 4 settimanali
> (DR-379): al massimo 21 giorni. DR-452 dice «2 settimanali, circa 21 giorni», ma 2 settimanali
> danno al massimo 7 giorni. La regola definitiva dipende da D341, da decidere prima del primo backup vero.

### 5.5 Check settimanale 🕓

Un secondo timer avvia `check` ogni settimana, con `--no-deps`. Il `check` rilegge a campione il 10 %
dei dati del repository (DR-373). L'esito va nel journal e in `last-check.json`.

### 5.6 Ripristino

Il ripristino funziona solo su database e bucket **vuoti**. Se trova dati, esce con codice 65 e non
tocca nulla. Lo schema arriva con il dump: non eseguire `migrate` prima del ripristino.

Il ripristino revoca tutte le sessioni. Dopo un ripristino tutti accedono di nuovo.

> **AVVERTENZA:** Il registro delle cancellazioni (DR-381) nasce nella W6. Fino ad allora, con dati
> reali, il sito non si riapre dopo un ripristino (`infra/deploy/README.md` §8).

Lo staging riceve i ripristini di prova, con la propria rete `backup-out` e il servizio `restore`
(DR-412). Il ripristino di prova è in §6.4.

### 5.7 Copie cifrate delle chiavi (DR-380) 🕓

Senza la password del repository e la chiave SSH, i backup non si leggono. Per questo esistono due
copie cifrate, separate dal server e dai backup:

| Copia | Chi la custodisce | Come si apre |
|---|---|---|
| Copia del manutentore | Manutentore, su un supporto cifrato | Parola d'ordine nel gestore di password |
| Copia del Centro | Custode istituzionale del Centro, su un supporto | Parola d'ordine su carta, in busta chiusa, consegnata a parte |

La consegna al Centro ha un verbale firmato, senza segreti (HO-059 §10). La prova di ripristino con la
copia del Centro si fa **prima** dei dati reali (DR-380, MI-06 7b e 12).

> **ATTENZIONE:** Se si perdono entrambe le copie e il server, i backup sono illeggibili per sempre.
> Se si perde una copia, creane subito una nuova dalla copia rimasta (HO-059 §11).

### 5.8 Staging: niente backup, acceso solo per prove

| Regola | Fonte |
|---|---|
| Lo staging non ha backup | DR-372 |
| Lo staging è protetto da password su tutte le pagine, anche `/api`, `/media`, `/forms` | DR-375 |
| Lo staging non si fa indicizzare (`robots.txt` e `X-Robots-Tag`) | `caddy/staging.caddy` |
| Lo staging resta acceso solo per prove e rilasci; la scelta si rivede dopo le misure della T9 | DR-439 |

Oggi lo staging è acceso insieme alla produzione (HO-072 §8). L'applicazione di DR-439 è attesa dopo
la T9.

---

## 6. Procedure ricorrenti

Tutte le procedure sul server partono da una sessione SSH come `gestore`:

```powershell
ssh gestore@<ip-del-server>
```

### 6.1 Rilasciare una nuova versione

**Prerequisiti:**

- CI verde sul commit da rilasciare; cinque immagini pubblicate.
- Per la produzione: lo stesso hash è già stato rilasciato e verificato sullo staging.
- Per la produzione con migrazioni: un backup riuscito della stessa giornata (ADR-009 §4.4).
- Lo staging acceso, se il rilascio è per lo staging (§6.8).

**Passi:**

1. Prendi l'hash completo del commit da GitHub o con `git rev-parse HEAD`.
2. Leggi il riepilogo che l'agente ti mostra: comando, impatto, rientro, verifica.
3. Conferma il rilascio in chat. Senza conferma il rilascio non parte (DR-411).
4. [GitHub] Apri **Actions**.
5. [GitHub] Scegli il workflow **Rilascio**.
6. [GitHub] Fai clic su **Run workflow** e lascia il ramo `main`.
7. [GitHub] Scegli l'ambiente.
8. [GitHub] Incolla l'hash di 40 caratteri.

> **ATTENZIONE:** Spunta `migrazioni` solo se il rilascio porta migrazioni nuove. Prima di spuntarla
> in produzione, controlla che esista un backup riuscito della giornata.

9. [GitHub] Spunta `migrazioni`, se serve.
10. [GitHub] Avvia il lavoro e attendi la fine.
11. [GitHub] Leggi la riga JSON nel riepilogo del lavoro.
12. [server] Esegui i controlli. Sostituisci `<ambiente>`:

```bash
R=$(sudo readlink -f /opt/amoris/rilasci/<ambiente>/corrente)
C="sudo docker compose -f $R/infra/deploy/compose.yml --env-file /opt/amoris/segreti/<ambiente>.env --env-file $R/rilascio.env"
basename "$R"
$C ps --format '{{.Service}} {{.State}} {{.Health}}'
$C ps -a --format '{{.Service}} {{.State}} {{.ExitCode}}' db-init objects-init
$C exec api node -e "fetch('http://127.0.0.1:3002/health/ready').then((r) => { console.log(r.status); process.exit(r.ok ? 0 : 1); })"
```

13. [PC] Apri gli indirizzi della tabella in §3.7.

**Risultato:** la riga JSON ha `"esito":"ok"`. `basename` stampa l'hash rilasciato. Ogni servizio è
`running healthy`. `db-init` e `objects-init` sono usciti con 0. La salute dell'API risponde `200`.

**Se non funziona:**

| Sintomo | Causa probabile | Azione |
|---|---|---|
| Il lavoro fallisce prima del server | Immagine mancante; hash non su `main` | Leggi il messaggio d'errore del lavoro. Il server non è cambiato |
| `"fase":"credenziali"` o errore SSH | Chiave del rilascio sbagliata o scaduta | Controlla il segreto con HO-064; vedi HO-071 |
| `"fase":"configurazione"` | Chiave obbligatoria mancante nel file d'ambiente | Leggi il registro (sotto). Riporta solo il nome della chiave |
| `"fase":"rete"` | Ingresso spento o sottorete diversa | Controlla l'ingresso (§6.7, passo 5) |
| `"fase":"pull"` o `"login"` | Registro GHCR non raggiungibile | Riprova più tardi |
| `"fase":"migrazioni"` | Migrazione fallita | Non riprovare. Leggi il registro. Valuta il rientro con ripristino (§6.2) |
| `"fase":"avvio"` | Un servizio non diventa sano, anche per memoria | Leggi il registro; controlla `free -m`; valuta il rientro (§6.2) |

Per leggere il registro di un rilascio:

```bash
sudo ls -l /opt/amoris/rilasci/<ambiente>/registri/
sudo tail -n 50 /opt/amoris/rilasci/<ambiente>/registri/<nome del registro>
```

> **AVVERTENZA:** Il registro può contenere dati dell'applicazione. Non incollarlo in chat né in una
> issue. Riporta solo la fase e un riassunto della riga d'errore (DR-422).

Se il collegamento `corrente` non cambia, il rilascio precedente resta in funzione: `corrente` si
aggiorna solo a rilascio riuscito.

### 6.2 Fare il rientro

**Prerequisiti:**

- L'hash del rilascio precedente. Trovalo con:

```bash
sudo ls -lt /opt/amoris/rilasci/<ambiente>/
```

- Le immagini di quell'hash ancora presenti nel registro GHCR.
- La conferma puntuale del rientro.

**Caso A — il rilascio da annullare non ha eseguito migrazioni:**

1. Avvia il workflow **Rilascio** come in §6.1, passi 4–8, con l'hash precedente.
2. Lascia `migrazioni` senza spunta.
3. Esegui le verifiche di §6.1, passi 11–13.

**Risultato:** `basename "$R"` stampa l'hash precedente. Ogni servizio è sano.

**Caso B — il rilascio da annullare ha eseguito migrazioni:**

> **AVVERTENZA:** Il ripristino sostituisce tutto il database con il backup. Le modifiche fatte dopo
> il backup si perdono. Chiedi all'agente un handoff dedicato, con backup e conferma.

1. Ferma il sito per il pubblico secondo l'handoff.
2. Rilascia l'hash precedente senza migrazioni.
3. Ripristina il backup fatto prima del rilascio, su volumi vuoti (§5.6).
4. Riapplica le cancellazioni registrate (DR-381) prima di riaprire.

**Risultato:** il sito gira con la versione e i dati di prima del rilascio.

**Se non funziona:** se le immagini precedenti non esistono più, il rientro con il workflow fallisce
prima del server. Ferma l'ambiente con `<compose> down` (senza `-v`) e chiedi un handoff.

> **ATTENZIONE:** Non usare mai `down -v`. Cancella database, archivio e certificati
> (`infra/deploy/README.md` §5).

### 6.3 Controllare i backup 🕓

Fai questo controllo ogni settimana, e dopo ogni riavvio del server.

**Prerequisiti:** HO-059 e i timer della T8 eseguiti.

**Passi:**

1. [server] Controlla i timer:

```bash
systemctl list-timers 'amoris-*' --no-pager
```

2. [server] Leggi l'esito dell'ultimo backup:

```bash
<compose> --profile backup run --rm --no-deps --entrypoint cat backup /backup/state/last-backup.json
```

3. [server] Leggi l'esito dell'ultimo `check`, sostituendo `last-backup.json` con `last-check.json`.
4. [server] Leggi il journal dell'unità del backup:

```bash
journalctl -u <unità-del-backup> -n 20 --no-pager
```

5. [Console] Controlla nella Console di Hetzner che esistano al massimo 10 istantanee recenti.

**Risultato:** ogni timer ha una prossima esecuzione. Le righe JSON hanno `"outcome":"ok"` e una data
di oggi o di ieri. La Console mostra istantanee giornaliere.

**Se non funziona:**

| Codice | Significato | Azione |
|---:|---|---|
| 64 | Argomento mancante o non valido | Controlla l'unità di systemd |
| 74 | Volume di stato non scrivibile | Segnala all'agente il codice |
| 75 | Un altro backup o ripristino è in corso | Attendi e ricontrolla |
| 78 | Variabile, chiave SSH o `known_hosts` mancante o illeggibile | Controlla i permessi di `/etc/amoris/backup-chiavi/` (proprietario `10003`) |
| 10, 12 | Repository assente o password sbagliata | Fermati. Segnala il codice. Non rifare `init` |
| altro | Errore di uno strumento | Riporta il campo `failed_step` e il codice |

Il campo `failed_step` della riga JSON dice dove il comando si è fermato. La riga non contiene segreti.

### 6.4 Fare un ripristino di prova 🕓

Fai la prova almeno una volta prima dei dati reali, poi a ogni cambio importante. La prova avviene
nello staging (DR-412).

**Prerequisiti:**

- Un backup riuscito in produzione.
- Il file `staging.env` con le chiavi del ripristino (handoff della T9).
- Le regole `backup-out` dello staging applicate (HO-061 §6).
- La conferma puntuale per ogni passo che cancella o scrive.

> **AVVERTENZA:** Un backup della produzione con dati reali porta dati personali nello staging. Prima
> di farlo, chiedi all'agente se la prova è ammessa dal parere MI-06 (domanda 4).

> **AVVERTENZA:** I passi 2–3 cancellano database e archivio dello staging. Esegui la cancellazione
> solo per ID o per nome esatto, e solo nello staging.

**Passi:**

1. [server] Prepara `<compose>` con `<ambiente>` uguale a `staging` (§3.6).
2. [server] Ferma lo staging: `<compose> down`.
3. [server] Cancella solo i due volumi dati dello staging:

```bash
sudo docker volume ls --filter name=amoris-staging
sudo docker volume rm amoris-staging_db-data amoris-staging_objects-data
```

4. [server] Riavvia lo staging su volumi vuoti: `<compose> up -d --wait`.
5. [server] Ripristina l'ultimo backup:

```bash
<compose> --profile backup run --rm restore restore latest
```

6. [server] Confronta i conteggi con quelli della produzione, secondo l'handoff della T9.
7. [PC] Apri lo staging con la password e controlla una pagina, un articolo e un'immagine.

**Risultato:** la riga JSON del ripristino ha `"outcome":"ok"` e il campo `sessions_revoked`. I
conteggi coincidono. Lo staging mostra i contenuti del backup.

**Se non funziona:**

| Sintomo | Azione |
|---|---|
| Codice 65 | Database o bucket non vuoti. Ripeti i passi 2–4 |
| Errore in `db_restore` | Il database resta vuoto. Ripeti il passo 5 |
| Errore in `objects_restore` | Ripeti dal passo 2: il database è già pieno e un secondo tentativo è rifiutato |
| Errore in `sessions_revoke` | Non aprire lo staging. Segnala il codice |

La stessa prova si fa con la **copia del Centro** delle chiavi (HO-059 §10, procedura G2).

### 6.5 Ruotare una chiave

#### Procedura A — chiave del rilascio

**Prerequisiti:** accesso amministrativo al repository GitHub; sessione come `gestore`.

1. [PC] Crea una nuova chiave SSH secondo HO-064 §5.
2. [server] Sostituisci la riga in `/etc/ssh/authorized_keys/deploy` con la nuova chiave pubblica. Usa
   la forma di §3.4.
3. [GitHub] Sovrascrivi il segreto `RILASCIO_SSH_KEY` con la nuova chiave privata.
4. [PC] Cancella i file della chiave privata dal PC, dopo il salvataggio nel gestore di password.
5. Rilascia sullo staging l'hash già in uso (§6.1).

**Risultato:** il rilascio di prova ha `"esito":"ok"`. La chiave vecchia non entra più.

**Se non funziona:** con «Permission denied (publickey)», confronta le impronte delle due metà della
chiave come in HO-071.

Per revocare la chiave senza sostituirla, togli la riga da `authorized_keys` e cancella il segreto:

```bash
gh secret delete RILASCIO_SSH_KEY --repo <proprietario>/<repository>
```

#### Procedura B — chiave SSH dei backup

Segui HO-059 §12. In sintesi:

1. [server] Crea una chiave nuova (`ssh_key_nuova`) e installala sul sotto-account.
2. [server] Sostituisci i file in `/etc/amoris/backup-chiavi/`, proprietario `10003`, chiave `0400`.
3. [server] Esegui `check`:

```bash
<compose> --profile backup run --rm --no-deps backup check
```

4. [server] Togli la chiave vecchia dal sotto-account. Ripeti il `check`.
5. Rifai le due copie cifrate, il verbale e la prova con la copia del Centro.
6. Fatti restituire la copia vecchia del Centro e distruggila.

**Risultato:** `check` risponde `"outcome":"ok"` con la chiave nuova e senza la vecchia.

**Se non funziona:** con codice 78 controlla i permessi dei file. Non togliere la chiave vecchia
finché il `check` con la nuova non riesce.

#### Procedura C — password di un ruolo o dell'archivio

> **ATTENZIONE:** Il file d'ambiente è condiviso da tutti i servizi. Un errore di battitura ferma
> l'ambiente. Fai prima una copia del file con permessi `0640`.

1. [server] Genera il valore nuovo con il comando scritto sopra la sua riga (`openssl rand -hex …`).
2. [server] Apri il file con `sudoedit /opt/amoris/segreti/<ambiente>.env`.
3. [server] Sostituisci il valore e salva.
4. [server] Riavvia l'ambiente: `<compose> up -d --wait`.

**Risultato:** `db-init` e `objects-init` riallineano ruoli e utenti; ogni servizio torna `healthy`.

**Se non funziona:** rimetti la copia del file e rifai il passo 4.

### 6.6 Dare accesso al sito a una persona del Centro

L'area amministrativa richiede password e codice TOTP (DR-228). Ogni persona ha il proprio account.

**Prerequisiti:** indirizzo e nome della persona; un canale sicuro per la password temporanea
(DR-398); il ruolo concordato (per esempio `amministrazione`).

> **AVVERTENZA:** Il file temporaneo contiene indirizzo e nome di una persona reale. Scrivilo con
> `nano` e cancellalo subito, anche se il comando fallisce.

**Passi:**

1. [server] Crea una cartella temporanea privata e il file con due righe: indirizzo, poi nome.

```bash
D=$(mktemp -d ~/account.XXXXXX)
(umask 077; nano "$D/primo-account.txt")
```

2. [server] Crea l'account. Per lo staging, scrivi `staging` al posto di `production`:

```bash
<compose> run --rm --no-deps -T -e ACCOUNT_ROLE=amministrazione api node bin/account-create.js --ambiente production --conferma < "$D/primo-account.txt"
```

3. [server] Cancella la cartella:

```bash
rm -rf "$D"
```

4. Consegna la password temporanea stampata alla persona, su un canale sicuro.
5. Chiedi alla persona di entrare, attivare il TOTP e scegliere una nuova password.

**Risultato:** il comando stampa una sola riga, la password temporanea. La persona entra e attiva il
secondo fattore.

**Se non funziona:** senza `--ambiente` uguale all'ambiente o senza `--conferma` il comando rifiuta e
non scrive nulla. Correggi e ripeti.

Altre operazioni sugli account (`infra/deploy/README.md` §3):

| Caso | Comando o azione |
|---|---|
| Account bloccato per troppi tentativi | Attendi 15 minuti, oppure `bin/account-unblock.js` con indirizzo da file |
| Telefono perso | `bin/account-reset-totp.js`, dopo la verifica dell'identità (DR-397) |
| Persona che lascia l'incarico | Impostazioni > Sistema > «Persone e permessi», pulsante «Disattiva» |

Lo **staging** ha anche una password comune davanti a tutto il sito (DR-375). Consegnala solo a chi
partecipa alle prove. Per cambiarla segui HO-070 §10.1.

### 6.7 Il sito non risponde

**Prerequisiti:** accesso SSH come `gestore`.

**Passi:**

1. [PC] Apri `https://<nome-sito>/health/live/`. Annota il codice o il messaggio del browser.
2. [PC] Collegati al server con SSH. Se SSH non risponde, apri il pannello di Aruba e controlla che il
   server sia acceso.
3. [server] Controlla memoria e disco:

```bash
free -m
df -h /
```

4. [server] Controlla i contenitori:

```bash
sudo docker ps --format '{{.Names}} {{.Status}}'
```

5. [server] Controlla l'ingresso comune:

```bash
sudo docker compose -f /opt/amoris/ingresso/compose.yml --env-file /opt/amoris/ingresso/ingresso.env ps
```

6. [server] Se l'ingresso è fermo, riavvialo:

```bash
sudo docker compose -f /opt/amoris/ingresso/compose.yml --env-file /opt/amoris/ingresso/ingresso.env up -d --wait
```

7. [server] Controlla l'ambiente con `<compose> ps`.
8. [server] Se un servizio è fermo o non sano, riavvia l'ambiente con `<compose> up -d --wait`.
9. [server] Se il problema è iniziato dopo un rilascio, fai il rientro (§6.2).
10. [server] Se il server si è appena riavviato, controlla il ritorno:

```bash
last -x reboot | head -n 3
sudo ufw status | head -n 1
systemctl list-timers 'amoris-*' --no-pager
```

**Risultato:** `/health/live/` risponde `200`.

**Se non funziona:** non correggere a caldo in produzione. Fai il rientro (§6.2) e chiedi all'agente
un handoff. Riporta solo stati dei contenitori, codici e fasi.

> **ATTENZIONE:** Se il disco è pieno, non cancellare volumi. Chiedi un handoff: i volumi contengono
> database, archivio e certificati.

### 6.8 Accendere e spegnere lo staging (DR-439)

**Prerequisiti:** nessun rilascio in corso sullo staging.

1. [server] Prepara `<compose>` con `<ambiente>` uguale a `staging` (§3.6).
2. [server] Per spegnere: `<compose> down`.
3. [server] Per accendere: `<compose> up -d --wait`.

**Risultato:** spento, `sudo docker ps --filter name=amoris-staging` non mostra contenitori. Acceso,
mostra sette servizi `healthy`.

**Se non funziona:** se l'avvio fallisce per la rete, l'ingresso è spento (§6.7, passi 5–6).

> **ATTENZIONE:** `down` lascia i volumi. Non aggiungere mai `-v`.

### 6.9 Calendario a regime

| Frequenza | Attività | Chi |
|---|---|---|
| Ogni giorno, automatico | Backup della produzione 🕓; pulizia di sessioni e tentativi 🕓; rinnovo delle regole `backup-out` 🕓; istantanea della Storage Box 🕓 | Server e Hetzner |
| Ogni notte, automatico | Aggiornamenti di sicurezza; riavvio alle 04:30 se richiesto ✅ | Server |
| Ogni settimana, automatico | `check` del repository 🕓 | Server |
| Ogni settimana | Controllo dei backup (§6.3) | Manutentore |
| A ogni versione | Rilascio sullo staging, verifica, poi produzione (§6.1) | Manutentore, con conferma |
| Ogni anno | Rotazione della chiave del rilascio (§6.5 A) | Manutentore |
| A ogni cambio di persone | Rotazione delle chiavi dei backup; disattivazione degli account | Manutentore e Centro |
| Prima dei dati reali e dopo cambi importanti | Ripristino di prova (§6.4), anche con la copia del Centro | Manutentore e Centro |

---

## 7. Stato attuale e cosa manca

### 7.1 Già in funzione ✅

| Parte | Evidenza |
|---|---|
| CI con verifica completa e cinque immagini per commit | `.github/workflows/ci.yml` |
| Workflow di rilascio con comando forzato | `.github/workflows/rilascio.yml`, `rilascia.sh`, HO-064, HO-071 |
| Server indurito: SSH a chiave, firewall, aggiornamenti automatici | HO-062, HO-066 |
| Ingresso comune con Caddy 2.11.9 | HO-068 |
| Staging pubblicato con certificato vero, password e niente indicizzazione | HO-063, HO-070 (candidato `41fa537`) |
| Produzione installata con lo stesso candidato, **non pubblicata** | HO-072 |
| Segreti nei file d'ambiente, `root:deploy 640` | HO-067, HO-069 |
| Storage Box ordinata in Germania, DPA firmato | HO-058, DR-445 |
| Parere MI-06 ricevuto e registrato | DR-449…DR-453, HO-054 |

### 7.2 Pianificato 🕓

| Wave | Attività | Stato |
|---|---|---|
| W5 T8 | HO-059: sotto-account, istantanee, chiavi, `init`, due copie cifrate | da eseguire |
| W5 T8 | HO-061 §5–§7: firewall `backup-out`, pulizia giornaliera; timer di backup e `check` | da fare |
| W5 T8 | Prova che il server non cancella le istantanee | da fare |
| W5 T9 | Dati sintetici; ripristino sul server; primo backup vero e `check` | in attesa |
| W5 T9 | Ripristino nello staging con zero differenze; prova con la copia del Centro | in attesa |
| W5 T9 | Smoke test sullo staging; misure di memoria e caricamento da 100 MB; riavvio provato | in attesa |
| W5 T10 | Rapporto `docs/deploy/server-e-staging-1F-W5.md`; audit W5-1…W5-12; commit | in attesa |
| W6 | Invio delle compilazioni via SMTP Aruba; schermata «Compilazioni» con registro delle consultazioni; registro delle cancellazioni (DR-381); durata dei registri del rilascio (DR-427); esiti del parere MI-06 | in attesa |
| W7 | Nuovo backup di WordPress, import reale sullo staging, prova di rientro eseguita, misure di prestazione, `rollback-plan.md` e `gate-checklist.md` | in attesa; prima serve D229 |
| W8 | Passaggio in produzione: nome della produzione nell'ingresso, cambio dei record DNS, primo account, HSTS lungo, CSP applicata, sonda esterna, `release-report-<data>.md` | in attesa; prima servono D227 e D230 |
| W9 | Audit 1F-1…1F-12, ricostruzione da zero dalla sola documentazione, approvazione della fase | in attesa |

Il gate pre-gestionale si chiude solo dopo la W9 (condizione 15, DR-448). Fino ad allora nessuna fase
gestionale si pianifica.

### 7.3 Azioni attese dal proprietario

| # | Azione | Documento |
|---|---|---|
| 1 | Eseguire HO-059 e salvare la segnalazione | HO-059 |
| 2 | Archiviare in modo cifrato `source-private/` e `.reference/`, poi cancellare con conferma | HO-073 |
| 3 | Rispondere alle decisioni D229, D227, D230 quando l'agente le formula | chat |

---

## 8. Punti incerti e conflitti nelle fonti

Dove due fonti non concordano, questa guida segue la DR più recente.

| # | Conflitto | Fonti | Scelta della guida |
|---|---|---|---|
| 1 | Rotazione restic a 7 giornalieri e **4** settimanali nel codice e nel README | `infra/deploy/backup/amoris-backup:80`, `infra/deploy/README.md:319` contro DR-452 | DR-452 è incoerente (2 settimanali danno 7 giorni, non 21): decide D341 |
| 2 | Rotazione 7/4/6 con mensili | ADR-009 §4.5 (riga 130), `.planning/phases/1F/PLAN.md:30` | Superata da DR-379 e poi da DR-452 |
| 3 | MI-06 descrive la rotazione 7/4 | `docs/legal/MI-06-risposte-operative-HO-054.md:9` | Il parere precede DR-452, che ne deriva |
| 4 | «Server in Italia» | DR-334, `.planning/phases/1F/PLAN.md:17` | DR-443: data center `CZ-1`, Repubblica Ceca |
| 5 | Staging acceso solo per prove | DR-439 contro HO-072 §8 (staging acceso con la produzione) | DR-439 vale; l'applicazione è attesa dopo la T9 |
| 6 | Ripristino di prova del backup vero nello staging | W5-PLAN T9 e DR-412 contro MI-06 domanda 4 (collaudo con soli dati sintetici) | Oggi i dati sono sintetici; con dati reali serve una decisione |
| 7 | Comandi dal collegamento `corrente` | `infra/deploy/README.md` §3 (cartella reale) contro HO-061 §7, riga 182 (unità di systemd su `corrente`) | Coerenti per i lavori usa e getta; da confermare quando si scrivono i timer |
| 8 | Somma dei limiti di memoria | `infra/deploy/README.md` §7 (7168 MiB con l'ingresso) contro HO-072 riga 131 («circa 6,9 GiB») | Il README conta anche ingresso e backup |
| 9 | Orario del backup | HO-062 §8 (proposta 02:00), nessuna DR | Da decidere nella T8 |
| 10 | Durata dei registri del rilascio e potatura dei rilasci vecchi | DR-427, `infra/deploy/README.md` §10 | Decisione aperta, W6 |

---

## 9. Riferimenti

| Argomento | Documento |
|---|---|
| Stack, comandi, rilascio, backup | `infra/deploy/README.md` |
| Forma del deployment | `docs/decisions/adr/ADR-009-hosting-e-deployment.md` |
| Decisioni | `docs/decisions/decision-register.md` (DR-296…DR-454) |
| Prova del backup in locale | `docs/deploy/backup-verification.md` |
| Revisione di sicurezza | `docs/deploy/security-review-1F.md` |
| Server e accessi | HO-056, HO-058, HO-062, HO-066, HO-067, HO-068, HO-069 |
| Rilascio | HO-064, HO-070, HO-071, HO-072 |
| Backup e chiavi | HO-059, HO-061 |
| Privacy | `docs/legal/MI-06-risposte-operative-HO-054.md`, HO-060, HO-073 |
| Piano e stato | `.planning/phases/1F/PLAN.md`, `.planning/phases/1F/W5-PLAN.md`, `PROGRESS.md`, `docs/stato-fasi.html` |
