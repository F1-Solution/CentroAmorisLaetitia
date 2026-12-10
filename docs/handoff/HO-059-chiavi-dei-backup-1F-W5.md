# HO-059 — Sotto-account, istantanee e chiavi dei backup (Fase 1F, W5, T8)

**Stato:** ⏳ **da eseguire** dopo HO-076. Riscritto il 2026-12-06 per DR-456 e DR-457: dal §4 al §8
**esegue l'agente**, con l'API Hetzner e l'account `agente`. A te restano il token Hetzner, le due
conferme, il gestore di password, le due copie cifrate e la consegna al Centro (§9 e §10).

**Scopo:**

1. creare il sotto-account del server e il calendario delle istantanee (DR-438);
2. creare sul server la chiave SSH del sotto-account e la password del repository restic;
3. creare il repository (`init`);
4. custodire **due copie cifrate** delle chiavi fuori dal server e fuori dai backup, una al
   manutentore e una al Centro (DR-380), e provare il ripristino con la copia del Centro.

Senza la password e la chiave, i backup non si leggono.

**Dove si lavora:** **[agente]** dal PC, con l'API Hetzner e `ssh amoris-agente`; **[tu]** nella
console Hetzner, sul server come `gestore` (§9) e sul PC in PowerShell.

**Tempo:** 15 minuti con l'agente, poi 45 minuti per copie e consegna (§9 e §10).

---

## 1. Decisioni già prese

| Id | Decisione | Esito |
|---|---|---|
| D192 | Backup fuori dal server, cifrati prima dell'invio | **DR-298** |
| D224 | Destinazione e strumento | **DR-335**: Hetzner Storage Box, restic via SFTP |
| D262 | Ambienti sottoposti a backup | **DR-372**: solo la produzione; lo staging riceve i ripristini (T9) |
| D268 | Custodia della password e della chiave SSH | **DR-380**: due copie cifrate, una al manutentore e una al Centro; prova con la copia del Centro prima dei dati reali |
| D301 | Accessi e istantanee della Storage Box | **DR-438**: sotto-account limitato alla cartella del repository; utente principale solo nel gestore di password; istantanee giornaliere, 10 tenute |
| D338, D341 | Rotazione | **DR-452** e **DR-455**: restic 7 giornalieri e 4 settimanali; massimo effettivo entro 35 giorni |
| D342 | Chi esegue i comandi sul server | **DR-456**: account `agente`, solo lo script `amoris-agente` |
| D343 | Console Hetzner | **DR-457**: API con un token temporaneo |

**Perché il sotto-account:** il server conosce solo il sotto-account. Se il server viene
compromesso, l'attaccante vede e può cancellare il repository, ma non le istantanee. Quelle si
gestiscono solo dalla console o dall'API, con credenziali che non stanno sul server.

## 2. Prerequisiti

- [ ] HO-076 eseguito con lo script **versione 2**: `ssh amoris-agente versione` risponde
      `{"comando":"versione","versione":2}`.
- [ ] Produzione rilasciata (HO-072). `/opt/amoris/segreti/production.env` contiene le righe
      `BACKUP_OUT_SUBNET` e `BACKUP_OUT_BRIDGE` compilate (HO-061 §4).
- [ ] Sul PC: 7-Zip, OpenSSH e PowerShell 7.4 o successivo (`$PSVersionTable.PSVersion`): serve per
      `RandomNumberGenerator.GetString`.
- [ ] Una persona del Centro che custodisce la copia istituzionale, e un supporto per consegnargliela
      (per esempio una chiavetta USB).
- [ ] Un canale **diverso** per consegnare la parola d'ordine della copia del Centro (busta chiusa o
      gestore di password del Centro): mai insieme al supporto.

## 3. Regole di sicurezza

> **AVVERTENZA:** La password del repository nasce sul server e **non** passa mai dall'agente: lo
> script la scrive nel file dei segreti senza stamparla (DR-456). La leggi solo tu, al §9.

