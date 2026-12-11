# Moduli, posta e scadenze dei dati — 1F-W6

**Stato:** codice di T2–T6 nel commit `cb3796b` (2026-12-11), T7 a seguire, non ancora rilasciato.
Staging alla T9, dopo la chiusura della W5. Il testo dell'informativa lo aggiorna il Centro nel CMS.

## 1. Che cosa cambia per il Centro

| Funzione | Comportamento | Decisione |
|---|---|---|
| Schermata «Compilazioni» | Impostazioni → Compilazioni: elenco con modulo, data, origine e stato della notifica; dettaglio con il contenuto. Sola lettura | DR-310, DR-464 |
| Chi la vede | solo chi ha il ruolo «amministrazione», con la veste di amministrazione attiva | DR-464, difforme dal parere MI-06 11 con rischio accettato |
| Registro delle consultazioni | ogni elenco e ogni dettaglio aperto scrive una riga con chi, quando e quale compilazione, mai il contenuto | DR-310 |
| Notifica email | «Nuova compilazione ricevuta», testo fisso senza nomi né campi, a una sola casella | DR-301, DR-463 |
| Compilazioni | non si cancellano da sole: il Centro le rivede ogni mese | DR-461, difforme dal parere MI-06 3a con rischio accettato |
| Indirizzo cifrato e browser | azzerati 7 giorni dopo l'invio | DR-461 |
| Registro delle operazioni | righe cancellate dopo 6 mesi | DR-465 |
| Nomi dei media nel registro | non più salvati, resta solo l'identificativo | DR-467 |
| Registri dei rilasci sul server | cancellati dopo 90 giorni | DR-462 |
| Avviso privacy nei moduli | testo fisso per tipo (iscrizione, adesione, contatto) con link a `/informativa-privacy/`, nessuna casella | DR-466, DR-468, DR-469 |
| Tipo di avviso | Impostazioni → Moduli, con il permesso `site.settings.write` | DR-468 |
| Avviso PayPal | nella conferma, sopra «Vai al pagamento» | DR-470 |

## 2. Configurazione

Le chiavi della posta stanno nel file dei segreti dell'ambiente: elenco e significato in
`infra/deploy/README.md` §2. Il valore di partenza è **invio spento**. I valori veri non entrano
mai nel repository: li inserisce il proprietario sul server con HO-077.

## 3. Ordine di rilascio

1. Immagine API con le migrazioni `0014` (permesso `submissions.read`) e `0015` (tipo di avviso;
   i moduli senza identificativo della sorgente, cioè quello di Divi, diventano «contatto») e la
   nuova manutenzione. Ritorno indietro manuale della `0015`, prima di un'immagine precedente:
   `ALTER TABLE forms DROP COLUMN privacy_notice; DROP TYPE form_privacy_notice;`.
2. Solo dopo, script dell'agente versione 8: richiede la riga «Scadenze eseguite» che le immagini
   precedenti non stampano.
3. Posta accesa solo dopo HO-077 e HO-078 e con la conferma dell'invio di prova (T9).

## 4. Limiti noti, accettati alla revisione del 2026-12-11

- Un solo tentativo di invio, in memoria: se l'API si riavvia nel frattempo, la compilazione resta
  «Non ancora tentata» e si legge comunque nella schermata.
- Con l'invio spento ogni compilazione mostra «Invio spento».
- Nessun tetto orario alle email oltre al limite di invii del modulo.
- `PATCH /forms/:id` è raggiungibile anche dall'indirizzo pubblico del sito, come gli invii dei
  moduli; resta protetta da sessione, CSRF e permesso.
- Le cancellazioni su richiesta degli interessati restano manuali: il registro delle cancellazioni
  di DR-381 non è ancora assegnato a una wave.

## 5. Verifiche

- Locali, il 2026-12-11: lint, typecheck, build, Prettier, `db:verify`, suite completa con copertura
  (3296 prove, statements 93,9%).
- Da fare: prove Docker di agente e rilascio e shellcheck in CI; e2e della schermata con dati
  sintetici; T9 sullo staging con una persona sintetica e una email di prova verso la sola casella
  interna.

## 6. Verifiche legali ancora aperte

La conformità al GDPR non è dichiarata qui. Restano al Centro, con chi segue la privacy: accordo
art. 28 con Aruba per la casella (parere 7c) e secondo fattore sulla casella (parere 12), in
HO-078; testo dell'informativa (T7, DR-466); revisione mensile delle compilazioni (DR-461).
