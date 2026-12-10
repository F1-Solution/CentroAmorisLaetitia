# HO-076 — Account `agente` sul server (DR-456)

**Stato:** ⏳ **da eseguire** dal 2026-12-06, **prima** di HO-075. Si fa una volta sola; il §8 si
ripete solo quando lo script dell'agente cambia versione.

**Scopo:** dare all'agente un accesso al server **limitato per costruzione**. L'account `agente` ha
una chiave sua e un comando forzato: può eseguire solo lo script `amoris-agente`, che accetta un
elenco chiuso di comandi e stampa solo esiti e conteggi. Con `sudo` può lanciare solo quello
script. Non ha una shell, non è nel gruppo `docker`, non legge i file d'ambiente né le chiavi dei
backup. Ogni comando lo esegue l'agente dopo la tua approvazione in chat (DR-456).

**Dove si lavora:** **[PC]** in PowerShell, nella cartella del repository; **[server]** in `bash`,
come `gestore`.

**Tempo:** 20 minuti.

> **AVVERTENZA:** Non dare all'agente la passphrase della chiave, la password di `gestore`, la
> password di restic né la parola d'ordine dell'archivio di HO-073. Non servono: è la condizione di
> DR-456.

## 1. Che cosa può fare l'agente con la versione 2

| Comando (`ssh amoris-agente <comando>`) | Che cosa fa | Scrive sul server |
|---|---|---|
| `versione` | stampa la versione dello script | no |
| `stato production` · `stato staging` | servizi, stato, salute e codice d'uscita dei contenitori | no |
| `backup` | backup della produzione; stampa la riga d'esito JSON; uno solo alla volta (altrimenti codice 75) | sì, sulla Storage Box |
| `check` · `init` | `check` del repository restic; `init` lo crea se manca | `init` sì, sulla Storage Box |
| `esito backup` · `esito check` · `esito init` · `esito restore` | legge l'ultima riga d'esito salvata | no |
| `timer installa` | scrive e attiva i timer del backup (ogni giorno alle 02:00) e del `check` (lunedì alle 03:00) | sì, unità di systemd |
| `timer stato` · `journal` | prossime esecuzioni, ultimo esito, ultime 40 righe del journal delle unità `amoris-*` | no |
| `istantanee confine` | prova che il sotto-account del server resta nella sua cartella e **non** vede le istantanee | no |
| `sottoaccount imposta <utente>` | scrive utente, host e percorsi del backup nel file dei segreti, senza stamparli (HO-059 §5) | sì, file dei segreti |
| `host-chiave fissa` | fissa la chiave dell'host della Storage Box in `known_hosts` e stampa l'impronta (HO-059 §5) | sì |
| `chiavi prepara` | crea la chiave SSH del sotto-account e stampa l'impronta (HO-059 §6) | sì |
| `chiave installa` | installa la chiave sul sotto-account; la password arriva sull'ingresso standard e va solo a `ssh` (HO-059 §6) | sì, sulla Storage Box |
| `password-repository crea` | genera la password di restic nel file dei segreti, **senza mai stamparla** (HO-059 §8) | sì, file dei segreti |
| `firewall installa <ambiente>` · `firewall verifica <ambiente>` | regole di `backup-out` e loro rinnovo (HO-061 §6) | `installa` sì |
| `pulizia installa` · `pulizia esegui <ambiente>` | timer e pulizia di sessioni e tentativi; stampa solo i conteggi (HO-061 §7) | sì |

Qualunque altro comando esce con il codice 64 e «comando non consentito». Ogni comando di `docker` si
ferma dopo 3 ore. I registri oltre 30 giorni si cancellano da soli. Le uscite di `docker`
restano in `/opt/amoris/agente/registri/` (cartella 700, file 600). Lo script è
`infra/deploy/agente/amoris-agente.sh`; l'helper della password è `infra/deploy/agente/amoris-askpass.sh`; le prove (74, comprese quelle delle due revisioni di sicurezza) sono in `infra/deploy/tests/agente-1f.test.ts`.

## 2. Prerequisiti

- [ ] Accesso come `gestore` con la chiave `amoris_vps` (HO-062).
- [ ] La produzione è rilasciata (HO-072).
- [ ] Repository aggiornato al commit che contiene `infra/deploy/agente/` (`git pull`).
- [ ] Il gestore di password.

## 3. Crea la chiave dell'agente

1. **[PC]** Crea la chiave. Quando lo chiede, scrivi una **passphrase** lunga e nuova e salvala nel
   gestore di password come «Amoris — chiave dell'agente»:

   ```powershell
   ssh-keygen -t ed25519 -f "$env:USERPROFILE\.ssh\amoris_agente" -C amoris-agente
   ```

2. **[PC]** In PowerShell **come amministratore**, avvia l'agente SSH di Windows e fallo partire da
   solo:

   ```powershell
   Set-Service ssh-agent -StartupType Automatic
   Start-Service ssh-agent
   ```

