# HO-059 — Sotto-account, istantanee e chiavi dei backup (Fase 1F, W5, T8)

**Stato:** ⏳ **da eseguire**. Rivisto il 2026-12-06 per DR-438: il server entra nella Storage Box
con un **sotto-account** limitato alla cartella del repository, e la Storage Box fa **istantanee
giornaliere**, 10 tenute. Assorbe la revisione di HO-058 prevista dalla T8. La produzione non
pubblicata è sul server (HO-072).

**Scopo:**

1. creare il sotto-account del server e il calendario delle istantanee;
2. creare la password del repository restic e la chiave SSH del sotto-account, e metterle sul
   server;
3. creare il repository (`init`);
4. custodire **due copie cifrate** delle chiavi fuori dal server e fuori dai backup, una al
   manutentore e una al Centro (DR-380), e provare il ripristino con la copia del Centro.

Senza la password e la chiave, i backup non si leggono.

**Stile:** una azione per passo, forma imperativa. Un'AVVERTENZA indica un rischio per i dati o per
la sicurezza. Un'ATTENZIONE indica un rischio di perdere l'accesso ai backup.

**Dove si lavora:** **[Console]** nella Console di Hetzner, dal browser; **[server]** sul server,
in `bash`, come `gestore`; **[PC]** sul computer del manutentore, in PowerShell.

**Tempo:** 90 minuti, più la consegna al Centro (§10).

---

## 1. Decisioni già prese

| Id | Decisione | Esito |
|---|---|---|
| D192 | Backup fuori dal server, cifrati prima dell'invio | **DR-298** |
| D224 | Destinazione e strumento | **DR-335**: Hetzner Storage Box, restic via SFTP |
| D262 | Ambienti sottoposti a backup | **DR-372**: solo la produzione. Lo staging riceve i ripristini: le sue chiavi arrivano con l'handoff della T9 |
| D268 | Custodia della password e della chiave SSH | **DR-380**: due copie cifrate, una al manutentore e una al Centro; prova di ripristino con la copia del Centro prima dei dati reali |
| D301 | Accessi e istantanee della Storage Box | **DR-438**: sotto-account limitato alla cartella del repository; utente principale solo nel gestore di password; istantanee giornaliere, 10 tenute (al massimo 10 giorni, sotto i 35 di DR-379) |
| — | Parere MI-06, punti 7b e 12 | la chiave non dipende da una sola persona; recupero provato |

**Perché il sotto-account:** il server conosce solo il sotto-account. Se il server viene
compromesso, l'attaccante vede e può cancellare il repository, ma non le istantanee. Quelle si
gestiscono solo dalla Console, con l'utente principale, che non sta sul server.

## 2. Prerequisiti

- [ ] HO-058 eseguito (2026-11-16): accesso alla Console di Hetzner; nella Storage Box SSH support
      ed External reachability attivi.
- [ ] Password «Storage Box Amoris — utente principale» nel gestore di password. Serve solo per la
      Console, **non** si scrive sul server.
- [ ] Produzione rilasciata (HO-072). `/opt/amoris/segreti/production.env` (`<file-ambiente>`)
      contiene già le righe **vuote** `RESTIC_PASSWORD=`, `BACKUP_SFTP_HOST=`,
      `BACKUP_SFTP_USER=`, `BACKUP_SFTP_PATH=`, `BACKUP_SSH_KEY_PATH=` e
      `BACKUP_KNOWN_HOSTS_PATH=` (HO-069 §4.1), e le righe `BACKUP_OUT_SUBNET` e `BACKUP_OUT_BRIDGE`
      compilate (HO-061 §4).
- [ ] Sul PC: OpenSSH (`ssh`, `scp`) e 7-Zip.
- [ ] Una persona del Centro che custodisce la copia istituzionale, e un supporto per consegnargliela
      (per esempio una chiavetta USB).
- [ ] Un canale **diverso** per consegnare la parola d'ordine della copia del Centro (busta chiusa o
      gestore di password del Centro): mai insieme al supporto.

## 3. Regole di sicurezza per tutto il documento

> **AVVERTENZA:** Non inviare all'agente password, chiavi private, parole d'ordine o il contenuto
> dei file di chiavi. L'agente non deve riceverli (`deployment-gate`).

