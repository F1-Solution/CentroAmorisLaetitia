# HO-075 — Timer del backup, rotazione e istantanee (Fase 1F, W5, T8)

**Stato:** ✅ **chiuso** — §3–§7 eseguiti (2026-12-10 e 2026-12-11), token revocato dal proprietario il 2026-12-11 (§8). Prima: ⏳ da eseguire dopo HO-076, HO-059 e HO-061 §6. **Esegue l'agente** (DR-456) con
l'account `agente`; tu approvi in chat i due passi che scrivono (§5 e §6) e crei e revochi il token
Hetzner (§3 e §8).

**Scopo:** chiudere le ultime due voci della T8:

- backup automatico della produzione ogni giorno e `check` ogni settimana, con l'esito nel journal
  (DR-367, DR-371);
- istantanee della Storage Box attive (10 giornaliere alle 05:00, DR-452) e **non raggiungibili**
  dal server (DR-438).

**Rotazione:** resta quella del codice, `forget --prune` con 7 giornalieri e 4 settimanali
(DR-455, che corregge DR-452). Nessun nuovo candidato, nessun rilascio. Massimo effettivo: 21 giorni
in restic, circa 31 con le istantanee, entro i 35 del parere MI-06.

**Dove si lavora:** **[agente]** dal PC, con `ssh amoris-agente` e l'API Hetzner; **[tu]** nella
console Hetzner e in chat.

**Tempo:** 20 minuti oggi, 5 minuti domani (§7).

> **AVVERTENZA:** Il token del §3 può anche cancellare le istantanee. Crealo solo per questo
> handoff e revocalo al §8, anche se qualcosa va male.

## 1. Prerequisiti

- [ ] HO-076 eseguito: `ssh amoris-agente versione` risponde con la versione 7.
- [ ] HO-059 eseguito: sotto-account del server, chiave, `known_hosts`, `init` riuscito, piano
      delle istantanee attivo.
- [ ] HO-061 §6 eseguito: firewall della rete `backup-out` della produzione attivo, con la sua unità
      `amoris-backup-out-production.service`.
- [ ] Nessun rilascio della produzione in corso.

## 2. Riepilogo per le conferme

| | Primo backup (§5) | Timer (§6) |
|---|---|---|
| Comando | `ssh amoris-agente backup`, poi `check` | `ssh amoris-agente timer installa` |
| File coinvolti | repository restic sulla Storage Box; volume `backup-state` | `/etc/systemd/system/amoris-backup{,-check}.{service,timer}` |
| Impatto | prima istantanea del repository: produzione non pubblicata, senza dati del Centro | backup ogni giorno alle 02:00, `check` il lunedì alle 03:00 |
| Backup | non serve: la produzione non ha dati del Centro | non serve |
| Ritorno indietro | nessuno necessario; l'istantanea esce da sola con la rotazione | §9 |
| Verifica | riga JSON con `"outcome":"ok"` | §6 e §7 |

Per confermare scrivi in chat: «Confermo il primo backup» e «Confermo l'installazione dei timer».

## 3. [tu] Crea il token Hetzner temporaneo

1. Nella console Hetzner apri il progetto della Storage Box, poi **Security → API tokens → Generate
   API token**. Descrizione: `amoris-HO-075`; permessi: **Read** (questo handoff legge soltanto).
2. In una **nuova** finestra PowerShell, prima di avviare la sessione dell'agente:

   ```powershell
   $env:AMORIS_HETZNER_API_TOKEN = Read-Host -Prompt 'Token' -MaskInput
   claude
   ```

   Il token resta solo in quella finestra e sparisce quando la chiudi. Non va nel gestore di
   password: si revoca al §8.

## 4. [agente] Verifica delle istantanee

1. Piano delle istantanee e istantanee presenti. L'agente stampa solo nome, piano e conteggi, mai
   il token. Il primo comando verifica anche indirizzo e formato dell'API, letti dal client
   ufficiale `hcloud-python`:

   ```powershell
   $h = @{ Authorization = "Bearer $env:AMORIS_HETZNER_API_TOKEN" }
   $box = (Invoke-RestMethod -Headers $h https://api.hetzner.com/v1/storage_boxes).storage_boxes | Select-Object -First 1
   $box.snapshot_plan | Format-List max_snapshots, hour, minute, day_of_week, day_of_month
   $s = (Invoke-RestMethod -Headers $h "https://api.hetzner.com/v1/storage_boxes/$($box.id)/snapshots").snapshots
   "istantanee: $($s.Count); automatiche: $(@($s | Where-Object is_automatic).Count); ultima: $(($s | Sort-Object created | Select-Object -Last 1).created)"
   ```

   **Esito atteso:** `max_snapshots 10`, `hour 5`, `minute 0`, giorni vuoti; al massimo 10
   istantanee automatiche. Il giorno dopo HO-059 c'è almeno un'istantanea.

2. Confinamento del sotto-account, dal server:

   ```powershell
   ssh amoris-agente istantanee confine
   ```

   **Esito atteso:** `{"comando":"istantanee confine","esito":"ok","visibili":false}`. Lo script
   prima controlla di leggere la propria cartella, poi prova `ls /.zfs/snapshot` e `ls /.zfs`: entrambi
   devono fallire. Se le istantanee fossero visibili, lo script si ferma **senza** tentare
   cancellazioni.

## 5. [agente] Primo backup, dopo «Confermo il primo backup»

```powershell
ssh amoris-agente backup
ssh amoris-agente check
```

