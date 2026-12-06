# HO-073 — Dati reali fuori dallo sviluppo, parte 1: isolamento (DR-450)

**Stato:** ⏳ **da eseguire** dal 2026-12-06. Le cancellazioni (§7) richiedono una conferma puntuale
in chat, volume per volume.

**Perché:** il parere MI-06 (domande 4 e 12) chiede di togliere **subito** i dati reali dallo
sviluppo e di impedire all'agente l'accesso a database, dump, volumi e output con dati reali.
DR-450 ha scelto l'opzione B: tutto ciò che contiene dati personali esce dalla cartella di lavoro e
dai volumi locali; poi resta solo un **estratto del contenuto pubblico**, prodotto da te con uno
script che stampa solo conteggi (parte 2, HO-074, da preparare).

**Cosa contiene oggi dati reali sul PC** (fatti già verificati dall'agente, senza aprire i dati):

| Dove | Che cosa | Dimensione |
|---|---|---|
| `source-private/` | dump del database (425 compilazioni, 3.710 valori di campi, 187 log di email, 1 account), installazione WordPress completa con `wp-config.php`, backup annidati `backwpup-*`, documenti riservati di Customer Area, documentazione `planning/` con `credenziali.txt` e `modelli/` | 1,2 GB |
| `.reference/` | copia di lavoro di WordPress per l'istanza di riferimento (con `uploads` e configurazione) | 0,9 GB |
| volumi Docker di `amoris-dev` | database e oggetti locali, importati con DR-026 (tutto, comprese le compilazioni) | da elencare (§5) |
| volumi Docker di `wpref` | database e file dell'istanza WordPress di riferimento | da elencare (§5) |
| copie fatte prima delle migrazioni | per esempio `amoris-prima-HO-030-2026-10-20.dump`, `amoris-prima-HO-033-2026-10-26.dump`, fuori dal repository | da cercare (§6) |

Nel repository non ci sono dump: i soli file `.sql` sono le migrazioni dello schema e i ruoli.

**Dopo questo handoff, fino alla parte 2:** non funzionano l'importer sui dati veri, le prove in
`tests/real/**` e l'istanza di riferimento. La CI non ne dipende. La parità visiva è già approvata
(condizione 1 del gate).

**Dove si lavora:** **[PC]** in PowerShell, nella cartella del repository salvo dove indicato.

**Tempo:** 45 minuti.

> **AVVERTENZA:** Non inviare all'agente nomi di file dei dati, contenuti, righe di database o
> schermate. Riporta solo nomi di volumi, conteggi e codici d'uscita.

> **ATTENZIONE:** L'archivio cifrato del §4 diventa l'**unica** copia di lavoro della sorgente del
> 2026-09-13 sul PC. Serve per l'import vero della W7 e per l'estratto della parte 2. Controllalo
> (§4.4) prima di cancellare qualunque cosa.

## 1. Prerequisiti

- [ ] 7-Zip installato (`C:\Program Files\7-Zip\7z.exe`).
- [ ] Una destinazione **fuori** dalla cartella del repository e **cifrata**: un disco con BitLocker
      o un disco esterno cifrato. Nel resto del documento è `<destinazione>`.
- [ ] Il gestore di password.
- [ ] Docker Desktop avviato.
- [ ] Almeno 2,5 GB liberi su `<destinazione>`.

## 2. Ferma gli ambienti locali

Nella cartella del repository:

```powershell
docker compose -f infra/compose/docker-compose.yml down
docker compose -f tools/wp-reference/docker-compose.yml down
docker ps --format '{{.Names}}'
```

**Esito atteso:** l'ultimo comando non elenca contenitori `amoris-dev-*` né `wpref-*`. `down`
senza `-v` **non** cancella i volumi: si cancellano solo nel §7, su conferma.

## 3. Chiudi gli editor sui file della sorgente

Chiudi le finestre di editor o esplora risorse aperte su `source-private\` o `.reference\`, e
chiudi la sessione dell'agente se sta lavorando: Windows non sposta file aperti.

## 4. Crea l'archivio cifrato

1. Esegui. 7-Zip chiede una parola d'ordine due volte: usa una frase lunga e nuova:

   ```powershell
   $sz = 'C:\Program Files\7-Zip\7z.exe'
   $dest = '<destinazione>\amoris-sorgente-2026-09-13.7z'
   & $sz a -t7z -mhe=on -mx=1 -p $dest .\source-private .\.reference
   ```

2. Nel gestore di password, crea la voce «Amoris — archivio della sorgente 2026-09-13» con la
   parola d'ordine e il percorso dell'archivio.
3. Annota l'impronta:

   ```powershell
   (Get-FileHash -Algorithm SHA256 $dest).Hash
   ```

4. Controlla l'archivio. 7-Zip chiede la parola d'ordine:

   ```powershell
   & $sz t -p $dest | Select-Object -Last 3
   ```

**Esito atteso:** il passo 4 termina con `Everything is Ok`. Se no, **fermati**: non cancellare
nulla e segnala il messaggio.

## 5. Elenca i volumi Docker

```powershell
docker volume ls --format '{{.Name}}' | Sort-Object
```

Riporta all'agente **l'elenco dei nomi**: i nomi non contengono dati. L'agente ti dice quali
contengono dati reali e ti propone la cancellazione di ciascuno, con la conferma del §7.

## 6. Cerca le altre copie

```powershell
Get-ChildItem -Path $env:USERPROFILE -Recurse -File -ErrorAction SilentlyContinue -Include *.dump,*.sql,*.sql.gz,*.wpress,backwpup-* |
  Where-Object { $_.FullName -notmatch '\\node_modules\\|\\CentroAmorisLaetitia\\(packages|apps|docs|infra)\\' } |
  Measure-Object | Select-Object -ExpandProperty Count
```

Il comando stampa solo un **numero**. Se è maggiore di 0, ripetilo senza `| Measure-Object …` e
guarda **tu** i nomi: per ogni file che è una copia del database del Centro (WordPress o nuovo
sito), annota solo «copia N, data, dove». Riporta all'agente il numero e le date, non i nomi.

Controlla anche, a mano: la cartella Download, il cestino, OneDrive o altre sincronizzazioni, dischi
esterni con copie del sito.

## 7. Cancellazioni (una conferma per ciascuna)

Solo dopo l'esito positivo del §4 e la risposta dell'agente al §5. Per ogni voce l'agente ti
chiede una conferma con la frase «Confermo la cancellazione di <nome>».

1. **Cartelle nel repository**, dopo la conferma «Confermo la cancellazione di source-private e
   .reference»:

   ```powershell
   Remove-Item -Recurse -Force .\source-private, .\.reference
   Test-Path .\source-private, .\.reference
   ```

   **Esito atteso:** `False` e `False`.

2. **Volumi Docker**, uno per uno, con il nome confermato:

   ```powershell
   docker volume rm <nome-del-volume>
   ```

3. **Copie del §6**, una per una, dopo la conferma: cancellale e svuota il cestino.

4. **Spazio libero** del disco del repository, perché i file cancellati non restino leggibili:

   ```powershell
   cipher /w:C:\work
   ```

   Ci vuole qualche minuto; non serve se il disco è un SSD con BitLocker attivo (dillo all'agente).

## 8. Che cosa fare se qualcosa non va

| Sintomo | Cosa fare |
|---|---|
| 7-Zip dice «file in uso» | chiudi editor, esplora risorse e la sessione dell'agente (§3); ripeti il §4 |
| Il controllo del §4 non dà `Everything is Ok` | cancella l'archivio difettoso e ripeti il §4; non cancellare nulla dal repository |
| `docker volume rm` dice «volume is in use» | un contenitore lo usa ancora: `docker ps -a --filter volume=<nome> --format '{{.Names}}'` e riporta il nome del contenitore |
| Poco spazio su `<destinazione>` | segnalalo: si può fare l'archivio in due parti, `source-private` e `.reference` |

## 9. Come segnalare il completamento

Scrivi all'agente, **e salva** il messaggio. Fallo in due momenti: prima con §2–§6, poi dopo le
cancellazioni.

```text
HO-073 parte 1.
Data: <data>
§2 contenitori fermi: sì
§4 archivio: creato su disco cifrato, test «Everything is Ok»: sì; impronta annotata nel gestore: sì
§5 volumi: <elenco dei nomi>
§6 altre copie: <numero>; date: <date>
```

```text
HO-073 cancellazioni.
§7.1 source-private e .reference: False False
§7.2 volumi cancellati: <nomi>
§7.3 copie cancellate: <numero>
§7.4 cipher: <fatto | non serve, SSD con BitLocker>
```

## 10. Esito

Da compilare dopo la segnalazione.
