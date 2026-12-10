# HO-061 — Azioni sul server nate dalla security review (Fase 1F, W5)

**Stato:** ✅ **§5–§7 eseguiti** il 2026-12-10 (esito al §12); §8–§10 restano come procedure e decisioni della `1F-W5`. Prima: ⏳ da eseguire dopo HO-076 e HO-059. Dal 2026-12-06 li **esegue l'agente** con
l'account `agente` (DR-456); il §4 è stato eseguito con HO-067 e HO-069. Questo documento raccoglie
ciò che la `1F-W4` lascia da fare sul server.

**Scopo:** applicare sul server le correzioni della security review che il codice da solo non
basta ad attivare: sottoreti, credenziali a privilegi minimi, firewall del backup, pulizia
periodica, procedure degli account. Rapporto completo: `docs/deploy/security-review-1F.md`.

**Stile:** come HO-059: una azione per passo, forma imperativa. Un'AVVERTENZA indica un rischio per
i dati o per la sicurezza.

**Dove si lavora:** sul server, in `bash`, da utente amministrativo con `sudo`. Sul server non c'è
un clone del repository: ogni comando d'ambiente parte dall'ultimo rilascio
(`/opt/amoris/rilasci/<ambiente>/corrente`, vedi `infra/deploy/README.md` §10) e va lanciato con
`sudo`, perché `rilasci/` e `segreti/` non sono leggibili dall'amministratore, che non è nel gruppo
`docker`. `<compose>` indica la seconda riga qui sotto, con `<ambiente>` uguale a `production` o
`staging`; la prima si ripete dopo ogni rilascio:

```bash
R=$(sudo readlink -f /opt/amoris/rilasci/<ambiente>/corrente)
sudo docker compose -f "$R/infra/deploy/compose.yml" --env-file /opt/amoris/segreti/<ambiente>.env --env-file "$R/rilascio.env"
```

Si passa dalla cartella reale dell'hash, come fa lo script: stessi percorsi, quindi nessuna
ricreazione inutile dei contenitori. `rilascio.env` va per ultimo: fissa `IMAGE_TAG` e `AMORIS_ENV`
del rilascio. I file dei segreti sono `/opt/amoris/segreti/production.env` e `staging.env`.

---

## 1. Decisioni già prese

| Id | Decisione | Esito |
|---|---|---|
| D288 | Sottoreti dei due ambienti | **DR-402**: `APP_SUBNET` obbligatoria e diversa per ambiente |
| D277 | Log | **DR-390**: niente IP in chiaro né query; rotazione 10 MB × 5 nel Compose |
| D279 | Perimetro delle correzioni | **DR-392**: R12, R14, R20, R21, R24 alla `1F-W5` |
| D289 | Bassi del riesame | **DR-403**: firewall all'avvio e rinnovo (N6), timer della pulizia (R25) alla `1F-W5` |
| D283, D284, D285 | Secondo fattore | **DR-397**, **DR-398**, **DR-399**: reimpostazione solo da CLI, password temporanea su canale sicuro, nessuna rotazione della chiave |
| D226 | Accesso allo staging | **DR-375**: password davanti a tutto lo staging |
| D291 | Avvisi residui delle immagini | **DR-405**: accettati in Fase 1; nuova scansione Trivy al primo rilascio |

## 2. Prerequisiti

- [ ] HO-056, HO-058 e HO-059 chiusi.
- [ ] Docker con il plugin `compose` installato a livello di sistema, utente `deploy`, cartelle e ingresso comune pronti (HO-062).
- [ ] Le procedure dal §5 in poi partono dalla cartella `corrente`, che esiste solo dopo il primo rilascio riuscito di ogni ambiente (§5).
- [ ] Un gestore di password (lo stesso di HO-056).
- [ ] 90 minuti.

## 3. Regole di sicurezza per tutto il documento

> **AVVERTENZA:** Non inviare all'agente password, hash, chiavi o il contenuto dei file
> d'ambiente. Per verificare un file usa solo i comandi di questo documento, che non stampano valori.

> **AVVERTENZA:** Non eseguire `docker compose config` senza `--quiet` e non incollare l'uscita di
> `docker inspect`: mostrano i segreti in chiaro (rischio accettato da DR-387).

