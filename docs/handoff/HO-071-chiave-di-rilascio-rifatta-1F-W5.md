# HO-071 — Chiave di rilascio rifatta con caricamento esatto (Fase 1F, W5, T7)

**Stato:** ✅ **eseguito** il 2026-12-05 (§5); il rilascio ripetuto è riuscito.

**Perché:** il 2026-12-05 il primo rilascio sullo staging (run 47493392872) si è fermato al passo
«Rilascio sul server» con `deploy@<IPv4>: Permission denied (publickey)`. La chiave dell'host è
stata accettata (quindi `RILASCIO_HOST` e `RILASCIO_KNOWN_HOSTS` sono giusti) e sul server non è
cambiato nulla. In HO-069 la prova di HO-064 §5.4 dal PC era riuscita: il server accettava la
chiave del PC. Quindi il segreto non contiene quella chiave in una forma usabile. Le cause
possibili sono tre:

1. la chiave ha una passphrase: Actions non può digitarla;
2. `Get-Content -Raw … | gh secret set` ha cambiato il file passando per la pipe di PowerShell;
3. il segreto è stato caricato da una coppia diversa da quella scritta sul server.

Questo handoff rifà la coppia di chiavi, la carica byte per byte con `cmd` e controlla
l'impronta sui due lati. La chiave privata resta sul PC **fino al rilascio riuscito**, poi si
cancella.

**Tempo:** 15 minuti. **Chi esegue:** il manutentore, come `gestore` sul server e in PowerShell
sul PC.

> **AVVERTENZA:** Non inviare all'agente la chiave privata. Le impronte (`SHA256:…`) e le chiavi
> pubbliche non sono segrete; l'indirizzo del server non va scritto nel repository.

## 1. Prerequisiti

- [ ] `gh auth status` mostra un account amministratore di `F1-Solution/CentroAmorisLaetitia`.
- [ ] Sessione SSH come `gestore` aperta.

## 2. Procedura

1. **[PC]** Crea la coppia di chiavi. Alle due richieste di passphrase premi **solo Invio**:

   ```powershell
   $d = Join-Path $env:TEMP "ho071"; New-Item -ItemType Directory -Force $d | Out-Null
   ssh-keygen -t ed25519 -C "rilascio-github" -f "$d\rilascio"
   ```

2. **[PC]** Controlla che non abbia passphrase e annota l'impronta:

   ```powershell
   ssh-keygen -y -f "$d\rilascio" | Out-Null; $LASTEXITCODE
   ssh-keygen -lf "$d\rilascio.pub"
   ```

   **Esito atteso:** nessuna richiesta di passphrase e `0`; poi una riga `256 SHA256:… rilascio-github (ED25519)`.
   Se ti chiede una passphrase, premi Ctrl+C, cancella `$d` e ricomincia dal passo 1.

3. **[PC]** Stampa la chiave pubblica e copiala:

   ```powershell
   Get-Content "$d\rilascio.pub"
   ```

4. **[server]** Sostituisci la riga del comando forzato. Nel file deve restare **una sola** riga:

   ```bash
   sudo nano /etc/ssh/authorized_keys/deploy
   ```

   Cancella la riga che inizia con `restrict,command=` (Ctrl+K), poi scrivi
   `restrict,command="/opt/amoris/rilascio/rilascia.sh" ` seguito dalla chiave pubblica intera.
   Salva (Ctrl+O, Invio) ed esci (Ctrl+X). Poi:

   ```bash
   sudo chown root:root /etc/ssh/authorized_keys/deploy
   sudo chmod 0644 /etc/ssh/authorized_keys/deploy
   sudo grep -c '^restrict,command="/opt/amoris/rilascio/rilascia.sh" ssh-ed25519 ' /etc/ssh/authorized_keys/deploy
   sudo ssh-keygen -lf /etc/ssh/authorized_keys/deploy
   ```

   **Esito atteso:** `1`; poi la **stessa** impronta del passo 2.

5. **[PC]** Prova la chiave. Sostituisci `<IPv4>`:

   ```powershell
   ssh -i "$d\rilascio" -o IdentitiesOnly=yes deploy@<IPv4> "ls /"; $LASTEXITCODE
   ```

   **Esito atteso:** `rilascia: comando non consentito …` e `64`, nessun elenco di `/`.

6. **[PC]** Carica il segreto **byte per byte**, con la redirezione di `cmd` invece della pipe di
   PowerShell:

   ```powershell
   cmd /c "gh secret set RILASCIO_SSH_KEY --repo F1-Solution/CentroAmorisLaetitia < `"$d\rilascio`""
   gh secret list --repo F1-Solution/CentroAmorisLaetitia
   ```

   **Esito atteso:** `✓ Set Actions secret RILASCIO_SSH_KEY …`; nell'elenco `RILASCIO_SSH_KEY`
   aggiornato «less than a minute ago».

7. **Non** cancellare `$d` e non chiudere la finestra: l'agente rilancia il rilascio (HO-070 §5).
   Solo dopo il rilascio riuscito:

   ```powershell
   Remove-Item -Recurse -Force $d
   ```

## 3. Che cosa fare se qualcosa non va

| Sintomo | Causa probabile | Cosa fare |
|---|---|---|
| Le impronte del passo 2 e del passo 4 sono diverse | incollata un'altra chiave | ripeti il passo 4 con l'uscita del passo 3 |
| Il passo 5 dà `Permission denied` | riga scritta male o permessi | ricontrolla il passo 4; poi `sudo sshd -T \| grep -i authorizedkeysfile` e segnala l'uscita |
| Il rilascio dà ancora `Permission denied` con il passo 5 riuscito | segreto non aggiornato o caricato da un altro account | `gh auth status`; ripeti il passo 6 |

## 4. Come segnalare il completamento

```text
HO-071 fatto.
Data: <data>
Passo 2: passphrase chiesta: no; codice: 0; impronta: SHA256:<...>
Passo 4: grep: 1; impronta sul server uguale: sì
Passo 5: uscita 64, nessun elenco di /
Passo 6: RILASCIO_SSH_KEY aggiornato: sì
```

## 5. Esito

2026-12-05: nessuna passphrase (codice 0); una riga sul server con la stessa impronta del PC;
prova del comando forzato con uscita 64; segreto aggiornato alle 07:28 UTC (controllato dall'agente).
Rilascio dello staging ripetuto: run 47494404956 verde. La causa del primo rifiuto resta fra le tre
ipotesi. Chiave privata cancellata dal PC (passo 7, segnalato il 2026-12-05).
