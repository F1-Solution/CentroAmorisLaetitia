# HO-069 — Ricontrollo di HO-067 e completamento di HO-064 (Fase 1F, W5)

**Stato:** ✅ **eseguito** il 2026-12-05 (§9).

**Scopo:** HO-064 e HO-067 risultano eseguiti, ma le segnalazioni non sono state salvate.
Questo documento serve a due cose:

1. ricontrollare sul server gli esiti di HO-067 e la riga di `authorized_keys` di HO-064, con
   comandi che stampano solo **nomi** e **conteggi**;
2. rifare la parte di HO-064 che su GitHub non risulta fatta.

**Tempo:** 30 minuti. **Chi esegue:** il manutentore, come `gestore` sul server e con `gh` sul PC.

---

## 1. Che cosa ha già controllato l'agente (2026-12-04, `gh api`, sola lettura)

| Voce di HO-064 | Atteso | Trovato |
|---|---|---|
| §5.5 segreto `RILASCIO_SSH_KEY` | presente | **assente**: nessun segreto nel repository, nessun ambiente, nessun segreto dell'organizzazione |
| §6.2 variabili `RILASCIO_HOST` e `RILASCIO_KNOWN_HOSTS` | presenti | **assenti** |
| §7.1 `sha_pinning_required` | `true` | **`false`** |
| §7.2 `default_workflow_permissions`, `can_approve_pull_request_reviews` | `read`, `false` | `read`, `false` ✅ |
| §8 cinque pacchetti GHCR | privati, collegati al repository | ✅ tutti e cinque |

Quindi, se HO-064 è stato eseguito, i comandi `gh` del §5.5, del §6.2 e del §7.1 non hanno avuto
effetto. Un motivo possibile è un altro account di `gh`, o un altro repository. La chiave privata
del §5 è stata cancellata dal PC (§5.6) e GitHub non ha il segreto: la coppia di chiavi va
rifatta.

## 2. Prerequisiti

- [ ] HO-062, HO-066 e HO-068 eseguiti.
- [ ] Password di `gestore` e gestore di password aperto.
- [ ] Sul PC, `gh auth status` mostra un account amministratore di `F1-Solution/CentroAmorisLaetitia`.

## 3. Regole di sicurezza

> **AVVERTENZA:** Non inviare all'agente password, chiavi private, valori dei file d'ambiente o
> l'uscita di un comando che li stampa. I comandi di questo documento stampano solo nomi e
> conteggi.

## 4. Procedura A — Ricontrollo di HO-067 sul server

1. **[server]** Chiavi vuote, valori in comune, proprietario e modo dei file d'ambiente:

   ```bash
   sudo grep -oE '^[A-Z0-9_]+=$' /opt/amoris/segreti/production.env /opt/amoris/segreti/staging.env
   sudo bash -c "comm -12 <(grep -E '^(POSTGRES_PASSWORD|S3_ACCESS_KEY|S3_SECRET_KEY|IP_HASH_SALT|CSRF_SECRET|SCRUB_SERVICE_TOKEN|DB_OWNER_PASSWORD|DB_APP_PASSWORD|DB_BACKUP_PASSWORD|S3_API_SECRET_KEY|S3_BACKUP_SECRET_KEY|TOTP_ENCRYPTION_KEY)=.+' /opt/amoris/segreti/production.env | cut -d= -f2- | sort) <(grep -E '^(POSTGRES_PASSWORD|S3_ACCESS_KEY|S3_SECRET_KEY|IP_HASH_SALT|CSRF_SECRET|SCRUB_SERVICE_TOKEN|DB_OWNER_PASSWORD|DB_APP_PASSWORD|DB_BACKUP_PASSWORD|S3_API_SECRET_KEY|S3_BACKUP_SECRET_KEY|TOTP_ENCRYPTION_KEY)=.+' /opt/amoris/segreti/staging.env | cut -d= -f2- | sort) | wc -l"
   sudo stat -c '%U:%G %a %n' /opt/amoris/segreti/production.env /opt/amoris/segreti/staging.env
   ```

   **Esito atteso:**
   - il primo comando, in tutti e due i file, stampa solo `IMAGE_TAG=`, `RESTIC_PASSWORD=` e le tre
     `BACKUP_SFTP_*=`; in `production.env` anche `STAGING_BASIC_AUTH_USER=` e
     `STAGING_BASIC_AUTH_HASH=`;
   - il secondo stampa `0`;
   - il terzo stampa `root:deploy 640` per tutti e due i file.