> **AVVERTENZA:** La password del sotto-account la genera l'agente e serve **una volta**, per
> installare la chiave (§6). Subito dopo l'agente la sostituisce con una nuova che nessuno conosce.
> Per una rotazione futura se ne crea un'altra.

> **AVVERTENZA:** Il token del §4 può cancellare sotto-account e istantanee. Crealo solo per questo
> handoff e revocalo al §8, anche se qualcosa va male.

> **AVVERTENZA:** Non scrivere password o chiavi in Git, nei log, nei messaggi di commit, nelle
> email o in chat. Non salvarle dentro la cartella del repository.

> **ATTENZIONE:** Se perdi la password del repository, i backup non si leggono più e non c'è modo
> di recuperarli. Per questo servono due copie in mani diverse.

## 4. Sotto-account e istantanee [agente, API]

### 4.1 [tu] Token temporaneo

1. Nella console Hetzner apri il progetto della Storage Box `amoris-backup`, poi **Security → API
   tokens → Generate API token**. Descrizione: `amoris-HO-059`; permessi: **Read & Write**.
2. In una **nuova** finestra PowerShell, prima di avviare la sessione dell'agente:

   ```powershell
   $env:AMORIS_HETZNER_API_TOKEN = Read-Host -Prompt 'Token' -MaskInput
   claude
   ```

### 4.2 Conferma

| | |
|---|---|
| Azioni | creazione del sotto-account `amoris-produzione` e attivazione del piano delle istantanee |
| Impatto | nuovo accesso alla Storage Box, limitato alla sua cartella; istantanee ogni giorno alle 05:00, 10 tenute |
| Ritorno indietro | cancellazione del sotto-account e disattivazione del piano, con l'API o dalla console |
| Verifica | §4.4 e §7 |

Per confermare scrivi in chat: «Confermo sotto-account e istantanee».

### 4.3 [agente] Creazione

Indirizzi e campi vengono dal client ufficiale `hcloud-python`. Il primo comando li verifica:
con un `404` l'agente si ferma e controlla la documentazione Hetzner.

```powershell
$api = 'https://api.hetzner.com/v1'
$h = @{ Authorization = "Bearer $env:AMORIS_HETZNER_API_TOKEN"; 'Content-Type' = 'application/json' }
$box = (Invoke-RestMethod -Headers $h "$api/storage_boxes").storage_boxes | Where-Object name -eq 'amoris-backup'
$pw = [System.Security.Cryptography.RandomNumberGenerator]::GetString('ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789', 28) + '#7aA'
$corpo = @{
  home_directory = 'amoris-produzione'; password = $pw; description = 'server Amoris, produzione'
  access_settings = @{ ssh_enabled = $true; reachable_externally = $true; samba_enabled = $false; webdav_enabled = $false; readonly = $false }
} | ConvertTo-Json
$sub = (Invoke-RestMethod -Method Post -Headers $h -Body $corpo "$api/storage_boxes/$($box.id)/subaccounts").subaccount
$piano = @{ max_snapshots = 10; hour = 5; minute = 0; day_of_week = $null; day_of_month = $null } | ConvertTo-Json
Invoke-RestMethod -Method Post -Headers $h -Body $piano "$api/storage_boxes/$($box.id)/actions/enable_snapshot_plan" | Out-Null
```

L'agente non stampa né il token né `$pw`. Del sotto-account usa solo il nome utente
(`$s.username` del §4.4, della forma `u<numero>-sub<numero>`). Il nome non è un segreto, ma non va nel
repository né nel verbale.

### 4.4 [agente] Verifica

```powershell
$info = (Invoke-RestMethod -Headers $h "$api/storage_boxes/$($box.id)").storage_box
$info.snapshot_plan | Format-List max_snapshots, hour, minute
$s = (Invoke-RestMethod -Headers $h "$api/storage_boxes/$($box.id)/subaccounts").subaccounts | Where-Object id -eq $sub.id
$s.home_directory; $s.access_settings | Format-List
```