## 4. Procedura A — File d'ambiente dei due ambienti

1. Copia `infra/deploy/.env.production.example` in `/opt/amoris/segreti/production.env` e
   `/opt/amoris/segreti/staging.env`, con proprietario `root:deploy` e permessi 640.
2. Scrivi `APP_SUBNET=10.77.84.0/24` nel file di produzione e `APP_SUBNET=10.77.85.0/24` in
   quello di staging. Scrivi anche la rete dei backup (DR-412): `BACKUP_OUT_SUBNET=10.77.86.0/24` e
   `BACKUP_OUT_BRIDGE=amoris-bkp-prod` in produzione, `10.77.87.0/24` e `amoris-bkp-stag` in staging.
3. Genera ogni segreto con il comando scritto sopra la sua riga. Ogni ambiente ha i propri:
   **nessun segreto in comune**. Comprende `POSTGRES_PASSWORD`, `S3_ACCESS_KEY`, `S3_SECRET_KEY`,
   `IP_HASH_SALT`, `CSRF_SECRET`, `SCRUB_SERVICE_TOKEN`, le cinque credenziali a privilegi minimi
   (`DB_OWNER_PASSWORD`, `DB_APP_PASSWORD`, `DB_BACKUP_PASSWORD`, `S3_API_SECRET_KEY`,
   `S3_BACKUP_SECRET_KEY`) e `TOTP_ENCRYPTION_KEY`: ogni riga con «Generare con» sopra.
   Scrivi in ogni file anche `INGRESS_SUBNET`, uguale alla sottorete della rete d'ingresso di quell'ambiente
   (`10.77.88.0/24` in produzione, `10.77.89.0/24` in staging), e i due percorsi del backup (HO-059, obbligatori
   anche in staging): `BACKUP_SSH_KEY_PATH=/etc/amoris/backup-chiavi/ssh_key` e
   `BACKUP_KNOWN_HOSTS_PATH=/etc/amoris/backup-chiavi/known_hosts`.
4. Solo nel file di staging: compila `STAGING_BASIC_AUTH_USER` e `STAGING_BASIC_AUTH_HASH` con il
   comando scritto sopra le due righe; l'hash va tra apici singoli. In produzione restano vuote.
5. Conserva `TOTP_ENCRYPTION_KEY` di produzione nel gestore di password, con gli altri segreti.
   Se si perde, tutti i secondi fattori vanno reimpostati (DR-399).
6. Verifica ciascun ambiente **dopo il suo primo rilascio** (§5): prima non c'è la cartella
   `corrente`. Senza stampare valori:

   ```bash
   <compose> config --quiet && echo OK
   ```

**Esito atteso:** `OK` per entrambi gli ambienti. Prima del primo rilascio i controlli sono quelli dello
script di rilascio, che si ferma in fase `configurazione` se manca `INGRESS_SUBNET` o un percorso del backup
non è assoluto. **Se fallisce:** il messaggio nomina la chiave mancante (per esempio «manca APP_SUBNET»):
compila quella riga e ripeti. Per un rilascio fallito leggi il registro sul server (`infra/deploy/README.md` §10).

## 5. Procedura B — Avvio con ruoli e utenti a privilegi minimi [agente]

Dal 2026-12-06 i §5–§7 li **esegue l'agente** con l'account `agente` (DR-456, HO-076, script
versione 2). Tu approvi in chat i passi che scrivono sul server.

I due ambienti sono già avviati con `--migrazioni` (HO-070, HO-072) e lo staging è partito dopo la
produzione senza «pool overlaps» (HO-072 §4). Resta il controllo delle uscite, che non scrive nulla:

```powershell
ssh amoris-agente stato production
ssh amoris-agente stato staging
```

**Esito atteso:** in entrambi `db-init exited` e `objects-init exited` con codice `0`, gli altri
servizi `running healthy`. **Se fallisce:** l'agente legge il registro sul server e riporta solo la
riga d'errore.

## 6. Procedura C — Firewall della rete `backup-out` (R13, N6) [agente]