> **AVVERTENZA:** Non scrivere password o chiavi in Git, nei log, nei messaggi di commit, nelle
> email o in chat. Non salvarle dentro la cartella del repository.

> **AVVERTENZA:** La password dell'utente principale della Storage Box non va mai sul server, né
> in un comando eseguito sul server.

> **ATTENZIONE:** Se perdi la password del repository, i backup non si leggono più e non c'è modo
> di recuperarli. Per questo servono due copie in mani diverse.

I nomi dei menu della Console possono cambiare. Se un nome è diverso, segui il senso del passo e
annota la differenza nella segnalazione (§13).

## 4. Procedura A — Sotto-account e istantanee [Console]

### A1 — Crea il sotto-account del server

1. Apri la Console di Hetzner e la Storage Box `amoris-backup` (il nome scelto in HO-058).
2. Apri la scheda **Sub-accounts** e scegli **Create sub-account**.
3. Compila:

   | Campo | Valore |
   |---|---|
   | Base directory | `amoris-produzione` |
   | Description | `server Amoris, produzione` |
   | SSH support | attivo |
   | External reachability | attivo (il server è da Aruba, fuori dalla rete di Hetzner) |
   | Samba, WebDAV | disattivi |
   | Read-only | **disattivo**: il server scrive i backup |
   | Password | generata dal gestore di password, almeno 24 caratteri |

4. Salva la password nel gestore, nella voce «Storage Box Amoris — sotto-account produzione».
   Serve solo per installare la chiave (§6) e per le rotazioni.
5. Annota il **nome utente** del sotto-account (della forma `<utente-principale>-sub1`) e il suo
   **server** (della forma `<utente-principale>-sub1.your-storagebox.de`). Non sono segreti, ma non
   vanno nel repository. Nel resto del documento sono `<utente-sub>` e `<host-sub>`.

**Esito atteso:** il sotto-account compare nell'elenco con la sua cartella. Se la Console chiede di
creare prima la cartella, creala con lo stesso nome dal file manager della Console, poi ripeti.

### A2 — Attiva le istantanee giornaliere

1. Apri la scheda **Snapshots** della stessa Storage Box.
2. Apri le **istantanee automatiche** (snapshot plan) e compila:

   | Campo | Valore |
   |---|---|
   | Frequenza | ogni giorno |
   | Ora | 05:00 (ora indicata dalla Console; annota se è UTC o ora locale) |
   | Numero massimo di istantanee | 10 |

3. Salva.

**Perché alle 05:00:** il backup notturno si programmerà prima (timer della T8), così l'istantanea
contiene il backup appena fatto.

**Esito atteso:** il piano risulta attivo, ogni giorno, massimo 10. La prima istantanea compare
dopo la prossima ora programmata: la controlli nella segnalazione della T8 sui timer, non ora.

### A3 — Lascia l'utente principale fuori dal server

Non installare chiavi sull'utente principale e non scriverne la password sul server. L'utente
principale serve solo per la Console: istantanee, sotto-account e ripristini da un'istantanea.

## 5. Procedura B — Fissa la chiave dell'host del sotto-account [server]

Questo passo evita di fidarsi di un server falso: la chiave dell'host si fissa **prima** di
collegarsi con la password.

1. Crea la cartella delle chiavi:

   ```bash
   sudo install -d -m 0755 /etc/amoris/backup-chiavi
   ```

2. Leggi la chiave dell'host del sotto-account sulla porta 23:

   ```bash
   cd /etc/amoris/backup-chiavi
   ssh-keyscan -p 23 -t ed25519 "<host-sub>" | sudo tee known_hosts >/dev/null
   ```

3. Mostra l'impronta:

   ```bash
   ssh-keygen -lf known_hosts
   ```

4. Apri la documentazione di Hetzner sulle impronte delle chiavi dell'host delle Storage Box.
   Confronta l'impronta SHA256 per `ssh-ed25519`.
5. Se le impronte sono **uguali**, continua. Se sono diverse, **fermati** (§11).

**Esito atteso:** il file `known_hosts` contiene una riga che comincia con
`[<host-sub>]:23 ssh-ed25519`. La forma con le parentesi quadre e la porta è obbligatoria: senza,
la verifica dell'host nel contenitore fallisce.