2. **[server]** `cloud-init`, aggiornamenti e SSH:

   ```bash
   apt list --upgradable 2>/dev/null | grep -c '^cloud-init/'
   sudo unattended-upgrade --dry-run 2>&1 | grep -ciE 'conffile prompt|error|traceback'
   sudo sshd -T | grep -Ei '^(permitrootlogin|passwordauthentication|kbdinteractiveauthentication) '
   ```

   **Esito atteso:** `0`; `0`; `permitrootlogin no`, `passwordauthentication no`,
   `kbdinteractiveauthentication no`.

Se un esito è diverso, riesegui la procedura corrispondente di HO-067 (§4 per i segreti, §6 per
`cloud-init`) e ripeti questo passo.

## 5. Procedura B — Riga di `authorized_keys` sul server

1. **[server]** Conta le righe del comando forzato:

   ```bash
   sudo grep -c '^restrict,command="/opt/amoris/rilascio/rilascia.sh" ssh-ed25519 ' /etc/ssh/authorized_keys/deploy
   sudo stat -c '%U:%G %a' /etc/ssh/authorized_keys/deploy
   ```

   Annota il numero: `0` vuol dire nessuna riga, `1` o più vuol dire che ci sono righe di chiavi
   ormai cancellate dal PC. Il proprietario atteso è `root:root 644`.

## 6. Procedura C — Rifare HO-064 §5, §6 e §7

1. Esegui HO-064 dal **§5.1 al §7.3**, nella stessa finestra di PowerShell, con **una sola
   differenza al §5.3**: nel file `/etc/ssh/authorized_keys/deploy` **cancella** tutte le righe che
   iniziano con `restrict,command=` (Ctrl+K su ciascuna, in `nano`), poi incolla la riga nuova.
   Così resta solo la chiave che finisce nel segreto.
2. Dopo il §5.3, il `grep -c` deve stampare `1`.
3. Dopo il §5.5 e il §6.2, ricontrolla dal PC:

   ```powershell
   gh secret list --repo F1-Solution/CentroAmorisLaetitia
   gh variable list --repo F1-Solution/CentroAmorisLaetitia
   gh api repos/F1-Solution/CentroAmorisLaetitia/actions/permissions
   ```

   **Esito atteso:** `RILASCIO_SSH_KEY`; `RILASCIO_HOST` e `RILASCIO_KNOWN_HOSTS`;
   `"sha_pinning_required":true`.

## 7. Che cosa fare se qualcosa non va

| Sintomo | Causa probabile | Cosa fare |
|---|---|---|
| `gh secret list` è vuoto subito dopo il §5.5 | `gh` autenticato con un altro account o un altro repository | `gh auth status`; ripeti il §5.5 con l'account amministratore |
| Il §4 mostra chiavi vuote fra le sei di HO-067 | file salvato senza i valori | HO-067 §4 per quel file, con valori nuovi |
| Il §4.2 mostra `1` su `cloud-init` | aggiornamento non eseguito | HO-067 §6 |
| Gli altri casi di HO-064 | — | HO-064 §9 |

## 8. Come segnalare il completamento

Scrivi all'agente un messaggio come questo, **e salvalo** prima di inviarlo:

```text
HO-069 fatto.
Data: <data>
§4.1 chiavi vuote: <uscita>; valori in comune: <numero>; stat: <due righe>
§4.2 cloud-init aggiornabile: <numero>; dry run: <numero>; sshd -T: <tre righe>
§5 righe di authorized_keys prima: <numero>; stat: <uscita>
HO-064 §5.3 grep dopo: 1; §5.4 uscita: 64, nessun elenco di /
gh secret list: <nomi>; gh variable list: <nomi>; sha_pinning_required: <valore>
CI rilanciata (HO-064 §7.3): <id>, <verde o rossa>
```

## 9. Esito

2026-12-05, tutti gli esiti come attesi:

- §4.1: chiavi vuote solo quelle attese; valori in comune 0; `root:deploy 640` per i due file;
- §4.2: `cloud-init` aggiornabile 0, dry run 0, `sshd -T` con i tre `no`;
- §5: righe del comando forzato prima 0, `root:root 644`;
- §6: dopo HO-064 §5.3 una riga; §5.4 esce con 64; su GitHub `RILASCIO_SSH_KEY`, `RILASCIO_HOST`,
  `RILASCIO_KNOWN_HOSTS` e `sha_pinning_required: true`, ricontrollati dall'agente; CI 47400821459
  verde.

HO-064 e HO-067 sono chiusi. Nella segnalazione sono comparsi l'indirizzo del server e la chiave
pubblica dell'host: non sono segreti, ma non si scrivono nel repository.