**Esito atteso:** due righe JSON con `"outcome":"ok"`; la prima ha un `snapshot_id` di 64 caratteri.
Con un errore, il codice e `failed_step` dicono dove si è fermato (tabella in
`infra/deploy/README.md` §8, «Esito e codici d'uscita»).

## 6. [agente] Timer, dopo «Confermo l'installazione dei timer»

```powershell
ssh amoris-agente timer installa
ssh amoris-agente timer stato
```

Senza l'unità del firewall di HO-061 §6 il comando si ferma con `"passo":"firewall-mancante"`: il
backup la richiede.

**Esito atteso:**

- `{"comando":"timer installa","esito":"ok","versione":7}`;
- `timer stato` elenca `amoris-backup.timer` con la prossima esecuzione alle 02:00 e
  `amoris-backup-check.timer` con il prossimo lunedì alle 03:00.

Gli orari sono scelti così:

- il backup finisce prima del riavvio automatico delle 04:30 (DR-437);
- l'istantanea delle 05:00 fotografa il repository già potato;
- il `check` gira a backup finito; se i due si sovrappongono, il secondo si ferma con il codice 75;
- prima di ogni backup systemd riapplica il firewall di `backup-out` (`Requires=`): se fallisce, il
  backup non parte.

Con `Persistent=true` un'esecuzione persa a server spento parte al riavvio.

## 7. [agente] Verifica del giorno dopo

Dopo le 07:00 (ora italiana) del giorno successivo, con un nuovo token di sola lettura (§3). L'ora del
piano delle istantanee è in UTC: le 05:00 del piano sono le 06:00 italiane d'inverno, e l'istantanea
compare entro un'ora.

```powershell
ssh amoris-agente journal
ssh amoris-agente esito backup
```

E poi il primo comando del §4.

**Esito atteso:**

- il journal contiene la riga JSON del backup delle 02:00 con `"outcome":"ok"`;
- `esito backup` ha la data di quella notte;
- nella Storage Box c'è un'istantanea automatica creata dopo le 05:00.

## 8. [tu] Revoca il token

Nella console Hetzner: **Security → API tokens**, elimina `amoris-HO-075`. Chiudi la finestra
PowerShell del §3. Ripeti dopo il §7 se hai creato un secondo token.

## 9. Che cosa fare se qualcosa non va

| Sintomo | Causa probabile | Cosa fare |
|---|---|---|
| `401` o `403` dall'API | token errato, scaduto o di un altro progetto | crea un nuovo token nel progetto della Storage Box |
| `404` sull'indirizzo dell'API | percorso diverso da quello del client ufficiale | l'agente si ferma e controlla la documentazione Hetzner; nessun passo successivo dipende dall'API |
| `snapshot_plan` vuoto o diverso | piano non attivato in HO-059 | ripeti HO-059 §4 |
| `istantanee confine` con `"visibile"` | sotto-account con accesso alla radice | **fermati**: rivedi HO-059 §4 (cartella di base del sotto-account) |
| `istantanee confine` con `"passo":"accesso"` | chiave o `known_hosts` del server non validi | ripeti HO-059 §5 e §6 |
| backup con codice 78 | variabile, chiave o `known_hosts` mancanti | HO-059 §8 |
| backup con codice 10 o 12 | repository assente o password sbagliata | HO-059 §8, `init` |
| backup che non raggiunge la Storage Box | firewall di `backup-out` assente | HO-061 §6 |
| `timer stato` senza prossima esecuzione | timer non attivo | `ssh amoris-agente timer installa` di nuovo: il comando si può ripetere senza danni |

**Ritorno indietro dei timer:** come `gestore`,
`sudo systemctl disable --now amoris-backup.timer amoris-backup-check.timer`.

## 10. Come segnalare il completamento

L'agente compila il verbale con le uscite dei §4–§7. Tu scrivi soltanto:

```text
HO-075: token creato in sola lettura, revocato il <data>.
```

## 11. Esito

Eseguito dall'agente il 2026-12-10 con lo script versione 7, dopo «Confermo il primo backup» e
«Confermo l'installazione dei timer».

| Passo | Esito |
|---|---|
| §3 token | sola lettura, caricato nella sessione dell'agente; revoca al §8 |
| §4.1 piano | `max_snapshots 10`, `hour 5`, `minute 0`, giorni vuoti; 1 istantanea, automatica |
| §4.2 confine | `"esito":"ok","nascosta":true,"scrittura":"rifiutata","per_percorso":true` |
| §5 backup | `"outcome":"ok"`, 5 s, dump di 1895 byte (database senza schema fino alla T9), 0 oggetti, `snapshot_id` di 64 caratteri |
| §5 check | `"outcome":"ok"`, 9 s |
| §6 timer | `{"comando":"timer installa","esito":"ok","versione":7}`; backup venerdì 11 alle 02:00, `check` lunedì 14 alle 03:00 (ora del server, CET); tutte le unità `success 0` |
| §7 journal | riga del backup dell'11 dicembre alle 02:00 (ora del server) con `"outcome":"ok"`, 5 s; pulizie di produzione e staging `ok`, saltate per schema assente |
| §7 esito backup | `"outcome":"ok"`, avvio 2026-12-11T01:00:19Z, dump di 1895 byte, `snapshot_id` di 64 caratteri, `exit_code 0` |
| §7 istantanee | piano invariato (10, ore 5:00 UTC, giorni vuoti); 2 istantanee automatiche, l'ultima creata il 2026-12-11 alle 05:48Z. Primo controllo alle 05:37 ora italiana, troppo presto: orario del §7 corretto |
| §8 revoca | «HO-075: token revocato oggi», 2026-12-11 |
