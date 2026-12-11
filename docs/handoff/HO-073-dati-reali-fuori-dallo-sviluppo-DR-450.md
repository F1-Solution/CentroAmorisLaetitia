# HO-073 — Dati reali fuori dallo sviluppo, parte 1: isolamento (DR-450)

**Stato:** ✅ **chiuso** il 2026-12-11; §7.4 non necessario (SSD con BitLocker attivo). Le cancellazioni (§7) hanno richiesto una conferma puntuale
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

**Parte 1 (§2–§6), segnalata l'11-12-2026:** contenitori fermi; archivio creato su disco cifrato,
controllo `Everything is Ok`, impronta annotata nel gestore; altre copie del §6: **0**; 51 volumi
elencati.

Classificazione dei volumi fatta dall'agente con i soli metadati (nome, data di creazione, etichette
di Compose, contenitori collegati), senza aprirne il contenuto:

| Gruppo | Volumi | Dati reali | Proposta |
|---|---|---|---|
| Ambiente di sviluppo | `amoris-dev_db-data`, `amoris-dev_objects-data` (creati il 2026-09-14) | **sì**: import completo di DR-026, compilazioni comprese | cancellare (§7.2) |
| Istanza di riferimento `wpref` | nessuno: `wpref_dbdata` e `wpref_html` non esistono più | — | niente |
| Anonimi del progetto | 38 volumi senza nome, senza contenitore, creati fra il 2026-09-14 e il 2026-11-13 dalle prove locali | non verificabile senza aprirli; le prove usano dati sintetici, ma il più vecchio è del giorno dell'import | cancellare tutti per prudenza |
| Altri progetti | `act-toolcache`, `agenticos_*`, `buildx_buildkit_default_state`, `dbenigmistica_postgres_data`, `quixant-docs_*`, `quixant-hub_*`, e un volume anonimo collegato a un contenitore `postgres:18` non di questo progetto | fuori ambito | non toccare |

**Parte 2 (§7), confermata l'11-12-2026** con le quattro frasi del §7 e appendice A, eseguita dall'utente sul PC. Verifica dell'agente subito dopo: `source-private/` e `.reference/` non esistono più; i 38 volumi dell'appendice A e i due `amoris-dev` non esistono più; restano **11** volumi, tutti del gruppo «Altri progetti». §7.3: nessuna copia da cancellare (§6 = 0).

Rapporto «HO-073 cancellazioni» dell'utente: §7.1 `False False`; §7.2 i 38 volumi dell'appendice A più i volumi `amoris-dev` (il rapporto ripete `amoris-dev_objects-data` due volte: l'assenza di `amoris-dev_db-data` è confermata dalla verifica dell'agente); §7.3 nessuna copia; §7.4 non serve, SSD con BitLocker attivo.

## Appendice A — Volumi anonimi da cancellare (§7.2)

Dopo la conferma «Confermo la cancellazione dei 38 volumi anonimi dell'appendice A di HO-073»:

```powershell
$anonimi = @(
  '0450c29846ec85e9c204917f27aa42c89068a107f4f3d1fc1d69b4bc926e3c02',
  '0a6bd3ef546a718d82279a09b925a9b46e52d36096501cb38499c30ad8d04177',
  '1615b0dad798293a56df9345da3e8d1958169ca18304652061194e351aed8401',
  '1b5b1a0c0283b79f5affbf0a0f534345d301dc015b20b6c15a09a51aca306832',
  '1c5c70b685697d087f375d8496e4de0cbe2421316c4b4d7b7b40a930c01b465a',
  '22476a5d65948bee89a19a16a3e1715a16f68915436c79d3fd02c2bb4b2a3a98',
  '26010c4231f76e42ffdeeea45a7c61d00ae30633328f5ec6d6148fe68f5e6153',
  '42a407f0610038252c3fcd2032cdc893b324a781501eec1655281e7c3b0beb8e',
  '49898fd3bc6241206789cb6377c0a395b44050bcb4dd31b2442dcc56aa04a7aa',
  '4a6d33316a076cb7151400e08ee5f72ddc05ed06f83ade93d23b4b01be20032e',
  '589c004c2be23588089d1aaae3c8bbf65c1bb77ca08b931981efab3d7db6f64b',
  '6a3dd98969bbdd22abb1bcf260b6ab35dd2668d6c30955f9061691343c0b0dd2',
  '6fde128210082c60f32021b6c0467f62d4260090e43bbf7e88b41e0a09003220',
  '74cf90e67b0f024f6ea259e99bd1f77ab7e83e2c8147688d816a7d9a22cd7cd8',
  '7a4a76094b9ec8c829578f79b7c55359962c58cae38a791eef47eb3159437c2f',
  '7ac628614df6900918a26fb8d4fa0dbbf26a68a4e48f0eb82c199ce2c1682b67',
  '7e87c8976664ca165a58f20c4c4645361083a03167b481ebdbd97d23d234a272',
  '8d46b2b46e0ba9037373edbca4fc95f7714e1b64bc5759c4a1f51b1d4b0874c0',
  '8dbf64ef0261765637a8876d04cf34bb7d5ddfb6089c31845af6dd91cfb2d94b',
  '94e1dc192c83b3169c89fde59f9a357a7be0e294d00bd6abac062a0cf5b84bdf',
  '9cc1073dc9d6e23fe2b23a92d5174c820d080eaddf90cb934514c6771b681aaf',
  'af124ebb1111e49a623c63a620b3a01716ceaece2608952565a50146a095f9a8',
  'b5fee9176bb3563196352d9a5bf362757c1a13455086c9654270ce85cf09bfc1',
  'b6264747d13551519863a893d44940d0a0017f23cd4344d4d698de0eeec10165',
  'b81f4904895cda35782d23d9e81c6b4ea76748f8107b906530528c99b3330d5a',
  'c047f9f0ae6f429a2bdff34bd2ae0d82ab03a3df6cf41422f445473c0b85f0b2',
  'ce526f72ba6126abefdd9c7fcaea9832e97000b30fd60f15098839ec0b4da05f',
  'cf9311935a7d51fde3f6a77efc55ccda69e2a71f4bad85e3dac4b5b451c4c390',
  'd0577749002056590da01c21c4d760393c89785c08b24f52f225091819767179',
  'd456a8fb3fdaf4d6d5b35648beddbb29979a88150d07291194fd9323a6f1073b',
  'd6a2d401953232afc48ca6d50530770c00a17c928efbcb55b77fb1c6a41335ee',
  'd875ed67491dc55e97c928985e0b94a65fd1715c31bf4a407631667cd46458cf',
  'e11b9c3a5482a558dabaefb8d5b0749d61f3ee86283511c04087e805089e2316',
  'e6da0589a8bc698ec32e2e43e6aa2b2643305730237e4c9cfdb230021ae2c0d5',
  'e83f309e658f72db34f01c4e3da6f40d96cc356160e674141075825f5515f4b7',
  'ee7bf46f5b55a1d4250426396ae8d2ef0d633498890b72e0ad09ce6f226d9642',
  'ee846ad23ecbc095f34ae9c2ee4123db8260679089d7b6c47239b14e3e15e284',
  'fed648dd5523c567d3a752950b2274351115f912a9959033fac61a3363194495'
)
$anonimi | ForEach-Object { docker volume rm $_ }
(docker volume ls -q | Measure-Object).Count
```

**Esito atteso:** 38 righe con l'identificativo e, dopo anche i due di `amoris-dev`, il conteggio **11**.