**Esito atteso:** piano con `max_snapshots 10`, `hour 5`, `minute 0`; sotto-account con cartella
`amoris-produzione`, SSH ed esterno attivi, Samba, WebDAV e sola lettura disattivi. L'ora del piano
è in UTC: le 05:00 UTC sono le 06:00 o le 07:00 in Italia, sempre dopo il backup delle 02:00.

## 5. Chiave dell'host e destinazione [agente]

Per confermare scrivi in chat: «Confermo chiavi e init». La conferma copre i §5, §6 e §8, ma il §6
parte solo dopo la tua conferma dell'impronta (sotto).

```powershell
ssh amoris-agente sottoaccount imposta $($s.username)
ssh amoris-agente host-chiave fissa
```

- `sottoaccount imposta` scrive nel file dei segreti `BACKUP_SFTP_USER`, `BACKUP_SFTP_HOST`
  (`<utente>.your-storagebox.de`), `BACKUP_SFTP_PATH=repo` e i percorsi della chiave e di
  `known_hosts`. Completa le righe vuote, aggiunge quelle mancanti e conserva proprietario e permessi.
- `host-chiave fissa` legge la chiave `ssh-ed25519` dell'host sulla porta 23. La scrive in
  `/etc/amoris/backup-chiavi/known_hosts`, nella forma `[<host>]:23 ssh-ed25519 …`, e stampa
  l'impronta SHA256.

**[tu]** Confronta l'impronta stampata con quella `ED25519` pubblicata da Hetzner nella pagina sulle
chiavi dell'host delle Storage Box: l'agente ti dà il collegamento. Se coincidono, scrivi in chat
«Confermo l'impronta». Se **non** coincidono, fermati e cancella il file con `gestore` (§11). Il
controllo è tuo perché la prima connessione si fida dell'host: con un'impronta falsa il §6
consegnerebbe la password del sotto-account a un server falso.

Un `known_hosts` esistente non si sovrascrive mai. Se appartiene a un altro host, lo script si ferma
con `"passo":"known_hosts-altro-host"`.

## 6. Chiave SSH del sotto-account [agente]

```powershell
ssh amoris-agente chiavi prepara
$pw | ssh amoris-agente chiave installa
$nuova = [System.Security.Cryptography.RandomNumberGenerator]::GetString('ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789', 28) + '#7aA'
$az = (Invoke-RestMethod -Method Post -Headers $h -Body (@{ password = $nuova } | ConvertTo-Json) "$api/storage_boxes/$($box.id)/subaccounts/$($sub.id)/actions/reset_subaccount_password").action
$pw = $null; $nuova = $null
"azione: $($az.command) $($az.status)"
```

- `chiavi prepara` crea `/etc/amoris/backup-chiavi/ssh_key`, senza frase d'accesso perché il backup
  parte da solo. La assegna all'utente 10003 del contenitore (chiave `0400`, pubblica `0444`) e
  stampa solo l'impronta.
- `chiave installa` riceve la password sull'ingresso standard e la passa a `ssh` solo tramite
  `SSH_ASKPASS`, mai in argomenti o file. Installa la chiave con `install-ssh-key`, verificando
  l'host con il `known_hosts` del §5. Poi controlla che la chiave entri **senza** password.
- L'ultima chiamata sostituisce la password del sotto-account con una nuova, che nessuno conserva.
  L'agente controlla che lo stato dell'azione non sia `error`.

Subito dopo, **[tu]** revoca il token: console Hetzner, **Security → API tokens**, elimina
`amoris-HO-059`. I paragrafi successivi non lo usano. Chiudi la finestra PowerShell del §4.1 quando
l'agente ha finito il §8.

**Esito atteso:** `{"comando":"chiave installa","esito":"ok"}`. Se la chiamata di sostituzione
risponde `404`, il percorso dell'API è diverso: cambi tu la password del sotto-account nella console,
con un valore nuovo del gestore di password.