## 6. Procedura C — Crea la chiave SSH e installala sul sotto-account [server]

1. Crea la coppia di chiavi, **senza** frase d'accesso, perché il backup parte da solo:

   ```bash
   cd /etc/amoris/backup-chiavi
   sudo ssh-keygen -t ed25519 -N '' -C amoris-backup -f ssh_key
   ```

2. Installa la chiave pubblica sul sotto-account. Il comando chiede la password «Storage Box
   Amoris — sotto-account produzione» del gestore. **Non** quella dell'utente principale:

   ```bash
   sudo cat ssh_key.pub | ssh -p 23 -o UserKnownHostsFile=/etc/amoris/backup-chiavi/known_hosts -o StrictHostKeyChecking=yes "<utente-sub>@<host-sub>" install-ssh-key
   ```

3. Dai i permessi giusti. Il contenitore gira con l'utente **10003** e deve leggere i file:

   ```bash
   sudo chown 10003:10003 ssh_key ssh_key.pub known_hosts
   sudo chmod 0400 ssh_key
   sudo chmod 0444 ssh_key.pub known_hosts
   ```

4. Controlla che la chiave entri senza password:

   ```bash
   sudo ssh -p 23 -i ssh_key -o IdentitiesOnly=yes -o BatchMode=yes -o UserKnownHostsFile=known_hosts -o StrictHostKeyChecking=yes "<utente-sub>@<host-sub>" ls -la
   ```

**Esito atteso:** il passo 4 mostra la cartella del sotto-account (al massimo `.ssh`), senza
chiedere password e senza avvisi sulla chiave dell'host.

## 7. Procedura D — Prova che il server resta nella sua cartella [server]

Questi comandi provano il criterio W5-6: con la chiave del server non si esce dalla cartella del
sotto-account e non si raggiungono le istantanee. `S` è il comando SSH del passo 4 della §6:

```bash
cd /etc/amoris/backup-chiavi
S="sudo ssh -p 23 -i ssh_key -o IdentitiesOnly=yes -o BatchMode=yes -o UserKnownHostsFile=known_hosts -o StrictHostKeyChecking=yes <utente-sub>@<host-sub>"
$S ls -la /; echo "uscita $?"
$S ls -la ..; echo "uscita $?"
$S ls -la /.zfs/snapshot; echo "uscita $?"
```

**Esito atteso:**

- i primi due comandi mostrano **solo** il contenuto della cartella del sotto-account, la stessa
  della §6, oppure un errore. Non devono comparire altre cartelle della Storage Box;
- il terzo risponde con un errore («No such file or directory» o simile) e un'uscita diversa da 0.

Se compare una cartella che non è del sotto-account, o il terzo elenca istantanee, **fermati**
(§11).

## 8. Procedura E — Password del repository, file d'ambiente e `init` [server]

1. Crea la password del repository:

   ```bash
   umask 077
   openssl rand -hex 32 > ~/restic-password.txt
   cat ~/restic-password.txt
   ```

2. Nel gestore di password, crea la voce «Backup Amoris — password del repository» e incolla il
   valore.
3. Apri il file d'ambiente con `sudoedit /opt/amoris/segreti/production.env`. Le righe esistono
   già, **vuote**: completale, non aggiungerne di nuove.

   ```text
   RESTIC_PASSWORD=<valore del passo 1>
   BACKUP_SFTP_HOST=<host-sub>
   BACKUP_SFTP_USER=<utente-sub>
   BACKUP_SFTP_PATH=repo
   BACKUP_SSH_KEY_PATH=/etc/amoris/backup-chiavi/ssh_key
   BACKUP_KNOWN_HOSTS_PATH=/etc/amoris/backup-chiavi/known_hosts
   ```

   `BACKUP_SFTP_PATH` è relativo alla cartella del sotto-account: il repository sta in
   `amoris-produzione/repo`. La porta 23 è già il valore predefinito.