3. **[PC]** In PowerShell normale, carica la chiave nell'agente SSH. Chiede la passphrase:

   ```powershell
   ssh-add "$env:USERPROFILE\.ssh\amoris_agente"
   ssh-add -l
   ```

   **Esito atteso:** **una sola** riga, che contiene `amoris-agente (ED25519)`.

   > **AVVERTENZA:** Non caricare **mai** la chiave di `gestore` (`amoris_vps`) nell'agente SSH:
   > l'agente AI potrebbe usarla e avrebbe accesso completo al server. `ssh-add -l` deve mostrare solo
   > la chiave `amoris-agente`.

4. **[PC]** Aggiungi un nome breve per il server in `$env:USERPROFILE\.ssh\config`. Così l'agente
   non deve conoscere l'indirizzo del server, e l'indirizzo non entra nel repository:

   ```powershell
   Add-Content -Path "$env:USERPROFILE\.ssh\config" -Value @'

   Host amoris-agente
       HostName <IPv4>
       User agente
       IdentityFile ~/.ssh/amoris_agente
       IdentitiesOnly yes
   '@
   ```

   Sostituisci `<IPv4>` con l'indirizzo del server, lo stesso che usi per `gestore`.

## 4. Copia i file sul server

**[PC]**, nella cartella del repository:

```powershell
scp -i "$env:USERPROFILE\.ssh\amoris_vps" infra/deploy/agente/amoris-agente.sh infra/deploy/agente/amoris-askpass.sh infra/deploy/agente/sudoers.esempio "$env:USERPROFILE\.ssh\amoris_agente.pub" gestore@<IPv4>:/tmp/
```

## 5. Crea l'account e installa lo script

> **ATTENZIONE:** Un errore nella configurazione di SSH può chiudere fuori anche `gestore`. Tieni
> aperta una seconda sessione di `gestore` fino al passo 7.

1. **[server]** Controlla che i file non abbiano fine riga di Windows. Ogni conteggio deve essere 0:

   ```bash
   grep -c $'\r' /tmp/amoris-agente.sh /tmp/amoris-askpass.sh /tmp/sudoers.esempio /tmp/amoris_agente.pub
   ```

2. **[server]** Crea l'account senza cartella personale e senza password utilizzabile:

   ```bash
   sudo useradd -M -d / -s /bin/sh agente
   sudo usermod -p '*' agente
   id agente
   ```

   Con `-d /` `sshd` non stampa «Could not chdir to home directory»; `/` è di root e l'agente non
   può scriverci. Sul server del 2026-12-09, creato con `-d /nonexistent`, lo ha corretto
   `sudo usermod -d / agente` il 2026-12-10.

   **Esito atteso:** `id` mostra solo il gruppo `agente`, **non** `docker` né `sudo`.

3. **[server]** Installa lo script come proprietà di root:

   ```bash
   sudo install -d -o root -g root -m 0755 /opt/amoris/agente
   sudo install -o root -g root -m 0755 /tmp/amoris-agente.sh /opt/amoris/agente/amoris-agente
   sudo install -o root -g root -m 0755 /tmp/amoris-askpass.sh /opt/amoris/agente/amoris-askpass
   ```

4. **[server]** Installa la regola di `sudo`, dopo averne controllato la sintassi:

   ```bash
   sudo visudo -c -f /tmp/sudoers.esempio && sudo install -o root -g root -m 0440 /tmp/sudoers.esempio /etc/sudoers.d/amoris-agente
   sudo -l -U agente | tail -n 2
   ```

   **Esito atteso:** `parsed OK`; l'ultima riga è
   `(root) NOPASSWD: /opt/amoris/agente/amoris-agente`.

5. **[server]** Scrivi la chiave autorizzata con il comando forzato:

   ```bash
   printf 'restrict,command="/opt/amoris/agente/amoris-agente" %s amoris-agente\n' "$(cut -d' ' -f1,2 /tmp/amoris_agente.pub)" | sudo tee /etc/ssh/authorized_keys/agente >/dev/null
   sudo chmod 0644 /etc/ssh/authorized_keys/agente
   sudo cut -c1-60 /etc/ssh/authorized_keys/agente
   ```

6. **[server]** Ammetti `agente` in SSH e aggiungi il suo blocco in fondo a `sshd_config`, come per
   `deploy`. Il primo comando deve stampare esattamente `AllowUsers gestore deploy`; se stampa
   altro, **fermati** e segnalalo:

   ```bash
   grep -n '^AllowUsers' /etc/ssh/sshd_config.d/00-amoris.conf
   sudo cp -a /etc/ssh/sshd_config /etc/ssh/sshd_config.bak-ho076
   sudo cp -a /etc/ssh/sshd_config.d/00-amoris.conf /etc/ssh/00-amoris.conf.bak-ho076
   sudo sed -i 's/^AllowUsers gestore deploy$/AllowUsers gestore deploy agente/' /etc/ssh/sshd_config.d/00-amoris.conf
   printf '%s
' '' 'Match User agente' '    AuthorizedKeysFile /etc/ssh/authorized_keys/%u' '    ForceCommand /opt/amoris/agente/amoris-agente' '    AllowTcpForwarding no' '    X11Forwarding no' '    PermitTTY no' '    ClientAliveInterval 30' '    ClientAliveCountMax 4' | sudo tee -a /etc/ssh/sshd_config >/dev/null
   sudo sshd -t && echo SINTASSI-OK
   sudo sshd -T | grep -Ei '^allowusers '
   sudo sshd -T -C user=agente,host=prova,addr=192.0.2.1 | grep -Ei '^(forcecommand|authorizedkeysfile|permittty|allowtcpforwarding|clientaliveinterval) '
   ```

   **Esito atteso:** `SINTASSI-OK`; `allowusers` elenca `gestore`, `deploy` e `agente`; per
   `agente`: `forcecommand /opt/amoris/agente/amoris-agente`,
   `authorizedkeysfile /etc/ssh/authorized_keys/%u`, `permittty no`, `allowtcpforwarding no`,
   `clientaliveinterval 30`.