## 7. Prova che il server resta nella sua cartella [agente]

Criterio W5-6 (DR-459): con la chiave del server non si esce dalla cartella del sotto-account, la
cartella delle istantanee è nascosta e il server non può scriverci. Prerequisito: nella console
Hetzner, Storage Box → *Snapshots*, l'opzione *Display snapshot directory* è disattivata; script
versione 5 (HO-076 §8).

```powershell
ssh amoris-agente istantanee confine
```

Lo script elenca la propria cartella. Poi controlla che `ls /` e `ls ..` mostrino la **stessa**
cartella. Controlla che `.zfs` non compaia in `ls -1a /` (una radice non elencabile va bene) né in `ls -1a .` e che il server rifiuti `mkdir` di una
cartella con un nome casuale in `/.zfs/snapshot`. Infine riporta se `/.zfs/snapshot` si legge per
percorso: Hetzner lo permette anche con la cartella nascosta, ed è solo lettura.

**Esito atteso:**
`{"comando":"istantanee confine","esito":"ok","nascosta":true,"scrittura":"rifiutata","per_percorso":true}`
(`false` se il percorso è rifiutato). Con `"fuori_cartella"`, `"visibile"` o `"scrivibile"` lo
script si ferma senza toccare nulla: vedi §11. Lo script non cancella e non rinomina mai nulla.

## 8. Password del repository e `init` [agente]

```powershell
ssh amoris-agente password-repository crea
ssh amoris-agente init
```

- `password-repository crea` genera 64 cifre esadecimali con `openssl rand -hex 32` e le scrive in
  `RESTIC_PASSWORD`, senza stamparle. Se la password esiste già, non la cambia.
- `init` crea il repository dal rilascio in uso.

**Esito atteso:** `{"comando":"password-repository crea","esito":"ok","password":"creata"}`; poi una
riga JSON con `"outcome":"ok"` e `"repository":"created"` (`"present"` se esisteva già).

Il firewall della rete `backup-out` (HO-061 §6) si applica **dopo** questo paragrafo: legge
`BACKUP_SFTP_HOST`, che prima era vuoto.

## 9. [tu] Le due copie cifrate

Le copie contengono la password del repository, la chiave SSH privata e pubblica e il
`known_hosts`. **Mai** una copia si tiene sul server o in un backup.

### 9.1 Raccogli i file [server, come `gestore`]

```bash
umask 077
sudo sed -n 's/^RESTIC_PASSWORD=//p' /opt/amoris/segreti/production.env > ~/restic-password.txt
wc -c < ~/restic-password.txt
sudo tar -C /etc/amoris/backup-chiavi -cf ~/chiavi-backup.tar ssh_key ssh_key.pub known_hosts
sudo chown "$USER" ~/chiavi-backup.tar
tar -rf ~/chiavi-backup.tar -C ~ restic-password.txt
```

