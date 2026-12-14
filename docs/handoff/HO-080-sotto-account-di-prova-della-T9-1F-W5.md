# HO-080 — Sotto-account di prova della T9 (Fase 1F, W5, T9)

**Stato:** 🔄 parte 1 chiusa il 14-12-2026 (§4–§7, token revocato); resta la cancellazione al passo 12 (§8).
Si fa in due parti: la creazione (§3–§7, passo 5 della procedura) e la cancellazione alla fine
della T9 (§8, passo 12). Ogni parte ha il suo token temporaneo e la sua conferma.

**Scopo:** un sotto-account della Storage Box usato solo per la prova di ripristino della
produzione (`docs/deploy/prova-di-ripristino-T9-1F-W5.md`, passi 5–7 e 12):

- dal PC l'agente vi carica il backup dell'insieme sintetico;
- dal server `ripristino prova` lo ripristina nella produzione non pubblicata.

Il repository vero e il sotto-account di produzione non vengono toccati.

**Dove si lavora:** **[tu]** nella console Hetzner e in PowerShell; **[agente]** dal PC con
l'API Hetzner (DR-457), `ssh` e `ssh amoris-agente`.

**Tempo:** 20 minuti per la creazione, 10 per la cancellazione.

> **AVVERTENZA:** Il token del §3 è in **lettura e scrittura**: può anche cancellare sotto-account
> e istantanee. Crealo solo per questo handoff e revocalo subito dopo il §6 (§7).

## 1. Fatti già verificati e decisioni

- DR-457: la Storage Box si configura con l'API e un token temporaneo, revocato subito dopo.
- DR-474: le password del sotto-account di prova e del repository di prova le genera e le conosce
  l'agente. Proteggono solo dati sintetici e spariscono alla fine della T9.
- La password del sotto-account serve solo a installare le chiavi. Subito dopo il §6 l'agente la
  sostituisce con una nuova che nessuno conserva, come in HO-059 §6.
- Il sotto-account di produzione, le sue chiavi e il `known_hosts` del server non cambiano.
  `prova imposta` scrive file separati in `/etc/amoris/backup-prova` e controlla che l'impronta
  dell'host sia uguale a quella della produzione.

## 2. Riepilogo per la conferma

| | |
|---|---|
| Azioni | creazione del sotto-account con cartella `amoris-prova-t9`; installazione di due chiavi pubbliche (chiave usa e getta del PC, chiave del backup del server); sostituzione della password |
| File coinvolti | sul PC solo la scratchpad dell'agente (chiave usa e getta, `known_hosts` di prova); nessun file sul server |
| Impatto | un nuovo accesso SSH alla Storage Box, limitato alla sua cartella; spazio occupato dal backup sintetico, circa 150 MB |
| Backup | non serve: non si modifica nulla di esistente |
| Ritorno indietro | §8: cancellazione del sotto-account, che toglie anche la cartella |
| Verifica | §4.2 e §6 |

Per confermare scrivi in chat: «Confermo il sotto-account di prova».

## 3. [tu] Crea il token temporaneo

1. Nella console Hetzner apri il progetto della Storage Box, poi **Security → API tokens → Generate
   API token**. Descrizione: `amoris-HO-080`; permessi: **Read & Write**.
2. In una **nuova** finestra PowerShell, dalla radice del repository:

   ```powershell
   $env:AMORIS_HETZNER_API_TOKEN = Read-Host -Prompt 'Token' -MaskInput
   claude -r AMORIS
   ```

   Il token resta solo in quella finestra. Non va nel gestore di password, perché si revoca al §7.

## 4. [agente] Creazione e verifica

### 4.1 Creazione

```powershell
$api = 'https://api.hetzner.com/v1'
$h = @{ Authorization = "Bearer $env:AMORIS_HETZNER_API_TOKEN"; 'Content-Type' = 'application/json' }
$box = (Invoke-RestMethod -Headers $h "$api/storage_boxes").storage_boxes | Where-Object name -eq 'amoris-backup'
$pw = [System.Security.Cryptography.RandomNumberGenerator]::GetString('ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789', 28) + '#7aA'
$corpo = @{
  home_directory = 'amoris-prova-t9'; password = $pw; description = 'prova di ripristino T9, dati sintetici'
  access_settings = @{ ssh_enabled = $true; reachable_externally = $true; samba_enabled = $false; webdav_enabled = $false; readonly = $false }
} | ConvertTo-Json
$sub = (Invoke-RestMethod -Method Post -Headers $h -Body $corpo "$api/storage_boxes/$($box.id)/subaccounts").subaccount
```

L'agente non stampa mai né il token né `$pw`. Il nome utente del sotto-account (`u<numero>-sub<numero>`)
non va nel repository né nel verbale.

### 4.2 Verifica

```powershell
$s = (Invoke-RestMethod -Headers $h "$api/storage_boxes/$($box.id)/subaccounts").subaccounts | Where-Object id -eq $sub.id
$s.home_directory; $s.access_settings | Format-List
```

**Esito atteso:** cartella `amoris-prova-t9`; SSH ed esterno attivi; Samba, WebDAV e sola lettura
disattivi.

## 5. Impronta dell'host sul PC

1. **[agente]** Legge la chiave `ssh-ed25519` dell'host del sotto-account sulla porta 23. La scrive
   in un `known_hosts` nella propria scratchpad e stampa l'impronta SHA256.
2. **[tu]** Confronta l'impronta con quella `ED25519` pubblicata da Hetzner per le Storage Box. È la
   stessa che hai confermato in HO-059 §5. Se coincidono, scrivi in chat «Confermo l'impronta della
   prova». Se no, fermati: l'agente cancella il file e non manda nessuna password.