4. Controlla, senza stampare valori:

   ```bash
   F=/opt/amoris/segreti/production.env
   for k in RESTIC_PASSWORD BACKUP_SFTP_HOST BACKUP_SFTP_USER BACKUP_SFTP_PATH BACKUP_SSH_KEY_PATH BACKUP_KNOWN_HOSTS_PATH; do printf '%s %s %s\n' "$k" "$(sudo grep -c "^$k=" "$F")" "$(sudo grep -c "^$k=." "$F")"; done
   sudo stat -c '%U:%G %a' "$F"
   ```

   **Esito atteso:** sei righe `<chiave> 1 1`; poi `root:deploy 640`.

5. Crea il repository dal rilascio in uso:

   ```bash
   R=$(sudo readlink -f /opt/amoris/rilasci/production/corrente)
   sudo docker compose -f "$R/infra/deploy/compose.yml" --env-file /opt/amoris/segreti/production.env --env-file "$R/rilascio.env" --profile backup run --rm --no-deps backup init
   ```

**Esito atteso:** una riga JSON con `"outcome":"ok"` e `"repository":"created"`. Se il repository
esiste già, `"repository":"present"`.

Il firewall della rete `backup-out` (HO-061 §6) si applica **dopo** questo handoff: legge
`BACKUP_SFTP_HOST`, che prima era vuoto.

## 9. Procedura F — Prepara le due copie cifrate

Le copie contengono la password del repository, la chiave SSH privata e pubblica e il
`known_hosts`. **Mai** una copia si tiene sul server o in un backup. La password del sotto-account
resta nel gestore di password: con la chiave non serve.

### F1 — Raccogli i file [server]

```bash
sudo tar -C /etc/amoris/backup-chiavi -cf ~/chiavi-backup.tar ssh_key ssh_key.pub known_hosts
sudo chown "$USER" ~/chiavi-backup.tar
tar -rf ~/chiavi-backup.tar -C ~ restic-password.txt
```

### F2 — Porta il pacchetto sul PC [PC]

1. Apri PowerShell sul PC. Crea una cartella **fuori da qualunque repository**:

   ```powershell
   $cartella = Join-Path $env:USERPROFILE 'amoris-chiavi-backup'
   New-Item -ItemType Directory -Path $cartella
   Set-Location $cartella
   ```

2. Scarica il pacchetto. Sostituisci `<IPv4>`:

   ```powershell
   scp "gestore@<IPv4>:chiavi-backup.tar" .
   ```

### F3 — Cancella i file in chiaro dal server [server]

```bash
shred -u ~/chiavi-backup.tar ~/restic-password.txt
```

Non cancellare `/etc/amoris/backup-chiavi`: serve al servizio.

### F4 — Crea la copia del manutentore [PC]

1. Esegui. 7-Zip chiede una parola d'ordine due volte: usa una frase lunga e nuova:

   ```powershell
   $sz = 'C:\Program Files\7-Zip\7z.exe'
   & $sz a -t7z -mhe=on -p copia-manutentore.7z chiavi-backup.tar
   ```

2. Nel gestore di password, crea la voce «Backup Amoris — parola d'ordine della copia del
   manutentore».
3. Controlla l'archivio. 7-Zip chiede la parola d'ordine:

   ```powershell
   & $sz t -p copia-manutentore.7z
   ```

4. Metti `copia-manutentore.7z` su un supporto che resta fuori dal server, per esempio un disco
   cifrato del manutentore.

### F5 — Crea la copia del Centro [PC]

1. Esegui. Usa una parola d'ordine **diversa** da quella del manutentore:

   ```powershell
   & $sz a -t7z -mhe=on -p copia-centro.7z chiavi-backup.tar
   & $sz t -p copia-centro.7z
   Get-FileHash -Algorithm SHA256 copia-centro.7z
   ```

2. Scrivi la parola d'ordine su carta e chiudila in una busta. Non salvarla sul PC.
3. Copia `copia-centro.7z` sul supporto del Centro (chiavetta USB).
4. Annota l'impronta SHA256 mostrata: va nel verbale.

### F6 — Cancella i file in chiaro dal PC [PC]

```powershell
Remove-Item chiavi-backup.tar
Set-Location $env:USERPROFILE
cipher /w:"$cartella"
```

`cipher /w` sovrascrive lo spazio libero della cartella: ci vuole qualche minuto. Lascia sul PC
solo le due copie cifrate, se non le hai già spostate.

**Esito atteso:** sul server non resta alcuna copia in chiaro oltre ai file di
`/etc/amoris/backup-chiavi` e al file d'ambiente. Sul PC non resta alcun file in chiaro.