**Esito atteso:** `wc -c` stampa `65` (64 cifre e l'a capo).

Poi mostra la password e copiala nel gestore di password, nella voce «Backup Amoris — password del
repository»:

```bash
cat ~/restic-password.txt
```

### 9.2 Porta il pacchetto sul PC [PC]

```powershell
$cartella = Join-Path $env:USERPROFILE 'amoris-chiavi-backup'
New-Item -ItemType Directory -Path $cartella
Set-Location $cartella
scp -i "$env:USERPROFILE\.ssh\amoris_vps" "gestore@<IPv4>:chiavi-backup.tar" .
```

La cartella è **fuori** da qualunque repository.

### 9.3 Cancella i file in chiaro dal server [server]

```bash
shred -u ~/chiavi-backup.tar ~/restic-password.txt
```

Non cancellare `/etc/amoris/backup-chiavi`: serve al servizio. Su un disco con journaling o su un
SSD `shred` non garantisce che i dati spariscano: la protezione vera è che il file resti poco e in
una cartella leggibile solo da te.

### 9.4 Copia del manutentore [PC]

1. Esegui. 7-Zip chiede la parola d'ordine una sola volta e non la mostra, quindi un errore di
   battitura rende la copia illeggibile. Per questo la frase si chiede due volte in PowerShell, si
   confrontano le due battiture e solo dopo si passa a 7-Zip. Usa una frase lunga e nuova:

   ```powershell
   $sz = 'C:\Program Files\7-Zip\7z.exe'
   function Read-Frase {
     $a = [Net.NetworkCredential]::new('', (Read-Host 'Parola d''ordine' -AsSecureString)).Password
     $b = [Net.NetworkCredential]::new('', (Read-Host 'Ripetila' -AsSecureString)).Password
     if ($a -cne $b) { throw 'Le due battiture non coincidono: riesegui.' }
     if ($a.Length -lt 16) { throw 'Frase più corta di 16 caratteri: riesegui.' }
     $a
   }
   $pw = Read-Frase
   & $sz a -t7z -mhe=on "-p$pw" copia-manutentore.7z chiavi-backup.tar
   & $sz t "-p$pw" copia-manutentore.7z
   Remove-Variable pw
   ```

   La prova deve finire con `Everything is Ok`. La frase passa per un attimo sulla riga di comando
   di 7-Zip, sul tuo PC: è accettabile, perché chi potesse leggerla leggerebbe già
   `chiavi-backup.tar` in chiaro. Se la prova dà `Wrong password?`, cancella la copia con
   `Remove-Item copia-manutentore.7z` e ripeti il passo.

2. Nel gestore di password, crea la voce «Backup Amoris — parola d'ordine della copia del
   manutentore».
3. Metti `copia-manutentore.7z` su un supporto che resta fuori dal server, per esempio un disco
   cifrato del manutentore.

### 9.5 Copia del Centro [PC]

1. Esegui nella stessa finestra di PowerShell del §9.4, perché usa `$sz` e `Read-Frase`. Usa una
   parola d'ordine **diversa** da quella del manutentore. La prova deve finire con
   `Everything is Ok`:

   ```powershell
   $pw = Read-Frase
   & $sz a -t7z -mhe=on "-p$pw" copia-centro.7z chiavi-backup.tar
   & $sz t "-p$pw" copia-centro.7z
   Remove-Variable pw
   Get-FileHash -Algorithm SHA256 copia-centro.7z
   ```

2. Scrivi la parola d'ordine su carta e chiudila in una busta. Non salvarla sul PC.
3. Copia `copia-centro.7z` sul supporto del Centro (chiavetta USB).
4. Annota l'impronta SHA256: va nel verbale.

### 9.6 Cancella i file in chiaro dal PC [PC]

```powershell
Remove-Item chiavi-backup.tar
Set-Location $env:USERPROFILE
cipher /w:"$cartella"
```

**Esito atteso:** sul server non resta alcuna copia in chiaro oltre ai file di
`/etc/amoris/backup-chiavi` e al file d'ambiente. Sul PC restano solo le due copie cifrate, finché non
le sposti.

## 10. [tu] Consegna al Centro e prova del ripristino

### 10.1 Consegna

1. Consegna a mano il supporto con `copia-centro.7z` alla persona che custodisce la copia
   istituzionale del Centro.
2. Consegna la busta con la parola d'ordine **separatamente**, in un altro momento o a un'altra
   persona del Centro.
3. Compila il verbale. Non scrivere password, parole d'ordine o chiavi.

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

### 10.2 Prova con la copia del Centro

La prova si fa **prima** di mettere dati reali sul server, con la copia del Centro. Si può fare in
un secondo momento, ma prima della T9. La fai tu: l'agente non deve vedere il contenuto della copia.

1. **[PC]** Chiedi al custode il supporto e la busta. Decifra e invia:

   ```powershell
   $sz = 'C:\Program Files\7-Zip\7z.exe'
   & $sz x -p copia-centro.7z -o"$env:USERPROFILE\prova-centro"
   scp -i "$env:USERPROFILE\.ssh\amoris_vps" "$env:USERPROFILE\prova-centro\chiavi-backup.tar" "gestore@<IPv4>:"
   ```

2. **[server]** Estrai in una cartella temporanea e dai i permessi:

   ```bash
   mkdir -m 0700 ~/prova-centro && tar -C ~/prova-centro -xf ~/chiavi-backup.tar
   sudo chown 10003:10003 ~/prova-centro/ssh_key ~/prova-centro/known_hosts
   ```

3. **[server]** Esegui `check` con **quei** file e quella password. I valori stanno in un terzo
   file d'ambiente con permessi 600, che prevale sugli altri:

   ```bash
   R=$(sudo readlink -f /opt/amoris/rilasci/production/corrente)
   (umask 077 && printf 'RESTIC_PASSWORD=%s\nBACKUP_SSH_KEY_PATH=%s\nBACKUP_KNOWN_HOSTS_PATH=%s\n' "$(cat ~/prova-centro/restic-password.txt)" "$HOME/prova-centro/ssh_key" "$HOME/prova-centro/known_hosts" > ~/prova-centro/prova.env)
   sudo docker compose -f "$R/infra/deploy/compose.yml" --env-file /opt/amoris/segreti/production.env --env-file "$R/rilascio.env" --env-file "$HOME/prova-centro/prova.env" --profile backup run --rm --no-deps backup check
   ```

4. **[server]** Cancella tutto:

   ```bash
   sudo shred -u ~/prova-centro/ssh_key ~/prova-centro/ssh_key.pub ~/prova-centro/restic-password.txt ~/prova-centro/prova.env ~/chiavi-backup.tar
   sudo rm -rf ~/prova-centro
   ```

5. **[PC]** `Remove-Item -Recurse "$env:USERPROFILE\prova-centro"`.

**Esito atteso:** `check` risponde con `"outcome":"ok"`. Quando esiste un primo backup vero, la
prova si ripete con `restore` su uno stack vuoto, ancora con la copia del Centro (T9).

## 11. Che cosa fare se qualcosa non va

| Problema | Azione |
|---|---|
| `401` o `403` dall'API | token errato, di sola lettura o di un altro progetto: creane uno nuovo **Read & Write** nel progetto della Storage Box |
| `404` o campi diversi dall'API | l'agente si ferma, controlla la documentazione Hetzner e ti propone la correzione; nessun passo sul server è ancora avvenuto |
| L'API rifiuta la password del sotto-account | l'agente genera una password con regole diverse e ripete |
| `sottoaccount imposta` rifiutato con 64 | il nome utente non ha la forma `u<numero>-sub<numero>`: l'agente lo segnala e propone una versione dello script che accetti la forma nuova |
| L'impronta di `known_hosts` non coincide con quella di Hetzner | fermati. Come `gestore`: `sudo rm /etc/amoris/backup-chiavi/known_hosts`. Segnala le due impronte |
| `host-chiave fissa` con `"passo":"keyscan"` | l'host non risponde sulla porta 23: controlla che SSH ed esterno siano attivi sul sotto-account (§4.4) |
| `chiave installa` con `"passo":"install-ssh-key"` | password rifiutata o SSH non attivo sul sotto-account: l'agente reimposta la password con l'API e ripete |
| `chiave installa` con `"passo":"accesso-con-chiave"` | la chiave non è installata: ripeti `chiave installa` |
| §7: `"fuori_cartella"` o `"visibile"` | fermati. Non scrivere backup. Controlla la cartella di base del sotto-account (§4.4) e che *Display snapshot directory* sia disattivato |
| §7: `"scrivibile"` | fermati. Non scrivere backup e non cancellare nulla. Segnala: la cartella creata va controllata dalla console |
| `init` con codice 78 | manca una variabile, o un file non è leggibile dall'utente 10003: ripeti §5 e §6 |
| `init` con codice 12 | la password non è quella del repository: fermati e segnala |
| La parola d'ordine di una copia non apre l'archivio | rifai la copia dal §9, se i file in chiaro esistono ancora; altrimenti, **prima di scrivere backup**, l'agente prepara una password nuova |
| Hai perso una delle due copie | crea subito una copia nuova dalla copia rimasta e consegnala; segnala la perdita |

## 12. Rotazione

Ripeti la procedura ogni volta che una persona con accesso alle copie lascia l'incarico, una copia
si perde o si sospetta compromessa, o si cambia server.

**Rotazione della chiave SSH.** L'agente prepara una versione dello script con un comando di
rotazione: chiave nuova installata e provata, file sostituiti, `check`, chiave vecchia tolta. Poi rifai
copie, verbale e prova (§9 e §10). Le copie vecchie consegnate al Centro si restituiscono e si
cancellano.

**Server compromesso.** Dalla console, con l'utente principale: cambia la password del
sotto-account o disattivalo; le istantanee restano. Poi rifai chiave e copie.

**Rotazione della password del repository.** Non è coperta da questo handoff: ha una procedura
propria (aggiungere la nuova, provarla, togliere la vecchia). Prima di farlo con dati reali,
l'agente prepara un handoff dedicato da provare su un repository di prova.

## 13. Come segnalare il completamento

L'agente compila il verbale con le uscite dei §4–§8. Tu scrivi soltanto, **senza** password, parole
d'ordine, chiavi, nomi utente o nomi dei server della Storage Box:

```text
HO-059, parte mia.
Token Read & Write creato e revocato dopo il §6 il <data>.
§5 impronta confrontata con quella di Hetzner: sì
§9.1 password nel gestore: sì; wc -c 65: sì
Copia del manutentore: creata, controllata, custodita fuori dal server
Copia del Centro: consegnata il <data>, verbale firmato; parola d'ordine a parte (oppure: da consegnare)
Prova con la copia del Centro (check): <ok o errore>, il <data> (oppure: da fare)
File in chiaro cancellati da server e PC: sì
```

## 14. Esito

**Eseguito** il 2026-12-09 (§4–§8, agente) e il 2026-12-10 (§9–§10, manutentore). Nessun nome utente,
nome di server o valore segreto è riportato qui.

| Passo | Esito |
|---|---|
| §4 token | Read & Write, creato e revocato dopo il §6 il 2026-12-09 |
| §4.3–§4.4 | sotto-account creato; istantanee 10 alle 05:00 UTC; cartella di base e accessi come attesi |
| §5 | impronta ED25519 della Storage Box confrontata con quella pubblicata da Hetzner: coincide |
| §6 | chiave installata (`rc=0`), password del sotto-account reimpostata con l'API |
| §7 | script versione 5: `{"esito":"ok","nascosta":true,"scrittura":"rifiutata","per_percorso":true}` (DR-459) |
| §8 | password del repository creata sul server, mai stampata; `init` ok, repository creato |
| §9.1 | password nel gestore di password; `wc -c` = 65 |
| §9.4 | copia del manutentore creata, provata e custodita fuori dal server; primo tentativo illeggibile per la frase non confermata da 7-Zip, rifatto con la procedura corretta |
| §9.5 | copia del Centro provata; impronta SHA256 `0B80C22B7DBDE7985D259FDFDAB01401458FD29A73C8ED2513284D904E956E24` |
| §10.1 | copia del Centro consegnata il 2026-12-10, verbale firmato; parola d'ordine consegnata a parte |
| §10.2 | `check` con la copia del Centro: ok, il 2026-12-10 |
| §9.3, §9.6 | file in chiaro cancellati da server e PC |

La prova con `restore` su uno stack vuoto, sempre con la copia del Centro, resta nella T9.