Prerequisito: HO-059 §8 eseguito, perché lo script risolve `BACKUP_SFTP_HOST`. Lo staging non ha
ancora `BACKUP_SFTP_HOST`: riceve le sue regole con la prova di ripristino della T9.

Per confermare scrivi in chat: «Confermo il firewall di backup-out della produzione».

```powershell
ssh amoris-agente firewall installa production
ssh amoris-agente firewall verifica production
```

`firewall installa` fa quattro cose:

1. copia `infra/deploy/firewall/backup-out.sh` dal rilascio in uso in
   `/opt/amoris/rilascio/backup-out.sh` (`root:root`, `0755`);
2. applica e verifica le regole della catena `AMORIS-BKP-OUT-PRODUCTION`;
3. scrive `amoris-backup-out-production.service` e il suo `.timer`, che rinnova le regole 2 minuti
   dopo l'avvio e poi ogni giorno, perché l'indirizzo della Storage Box può cambiare;
4. attiva il timer.

Rifà la copia a ogni nuova esecuzione: dopo un rilascio che cambia lo script, basta ripeterla.

**Esito atteso:** due righe con `"esito":"ok"`. La prova dopo un riavvio del server si fa nella T9,
con il riavvio su conferma.

**Se fallisce:** con codice 2 la Storage Box non si risolve e la rete resta chiusa (fallisce
chiuso): controlla HO-059 §5 e il DNS dell'host. Con codice 64 manca o è sbagliato `AMORIS_ENV`,
`BACKUP_OUT_SUBNET` o `BACKUP_OUT_BRIDGE`, oppure il prefisso è fuori da `/16`–`/32`, oppure sottorete
o bridge sono già usati dall'altro ambiente.

> **AVVERTENZA:** Il DNS verso i resolver dell'host resta un canale lento d'uscita (N6). Se il
> piano sceglie indirizzi fissi per la Storage Box, il DNS si può togliere.

## 7. Procedura D — Pulizia giornaliera di sessioni e tentativi (R25, N4) [agente]

Per confermare scrivi in chat: «Confermo i timer della pulizia».

```powershell
ssh amoris-agente pulizia installa
ssh amoris-agente pulizia esegui production
ssh amoris-agente pulizia esegui staging
ssh amoris-agente timer stato
```

`pulizia installa` scrive e attiva `amoris-auth-purge-production` (ogni giorno alle 03:30) e
`amoris-auth-purge-staging` (alle 03:40). Le unità eseguono lo script dell'agente da root, che lancia
`bin/auth-purge.js` con un contenitore usa e getta dal rilascio in uso. `pulizia esegui` fa la stessa
cosa subito e stampa solo la riga dei conteggi.

**Esito atteso:** per ogni ambiente «Pulizia eseguita: N sessioni e M righe di tentativi
cancellate.»; `timer stato` mostra le prossime esecuzioni. Quando lo staging è spento (DR-439) la sua
pulizia fallisce senza conseguenze: la ripete il giorno dopo, con `Persistent=true`.

Finché la T9 non ripristina lo schema il database non ha la tabella `sessions`: dalla versione 7
(D346, DR-460) la risposta è `{"comando":"pulizia esegui production","esito":"ok","saltata":"schema assente"}`.
In caso d'errore lo script riporta solo un `motivo`: `permesso`, `immagine`, `connessione`, `query`
o `sconosciuto`.

### 7.1 [tu] Diagnosi della pulizia (2026-12-10)

Con lo script versione 6 la pulizia risponde `Failed query: delete from sessions ...` in entrambi gli
ambienti. Il messaggio non dice la causa. Questo controllo la cerca senza cambiare nulla: lavora in una
transazione annullata, con il ruolo dell'API, e stampa solo proprietari, permessi e il numero di righe
o l'errore. Nessun dato delle tabelle.

**[server, come `gestore`]**