## 6. [agente] Chiavi e nuova password

1. Una chiave `ssh-ed25519` usa e getta, senza frase d'accesso, nella scratchpad dell'agente. Serve
   solo per il backup del passo 6 dal PC.
2. La chiave pubblica del backup del server:

   ```powershell
   ssh amoris-agente chiavi pubblica
   ```

3. Le due chiavi pubbliche si installano con il comando `install-ssh-key` della Storage Box:

   ```powershell
   ssh -p 23 <utente>@<utente>.your-storagebox.de install-ssh-key
   ```

   La chiave arriva sull'ingresso standard. La password `$pw` passa solo tramite `SSH_ASKPASS`,
   con `SSH_ASKPASS_REQUIRE=force` e il `known_hosts` del §5: mai in argomenti o file del
   repository.
4. Prova di accesso con la chiave del PC, **senza** password: `sftp` elenca la cartella.
5. Sostituzione della password con una nuova che nessuno conserva:

   ```powershell
   $nuova = [System.Security.Cryptography.RandomNumberGenerator]::GetString('ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789', 28) + '#7aA'
   $az = (Invoke-RestMethod -Method Post -Headers $h -Body (@{ password = $nuova } | ConvertTo-Json) "$api/storage_boxes/$($box.id)/subaccounts/$($sub.id)/actions/reset_subaccount_password").action
   $pw = $null; $nuova = $null
   "azione: $($az.command) $($az.status)"
   ```

**Esito atteso:** due installazioni senza errori, `sftp` senza richiesta di password, azione
diversa da `error`. La chiave del server si prova al passo 7, con `prova imposta` e
`ripristino prova`.

## 7. [tu] Revoca il token

Console Hetzner, **Security → API tokens**, elimina `amoris-HO-080`. Puoi lasciare aperta la
finestra del §3: l'agente prosegue con i passi 6–11, che non usano più il token.

## 8. Cancellazione alla fine della T9 (passo 12)

Dopo i passi 7–11. Per confermare scrivi in chat: «Confermo la cancellazione del sotto-account di
prova».

1. **[agente]** Toglie la configurazione di prova dal server:

   ```powershell
   ssh amoris-agente prova cancella
   ```

2. **[tu]** Nuovo token **Read & Write** `amoris-HO-080-fine`, caricato come al §3.
3. **[agente]** Cancella il sotto-account e controlla che non ci sia più:

   ```powershell
   $sub = (Invoke-RestMethod -Headers $h "$api/storage_boxes/$($box.id)/subaccounts").subaccounts | Where-Object home_directory -eq 'amoris-prova-t9'
   Invoke-RestMethod -Method Delete -Headers $h "$api/storage_boxes/$($box.id)/subaccounts/$($sub.id)" | Out-Null
   @((Invoke-RestMethod -Headers $h "$api/storage_boxes/$($box.id)/subaccounts").subaccounts | Where-Object home_directory -eq 'amoris-prova-t9').Count
   ```

   **Esito atteso:** `0`.

4. **[agente]** Cancella dalla scratchpad la chiave usa e getta, il `known_hosts` di prova e i file
   d'ambiente di prova.
5. **[tu]** Revoca `amoris-HO-080-fine` e chiudi la finestra del §3.

## 9. Che cosa fare se qualcosa non va

| Sintomo | Causa probabile | Cosa fare |
|---|---|---|
| `401` o `403` dall'API | token di sola lettura o di un altro progetto | nuovo token **Read & Write** nel progetto della Storage Box |
| `404` sulla creazione | percorso dell'API cambiato | l'agente si ferma e controlla la documentazione Hetzner |
| Impronta diversa | host diverso o intercettazione | fermarsi (§5.2) |
| `install-ssh-key` rifiuta la password | sotto-account non ancora attivo | l'agente aspetta un minuto e riprova una volta |
| `sftp` chiede la password | chiave non installata | l'agente ripete il §6.3 una volta, poi si ferma e riporta l'errore |
| La cartella non sparisce dopo il §8.3 | cancellazione asincrona | l'agente ricontrolla dopo qualche minuto |

## 10. Come segnalare il completamento

Parte 1:

```text
HO-080 token creato (Read & Write), finestra aperta.
```

Poi, dopo il §7:

```text
HO-080: token amoris-HO-080 revocato il <data>.
```

Parte 2, dopo il §8.5:

```text
HO-080 fine: token amoris-HO-080-fine revocato il <data>.
```

## 11. Esito

2026-12-14, parte 1 (§2–§6):

- §2: sotto-account confermato in chat.
- §4: sotto-account creato con cartella `amoris-prova-t9`; SSH ed esterno attivi; Samba, WebDAV e
  sola lettura disattivi. Il nome DNS del sotto-account è comparso circa 20 s dopo la creazione.
- §5: `ssh-keyscan` di Windows non negozia lo scambio di chiavi del server, l'agente ha usato
  l'OpenSSH di Git Bash. Impronta ED25519 uguale a quella pubblicata da Hetzner,
  confermata in chat.
- §6: chiave usa e getta del PC e chiave del backup del server installate con `install-ssh-key`;
  `sftp` con la sola chiave riuscito, anche dopo il cambio; password sostituita (azione `success`)
  e file della password provvisoria cancellato. Nome utente, server, chiave e `known_hosts` sono in
  `%USERPROFILE%\amoris-t9-prova\t9\`, fuori dal repository.
- §7: token `amoris-HO-080` revocato dall'utente il 14-12-2026.