## 10. Procedura G — Consegna la copia al Centro e prova il ripristino

### G1 — Consegna

1. Consegna a mano il supporto con `copia-centro.7z` alla persona che custodisce la copia
   istituzionale del Centro.
2. Consegna la busta con la parola d'ordine **separatamente**, in un altro momento o a un'altra
   persona del Centro.
3. Compila il verbale di consegna. Non scrivere password, parole d'ordine o chiavi.

```text
Verbale di consegna — copia istituzionale delle chiavi dei backup
Data: <data>
Consegnato da: <ruolo del manutentore>     Ricevuto da: <ruolo del custode del Centro>
Contenuto: password del repository e chiave SSH dei backup, archivio cifrato
Impronta SHA256 dell'archivio: <impronta>
Supporto: <tipo di supporto>      Luogo di custodia: <luogo>
Parola d'ordine: consegnata a parte, in busta chiusa, il <data> a <ruolo>
Copia del manutentore: custodita fuori dal server e fuori dai backup
Prova di ripristino con la copia del Centro: <data e esito>
Firme dei due ruoli: <firme>
```

### G2 — Prova con la copia del Centro

La prova si fa **prima** di mettere dati reali sul server, con la copia del Centro, non con quella
del manutentore. Si può fare in un secondo momento, ma prima della T9.

1. **[PC]** Chiedi al custode il supporto e la busta. Decifra e invia. Sostituisci `<IPv4>`:

   ```powershell
   $sz = 'C:\Program Files\7-Zip\7z.exe'
   & $sz x -p copia-centro.7z -o"$env:USERPROFILE\prova-centro"
   scp "$env:USERPROFILE\prova-centro\chiavi-backup.tar" "gestore@<IPv4>:"
   ```

2. **[server]** Estrai in una cartella temporanea e dai i permessi:

   ```bash
   mkdir -m 0700 ~/prova-centro && tar -C ~/prova-centro -xf ~/chiavi-backup.tar
   sudo chown 10003:10003 ~/prova-centro/ssh_key ~/prova-centro/known_hosts
   ```

3. **[server]** Esegui `check` con **quei** file e quella password, dal rilascio in uso. I valori
   stanno in un terzo file d'ambiente con permessi 600, che prevale sugli altri: sulla riga di
   `sudo` finirebbero nel suo log.

   ```bash
   R=$(sudo readlink -f /opt/amoris/rilasci/production/corrente)
   (umask 077 && printf 'RESTIC_PASSWORD=%s\nBACKUP_SSH_KEY_PATH=%s\nBACKUP_KNOWN_HOSTS_PATH=%s\n' "$(cat ~/prova-centro/restic-password.txt)" "$HOME/prova-centro/ssh_key" "$HOME/prova-centro/known_hosts" > ~/prova-centro/prova.env)
   sudo docker compose -f "$R/infra/deploy/compose.yml" --env-file /opt/amoris/segreti/production.env --env-file "$R/rilascio.env" --env-file "$HOME/prova-centro/prova.env" --profile backup run --rm --no-deps backup check
   ```

   Il metodo è sicuro perché la password è esadecimale (`openssl rand -hex 32`, §8): con `$`, `#`
   o virgolette il parser di Compose la altererebbe.

4. **[server]** Cancella tutto:

   ```bash
   sudo shred -u ~/prova-centro/ssh_key ~/prova-centro/ssh_key.pub ~/prova-centro/restic-password.txt ~/prova-centro/prova.env ~/chiavi-backup.tar
   sudo rm -rf ~/prova-centro
   ```

5. **[PC]** Cancella i file in chiaro: `Remove-Item -Recurse "$env:USERPROFILE\prova-centro"`.

**Esito atteso:** `check` risponde con `"outcome":"ok"`. Quando esiste un primo backup vero, la
prova si ripete con `restore` su uno stack vuoto, come in `docs/deploy/backup-verification.md` §8,
ancora con la copia del Centro.

## 11. Che cosa fare se qualcosa non va