```bash
R=$(sudo readlink -f /opt/amoris/rilasci/production/corrente)
sudo docker compose -f "$R/infra/deploy/compose.yml" --env-file /opt/amoris/segreti/production.env --env-file "$R/rilascio.env" exec -T db sh -c 'psql -X -U "$POSTGRES_USER" -d "$POSTGRES_DB"' <<'SQL'
SELECT tablename, tableowner FROM pg_tables WHERE tablename IN ('sessions', 'audit_log');
BEGIN;
SET LOCAL ROLE amoris_app;
SELECT has_table_privilege('sessions', 'DELETE') AS sessions_delete,
       has_table_privilege('audit_log', 'UPDATE') AS audit_update,
       has_table_privilege('audit_log', 'DELETE') AS audit_delete;
DELETE FROM sessions WHERE expires_at < now() - interval '30 days' OR revoked_at < now() - interval '30 days';
DELETE FROM audit_log WHERE false;
ROLLBACK;
SQL
```

**Esito atteso:** due proprietari, tre `t` o `f`, due righe `DELETE <n>` oppure una riga `ERROR: ...`,
infine `ROLLBACK`. Incolla in chat tutta l'uscita: non contiene dati personali.

## 8. Procedura E — Account e secondo fattore

- **Primo account di produzione (R24):** `account-create` funziona sul server con `--ambiente <production|staging> --conferma`, genera la password temporanea e impone TOTP e cambio al primo accesso; comando completo in `infra/deploy/README.md` §3, «Primo account» (DR-228, DR-398).
- **Account bloccato** e **secondo fattore perso:** comandi in `infra/deploy/README.md` §3.
  Verifica l'identità della persona prima di reimpostare il secondo fattore (DR-397).

## 9. Procedura F — Scansione delle immagini al primo rilascio (DR-405)

Prima del primo rilascio in produzione, l'agente ricostruisce le immagini sulle basi più recenti
per digest (Node, Chainguard per `mc`, `restic` se esce una release correttiva) e le scansiona con
Trivy, riportando solo i conteggi. Il manutentore non deve eseguire nulla: approva il rilascio
solo con il nuovo esito in mano.

**Esito atteso:** nessun critico o alto con correzione disponibile non applicata, oppure una nuova
decisione registrata.

## 10. Da decidere nella `1F-W5` (non sono comandi)

| Voce | Rilievo | Che cosa serve |
|---|---|---|
| Storage Box: chi può cancellare le istantanee; istantanee del fornitore entro 35 giorni | R12, R14 | configurazione verificata del sotto-account e delle istantanee, insieme a HO-058/HO-059 |
| HSTS più lungo | R20 | durata da scegliere dopo la verifica di HTTPS |
| CSP applicata | R21, DR-364 | raccolta delle segnalazioni, poi decisione su nonce o hash |
| Separazione dello staging | MI-06 domanda 12 | stesso demone e stesso kernel: limiti di CPU e memoria da dichiarare al Centro |

## 11. Come segnalare il completamento

L'agente compila l'esito con le uscite dei §5–§7. Tu confermi in chat i due passi che scrivono
(§6 e §7). Non incollare valori dei file d'ambiente.

## 12. Esito

Eseguito dall'agente il 2026-12-10, con le conferme in chat per il §6 e il §7.

| Passo | Esito |
|---|---|
| §5 `stato` | production e staging: `db-init` e `objects-init` usciti con 0, gli altri servizi `running healthy` |
| §6 firewall | `firewall installa production` e `firewall verifica production`: `"esito":"ok"`; timer di rinnovo attivo |
| §7 timer | `pulizia installa`: `"esito":"ok"` |
| §7 esecuzione | production e staging: `"passo":"pulizia"`, codice 1. Lo script versione 5 cercava i conteggi su stdout, ma `auth-purge` li scrive su stderr, e non riportava il messaggio d'errore. La versione 6 corregge entrambe le cose; la causa del codice 1 la dà il registro sul server |
| §7 versione 6 | production e staging: `Failed query: delete from sessions ...` |
| §7.1 diagnosi | nessuna tabella `sessions` né `audit_log`: `relation "sessions" does not exist`. Atteso: HO-070 e HO-072 hanno rilasciato senza migrazioni, lo schema arriva con il ripristino della T9. Non è un errore del codice né dei permessi; seguito in D346 |
| §7 versione 7 | production e staging: `"esito":"ok","saltata":"schema assente"` (DR-460); la pulizia riparte da sola dopo il ripristino della T9 |

Più di 5 connessioni SSH in 30 secondi fanno scattare `ufw limit` (HO-062): l'agente distanzia i comandi.