7. **[server]** Ricarica SSH e cancella le copie temporanee:

   ```bash
   sudo systemctl reload ssh
   rm /tmp/amoris-agente.sh /tmp/amoris-askpass.sh /tmp/sudoers.esempio /tmp/amoris_agente.pub
   ```

## 6. Prova l'accesso

**[PC]**, in una **nuova** finestra PowerShell:

```powershell
ssh amoris-agente versione
ssh amoris-agente id; "codice: $LASTEXITCODE"
ssh amoris-agente; "codice: $LASTEXITCODE"
ssh -i "$env:USERPROFILE\.ssh\amoris_vps" gestore@<IPv4> "echo ACCESSO-GESTORE-OK"
```

**Esito atteso:**

- prima riga: `{"comando":"versione","versione":7}` (versione attuale);
- `id` e la sessione senza comando: `amoris-agente: comando non consentito` e `codice: 64`;
- l'ultima riga: `ACCESSO-GESTORE-OK`.

Poi scrivi all'agente: «HO-076 fatto». L'agente esegue `ssh amoris-agente stato production` e
`stato staging` e controlla che tutti i servizi siano `running healthy`. Questi due comandi non
scrivono nulla.

## 7. Che cosa fare se qualcosa non va

| Sintomo | Causa probabile | Cosa fare |
|---|---|---|
| `Permission denied (publickey)` | chiave non caricata o riga di `authorized_keys` errata | `ssh-add -l` sul PC; sul server `sudo cut -c1-60 /etc/ssh/authorized_keys/agente` |
| `sudo: a password is required` | regola di `sudo` mancante | ripeti il §5 passo 4 |
| `SINTASSI-OK` non compare | errore nel blocco `Match` | `sudo cp -a /etc/ssh/sshd_config.bak-ho076 /etc/ssh/sshd_config`, poi ripeti il passo 6 |
| `gestore` non entra più | `AllowUsers` modificato male | dalla sessione di riserva: `sudo cp -a /etc/ssh/00-amoris.conf.bak-ho076 /etc/ssh/sshd_config.d/00-amoris.conf && sudo systemctl reload ssh` |
| `ssh: Could not resolve hostname amoris-agente` | voce mancante in `.ssh\config` | ripeti il §3 passo 4 |

## 8. Nuova versione dello script

Quando lo script cambia (nuovi comandi, per esempio per HO-059 e HO-061), l'agente te lo dice e
indica la versione. Tu approvi i nuovi poteri **installandola**:

```powershell
scp -i "$env:USERPROFILE\.ssh\amoris_vps" infra/deploy/agente/amoris-agente.sh infra/deploy/agente/amoris-askpass.sh gestore@<IPv4>:/tmp/
ssh -i "$env:USERPROFILE\.ssh\amoris_vps" -t gestore@<IPv4> "grep -c $'\r' /tmp/amoris-agente.sh /tmp/amoris-askpass.sh; sudo install -o root -g root -m 0755 /tmp/amoris-agente.sh /opt/amoris/agente/amoris-agente && sudo install -o root -g root -m 0755 /tmp/amoris-askpass.sh /opt/amoris/agente/amoris-askpass && rm /tmp/amoris-agente.sh /tmp/amoris-askpass.sh"
ssh amoris-agente versione
```

## 9. Come togliere l'accesso

Sul server, come `gestore`:

```bash
sudo rm /etc/ssh/authorized_keys/agente /etc/sudoers.d/amoris-agente
sudo userdel agente
```

Sul PC: `ssh-add -d "$env:USERPROFILE\.ssh\amoris_agente"`. I timer già installati restano e
continuano a funzionare: lo script resta in `/opt/amoris/agente/`.

## 10. Come segnalare il completamento

```text
HO-076 fatto.
Data: <data>
§3.3 ssh-add -l mostra una sola chiave: sì
§5.2 id agente senza docker né sudo: sì
§5.4 sudo -l: (root) NOPASSWD: /opt/amoris/agente/amoris-agente
§5.6 SINTASSI-OK e valori attesi: sì
§6 versione 2: sì; id e sessione vuota con codice 64: sì; gestore entra: sì
```

## 11. Esito

Da compilare dopo la segnalazione.