| Problema | Azione |
|---|---|
| La Console non permette di creare il sotto-account o il piano delle istantanee | Fermati. Segnala il messaggio o la schermata, senza dati dell'account |
| L'impronta di `known_hosts` non coincide con quella di Hetzner | Fermati. Non installare la chiave. Segnala le due impronte |
| `ssh-keyscan` non risponde | Controlla `<host-sub>` e che External reachability sia attivo sul sotto-account. Segnala l'uscita |
| `install-ssh-key` rifiuta la password | Controlla la password del **sotto-account** nel gestore e che SSH support sia attivo sul sotto-account. Segnala il messaggio |
| `ssh` chiede ancora la password al passo 4 della §6 | La chiave non è installata. Ripeti il passo 2. Segnala il messaggio |
| §7: compaiono cartelle fuori dal sotto-account, o le istantanee | Fermati. Non scrivere backup. Segnala i nomi delle cartelle, non il loro contenuto |
| `init` dice `manca BACKUP_…` | Una riga della §8 è vuota o doppia. Ripeti il passo 4 della §8 |
| `init` risponde con codice 78 | Manca una variabile, o un file non è leggibile dall'utente 10003. Controlla i permessi della §6 |
| `init` risponde con codice 12 | La password non è quella del repository. Fermati. Segnala |
| `init` risponde con altri codici | Segnala la riga JSON intera (non contiene segreti) |
| La parola d'ordine di una copia non apre l'archivio | Fermati. Rifai la copia dal §9, se i file in chiaro esistono ancora; altrimenti riparti dalla §8 con una password nuova **prima di scrivere backup** |
| Hai perso una delle due copie | Crea subito una copia nuova dalla copia rimasta e consegnala; segnala la perdita |

## 12. Rotazione

Ripeti la procedura ogni volta che una persona con accesso alle copie lascia l'incarico, una copia
si perde o si sospetta compromessa, o si cambia server.

**Rotazione della chiave SSH.**

1. **[server]** Crea una chiave nuova con un altro nome (`ssh_key_nuova`) e installala sul
   sotto-account come nella §6.
2. Sostituisci i file in `/etc/amoris/backup-chiavi`, con gli stessi permessi (proprietario 10003,
   chiave `0400`).
3. Esegui `check` con il comando del passo 5 della §8, mettendo `check` al posto di `init`. Se
   risponde `ok`, continua.
4. Togli la chiave vecchia da `.ssh/authorized_keys` del sotto-account. Controlla che `check`
   risponda ancora `ok`.
5. Rifai le copie (§9), il verbale e la prova (§10). Distruggi le copie vecchie: quelle consegnate
   al Centro si restituiscono e si cancellano.

**Server compromesso.** Dalla Console, con l'utente principale: cambia la password del
sotto-account o disattivalo; le istantanee restano. Poi rifai chiave e copie.

**Rotazione della password del repository.** Non è coperta da questo handoff: cambiare la password
di un repository restic ha una procedura propria (aggiungere la nuova, provarla, togliere la
vecchia). Prima di farlo con dati reali, l'agente prepara un handoff dedicato da provare su un
repository di prova.

## 13. Come segnalare il completamento

Scrivi all'agente un messaggio come questo, **e salvalo**. **Non** aggiungere password, parole
d'ordine, chiavi, nomi utente o nomi dei server della Storage Box.

```text
HO-059 fatto.
Data: <data>
§4 sotto-account creato (SSH sì, esterno sì, sola lettura no): sì
§4 istantanee: ogni giorno alle <ora> (<UTC o locale>), massimo 10
§5 impronta dell'host uguale a quella di Hetzner: sì
§6 chiave installata e provata senza password: sì
§7 ls /: solo la cartella del sotto-account <sì/no>; ls ..: <idem>; /.zfs/snapshot: errore, uscita <n>
§8 controllo delle chiavi: sei righe «1 1» <sì/no>; permessi: <uscita>
§8 init: <created o present>
Copia del manutentore: creata, controllata, custodita fuori dal server
Copia del Centro: consegnata il <data>, verbale firmato; parola d'ordine a parte (oppure: da consegnare)
Prova con la copia del Centro (check): <ok o errore>, il <data> (oppure: da fare)
File in chiaro cancellati da server e PC: sì
Differenze fra i nomi di questo documento e la Console: <elenco o «nessuna»>
```

## 14. Esito

Da compilare dopo la segnalazione.
