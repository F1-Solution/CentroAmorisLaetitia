# Guida all'uso del sito del Centro Amoris Laetitia

Versione del 2026-12-06. La guida descrive il sito pubblico e l'area amministrativa come sono nel
codice a questa data.

## 0. Prima di cominciare

### 0.1 Scopo e destinatari

Questa guida spiega come usare il nuovo sito del Centro. Ci sono due parti:

- il **sito pubblico**, che vedono tutti i visitatori;
- l'**area amministrativa**, dove la redazione e l'amministrazione modificano il sito.

La guida è per il proprietario del progetto e per la redazione del Centro. Non serve sapere
programmare.

Gli indirizzi nella guida usano un segnaposto. Sostituisci `<dominio-del-sito>` con il dominio vero
del sito.

- Sito pubblico: `https://<dominio-del-sito>/`
- Area amministrativa: `https://<dominio-del-sito>/admin`

### 0.2 Glossario

Ogni termine ha un solo significato. La guida usa sempre questi termini, senza sinonimi.

| Termine                   | Significato                                                                                                                       |
| ------------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| sito pubblico             | Le pagine che chiunque apre su `https://<dominio-del-sito>/`.                                                                     |
| area amministrativa       | L'applicazione su `https://<dominio-del-sito>/admin` con cui si modifica il sito. Lo schermo la chiama «Area di gestione».        |
| area                      | Una delle due parti dell'area amministrativa: «Redazione» oppure «Impostazioni».                                                  |
| ruolo                     | L'insieme dei permessi di un account: «Redazione» oppure «Amministrazione».                                                       |
| redattore                 | Una persona con il ruolo «Redazione». Lavora nell'area «Redazione».                                                               |
| amministratore            | Una persona con il ruolo «Amministrazione». Lavora nell'area «Impostazioni».                                                      |
| contenuto                 | Una pagina oppure una notizia.                                                                                                    |
| pagina                    | Un contenuto fisso del sito, per esempio una pagina di presentazione. Si trova in «Pagine».                                       |
| notizia                   | Un contenuto datato, con almeno una categoria. Si trova in «Notizie». La guida non usa la parola «articolo».                      |
| categoria                 | Un gruppo di notizie. Ogni categoria ha una pagina di archivio sul sito pubblico.                                                 |
| blocco                    | Un elemento del contenuto: un testo, un'immagine, un separatore e così via.                                                       |
| bozza                     | Lo stato di un contenuto che il pubblico non vede. Ogni contenuto nuovo nasce bozza.                                              |
| pubblicata                | Lo stato di un contenuto che il pubblico vede.                                                                                    |
| ritirata                  | Lo stato di un contenuto pubblicato e poi tolto dal sito. Il contenuto resta nell'area e si può pubblicare di nuovo.              |
| copia di lavoro           | La versione del contenuto che l'editor salva da solo mentre scrivi. Il pubblico non la vede. È solo tua.                          |
| salvare                   | Scrivere le modifiche nel contenuto. Se il contenuto è pubblicato, il sito cambia subito.                                         |
| pubblicare                | Rendere visibile il contenuto sul sito pubblico.                                                                                  |
| ritirare                  | Togliere un contenuto pubblicato dal sito pubblico senza eliminarlo.                                                              |
| scartare                  | Eliminare la copia di lavoro e tornare al contenuto salvato.                                                                      |
| eliminare                 | Cancellare per sempre. Non esiste un cestino.                                                                                     |
| media                     | Un file caricato nell'archivio: immagine, PDF o video MP4.                                                                        |
| documento                 | Un file PDF scaricabile, con una sua pagina sul sito pubblico (`/download/…/`).                                                   |
| carosello                 | Una serie di immagini che scorrono. Nell'editor il blocco che lo mostra si chiama «Presentazione a scorrimento».                  |
| menu                      | L'elenco delle voci di navigazione in testa al sito.                                                                              |
| voce di menu              | Un collegamento del menu.                                                                                                         |
| indirizzo                 | La parte dell'URL dopo il dominio, per esempio `/chi-siamo/`.                                                                     |
| slug                      | L'ultima parte dell'indirizzo, per esempio `chi-siamo`.                                                                           |
| redirect                  | Una regola che porta chi apre un indirizzo vecchio a un indirizzo nuovo.                                                          |
| SEO                       | Titolo, descrizione e altre indicazioni per i motori di ricerca.                                                                  |
| anteprima                 | La vista del contenuto prima di salvare o pubblicare.                                                                             |
| registro                  | Il «Registro delle operazioni»: chi ha fatto che cosa, e quando.                                                                  |
| TOTP (secondo fattore)    | Il codice di 6 cifre che un'app di autenticazione del telefono genera ogni 30 secondi circa. Serve a ogni accesso, oltre alla password. |

### 0.3 Convenzioni

- I nomi dei pulsanti e delle voci sono scritti come a schermo, fra «virgolette caporali».
- Il segno › separa i passi di un percorso, per esempio «Redazione» › «Pagine».
- Ogni procedura ha questa forma: **Prerequisiti**, poi i passi numerati, poi **Risultato:**.
- Le avvertenze stanno **prima** del passo a cui si riferiscono:

> **AVVERTENZA:** rischio di perdere dati o di cambiare il sito pubblico senza volerlo.

> **ATTENZIONE:** rischio di errore o di risultato diverso da quello atteso.

- Le regole che vengono da una decisione registrata citano la decisione, per esempio (DR-246). Le
  decisioni sono in `docs/decisions/decision-register.md`.

## 1. Il sito pubblico

### 1.1 Struttura

| Parte                  | Che cosa contiene                                                                                     |
| ---------------------- | ----------------------------------------------------------------------------------------------------- |
| Testata                | Il logo al centro, il menu principale sotto il logo, l'icona della ricerca.                           |
| Corpo                  | Il contenuto: una pagina, una notizia, un archivio di categoria, un documento o i risultati di ricerca. |
| Piè di pagina          | Il testo dell'impostazione «Testo del piè di pagina».                                                 |
| Pagina iniziale        | La pagina scelta nell'impostazione «Pagina iniziale». Il sito la mostra sempre all'indirizzo `/`.     |
| Archivio di categoria  | Le notizie di una categoria, 6 per pagina, all'indirizzo `/category/<slug>/`.                         |
| Pagina di un documento | Titolo, descrizione e collegamento «Download» del PDF, all'indirizzo `/download/<slug>/`.             |
| Pagina non trovata     | Il titolo «Nessun risultato» e un breve testo. Compare per ogni indirizzo che non esiste.             |

### 1.2 Menu

- Sullo schermo del computer il menu sta sotto il logo. Le voci con sottovoci aprono un elenco.
- Sotto i 981 pixel di larghezza, per esempio sul telefono, il menu diventa la barra «Seleziona una
  pagina». Tocca la barra per aprire l'elenco delle voci.
- Il tasto Esc chiude l'elenco.
- La redazione decide le voci nella schermata «Menu» (§4.6).

### 1.3 Ricerca

1. Fai clic sull'icona della ricerca nella testata.
2. Scrivi le parole nel campo «Cerca …».
3. Premi Invio.

Risultato: il sito mostra le pagine e le notizie che contengono le parole. Sotto le notizie compare
l'estratto. Se non c'è nessun risultato, il sito mostra «Nessun risultato».

Per chiudere il campo senza cercare, fai clic sulla croce oppure premi Esc.

### 1.4 Video e mappe

Il sito non chiama servizi esterni finché il visitatore non lo chiede (DR-107).

- Un video mostra prima una copertina con il pulsante di riproduzione. Il video di YouTube o Vimeo si
  carica solo dopo il clic. I video di YouTube usano l'indirizzo `youtube-nocookie.com` (DR-122).
- Una mappa mostra prima un riquadro con la scritta «Mostra la mappa». La mappa di Google si carica
  solo dopo il clic.

Il sistema con avviso e consenso deciso con DR-453 non è ancora realizzato. Vedi §6.

### 1.5 Moduli

Alcune pagine contengono un modulo, per esempio di contatto.

- Il visitatore compila i campi e invia.
- Il sito mostra il messaggio di conferma del modulo, oppure «Richiesta inviata.».
- Il servizio salva la compilazione nel database. Non manda email (DR-108).
- Oggi l'area amministrativa non ha una schermata per leggere le compilazioni. Vedi §6.

### 1.6 Che cosa vede il visitatore

- Solo i contenuti pubblicati.
- Nessuna bozza, nessun contenuto ritirato, nessuna copia di lavoro.
- Le voci di menu con visibilità «Visibile a tutti». Le altre voci non compaiono a nessuno, perché il
  sito non ha un accesso per i visitatori.
- Le modifiche a menu, SEO, impostazioni, media, documenti e caroselli compaiono subito, appena
  salvate.

## 2. Entrare nell'area amministrativa

### 2.1 Primo accesso

**Prerequisiti:**

- Un amministratore ha creato il tuo account (§4.17) e ti ha consegnato una password temporanea.
- Hai sul telefono un'app di autenticazione che genera codici TOTP di 6 cifre.

1. Apri `https://<dominio-del-sito>/admin`.
2. Scrivi il tuo indirizzo nel campo «Indirizzo di posta».
3. Scrivi la password temporanea nel campo «Password».
4. Fai clic su «Entra».
5. Nella schermata «Secondo fattore», fai clic su «Mostra la chiave».

> **ATTENZIONE:** la chiave compare una sola volta. Non chiudere la finestra prima del passo 7.

6. Nell'app di autenticazione aggiungi un account con la chiave mostrata. Sul telefono puoi anche
   toccare «Apri nell'app di autenticazione».
7. Scrivi nel campo «Codice di 6 cifre» il codice che l'app mostra ora.
8. Fai clic su «Attiva».
9. Nella schermata «Cambia password», scrivi la password temporanea in «Password attuale».
10. Scrivi una password nuova di almeno 12 caratteri in «Nuova password».
11. Scrivi la stessa password in «Ripeti la nuova password».
12. Fai clic su «Cambia password».

Risultato: entri nell'area. Se hai un solo ruolo, entri direttamente nella tua area. Se hai due
ruoli, il sito chiede «Con quale area vuoi lavorare?» (§2.3).

### 2.2 Accessi successivi

1. Apri `https://<dominio-del-sito>/admin`.
2. Scrivi indirizzo e password.
3. Fai clic su «Entra».
4. Scrivi il codice di 6 cifre che l'app mostra ora.
5. Fai clic su «Verifica».

Risultato: entri nell'area.

La sessione dura al massimo 14 giorni. Si chiude dopo 8 ore senza attività e alla chiusura del
browser (DR-391).

### 2.3 Scegliere e cambiare area

Una persona con i due ruoli lavora in una sola area per volta (DR-050).

1. Nella schermata «Con quale area vuoi lavorare?», fai clic su «Redazione» oppure su
   «Impostazioni».
2. Per cambiare area dopo, fai clic sul nome dell'area in alto a destra.
3. Scegli l'altra area dall'elenco.

Risultato: in alto compare la frase «Stai lavorando come Redazione» oppure «Stai lavorando come
Impostazioni».

### 2.4 Cambiare la propria password

1. Fai clic sul tuo nome in alto a destra.
2. Fai clic su «Cambia la password».
3. Compila «Password attuale», «Nuova password» e «Ripeti la nuova password».
4. Fai clic su «Cambia password».

Risultato: la password è cambiata. Per tornare indietro senza cambiarla, fai clic su «Annulla».

### 2.5 Uscire

1. Fai clic sul tuo nome in alto a destra.
2. Fai clic su «Disconnetti».

Risultato: torni alla schermata «Area di gestione». Nelle schermate «Secondo fattore» e «Cambia
password» il pulsante per uscire si chiama «Esci».

### 2.6 Password dimenticata e telefono perso

- L'area non ha un collegamento «password dimenticata». È una scelta: il recupero via email non è
  previsto in Fase 1.
- Se dimentichi la password, chiedi a un amministratore di reimpostarla (§4.17).
- Se perdi il telefono, fai clic su «Esci». Poi chiedi al manutentore di reimpostare il secondo
  fattore. Solo il manutentore lo fa, dal server (DR-397).

## 3. Ruoli: chi può fare che cosa

Esistono due ruoli (DR-220, DR-227, DR-229). Una persona può averne uno o due.

| Compito                                                     | Redazione | Amministrazione |
| ----------------------------------------------------------- | :-------: | :-------------: |
| Creare, modificare, pubblicare, ritirare, eliminare contenuti |    sì     |       no        |
| Gestire categorie                                           |    sì     |       no        |
| Caricare, modificare, sostituire, eliminare media           |    sì     |       no        |
| Creare e modificare documenti                               |    sì     |       no        |
| Modificare i caroselli                                      |    sì     |       no        |
| Modificare il menu                                          |    sì     |       no        |
| Modificare SEO, modelli SEO e redirect                      |    sì     |       no        |
| Modificare le impostazioni del sito                         |    no     |       sì        |
| Gestire persone e ruoli («Persone e permessi»)              |    no     |       sì        |
| Leggere il registro delle operazioni                        |    no     |       sì        |
| Vedere l'ultima modifica di un contenuto nell'editor        |    sì     |       no        |

Regole aggiuntive:

- Il ruolo «Redazione» lavora nell'area «Redazione». Il ruolo «Amministrazione» lavora nell'area
  «Impostazioni».
- Vale solo il ruolo dell'area attiva (DR-067). Un amministratore che lavora in «Impostazioni» non
  modifica i contenuti.
- Un'area che non possiedi non compare nel menu laterale.
- La pagina iniziale si sceglie in «Impostazioni». Un redattore senza il ruolo «Amministrazione»
  deve chiederlo a un amministratore.

## 4. Procedure

Le procedure 4.1–4.16 sono dell'area «Redazione». Le procedure 4.17–4.18 sono dell'area
«Impostazioni».

### 4.1 Come funziona l'editor di un contenuto

L'editor ha cinque schede:

| Scheda                                                  | Che cosa contiene                                                       | Come si salva                                     |
| ------------------------------------------------------- | ----------------------------------------------------------------------- | ------------------------------------------------- |
| «Contenuto»                                             | Titolo, estratto (solo notizie), albero dei blocchi, anteprima.         | Copia di lavoro automatica, poi «Salva» o «Pubblica». |
| «Pagina»                                                | Layout della pagina, titolo visibile, spazio fra le colonne.            | Pulsante proprio, subito sul sito.                |
| «SEO»                                                   | Titolo e descrizione SEO, indicizzazione, condivisione.                 | Pulsante proprio, subito sul sito.                |
| «Indirizzo»                                             | Slug e pagina genitore.                                                 | Pulsante proprio, subito sul sito.                |
| «Elenchi e archivi» (notizie) o «Immagine in evidenza» (pagine) | Immagine in evidenza e, per le notizie, categorie.              | Pulsanti propri, subito sul sito.                 |

Nella scheda «Contenuto» lo schermo ha tre colonne:

- a sinistra l'albero dei blocchi, con i pulsanti per spostare, eliminare e aggiungere blocchi;
- al centro il pannello del blocco scelto;
- a destra l'anteprima, con i pulsanti «Schermo» e «Telefono».

La barra in fondo dice sempre lo stato, per esempio «Copia di lavoro salvata alle 10:15. Il
contenuto pubblicato non è ancora cambiato.».

Sotto il titolo compare l'ultima modifica, per esempio «Ultima modifica di Redattore di prova il
05/12/2026 alle 10:15». Per i contenuti ripresi dal vecchio sito compare «Importato dalla sorgente,
ultima modifica il …».

### 4.2 Copia di lavoro, salvare, scartare, pubblicare

La copia di lavoro protegge il sito mentre scrivi (DR-068).

- Circa 1,5 secondi dopo ogni modifica, l'editor salva la copia di lavoro da solo.
- La copia di lavoro è solo tua: un altro redattore non la vede.
- Se chiudi la finestra e riapri il contenuto, l'editor riprende la copia di lavoro. Compare
  «Ripresa la copia di lavoro salvata alle …».
- Se nel frattempo qualcuno ha salvato il contenuto, l'editor non riprende la copia. Compare un
  avviso «Da sapere prima di salvare».

I pulsanti in fondo:

| Pulsante                    | Quando compare                     | Effetto                                                                     |
| --------------------------- | ---------------------------------- | --------------------------------------------------------------------------- |
| «Salva»                     | Il contenuto è bozza o ritirata.   | Scrive le modifiche nel contenuto. Il contenuto resta non pubblico.         |
| «Salva e aggiorna il sito»  | Il contenuto è pubblicato.         | Scrive le modifiche nel contenuto. Il sito pubblico cambia subito (DR-293). |
| «Pubblica»                  | Sempre, per la redazione.          | Scrive le modifiche e rende il contenuto pubblico.                          |
| «Scarta la copia di lavoro» | Esiste una copia di lavoro.        | Elimina la copia di lavoro e riporta il contenuto salvato.                  |

#### Salvare le modifiche

**Prerequisiti:** il contenuto è aperto nella scheda «Contenuto».

> **AVVERTENZA:** su un contenuto pubblicato il pulsante «Salva e aggiorna il sito» cambia subito il
> sito pubblico. Controlla prima con «Anteprima sul sito» (§4.12).

1. Fai le modifiche.
2. Fai clic su «Salva» oppure su «Salva e aggiorna il sito».

Risultato: compare «Contenuto salvato.». La copia di lavoro sparisce. Se non hai cambiato nulla,
compare «Nessuna modifica: il contenuto non è stato riscritto.».

#### Scartare la copia di lavoro

> **AVVERTENZA:** le modifiche non salvate si perdono e non si recuperano.

1. Fai clic su «Scarta la copia di lavoro» sotto l'albero dei blocchi.

Risultato: compare «Copia di lavoro scartata: è tornato il contenuto salvato.».

### 4.3 Creare una pagina o una notizia

**Prerequisiti:** sei nell'area «Redazione».

1. Nel menu laterale fai clic su «Pagine» oppure su «Notizie».
2. Fai clic su «Nuova pagina» oppure su «Nuova notizia».
3. Scrivi il titolo nel campo «Titolo».
4. Controlla il campo «Indirizzo». L'area lo propone dal titolo. Correggilo se serve.
5. Fai clic su «Crea in bozza».

Risultato: si apre l'editor del contenuto nuovo. Il contenuto è bozza e il pubblico non lo vede.

Per trovare un contenuto esistente, usa il campo «Cerca fra le pagine» oppure «Cerca fra le
notizie». Il filtro «Stato» mostra «Tutti gli stati», «Pubblicati», «Bozze» o «Archiviati».
«Archiviati» mostra i contenuti ritirati. «Azzera filtri» toglie la ricerca e il filtro.

### 4.4 Modificare testo e blocchi

**Prerequisiti:** il contenuto è aperto nella scheda «Contenuto».

#### Aggiungere un blocco

1. Fai clic su «Aggiungi blocco» sotto l'albero. Per aggiungere dentro una sezione o una colonna,
   fai clic su «Aggiungi blocco in «…»».
2. Nella finestra «Aggiungi blocco», scegli il tipo di blocco.

Risultato: il blocco nuovo compare nell'albero ed è selezionato.

Blocchi che puoi aggiungere: «Testo», «Immagine», «Media e testo», «Separatore», «Elenco di
contenuti», «Documento», «Presentazione a scorrimento», «Blocco HTML (riserva)».

«Video», «Mappa» e «Modulo» non si aggiungono. Quelli già presenti si spostano, si eliminano e, per
video e mappa, si configurano.

#### Scrivere il testo

1. Nell'albero fai clic su un blocco «Testo».
2. Scrivi nel pannello centrale.
3. Usa la barra degli strumenti per titoli, grassetto, corsivo, elenchi e collegamenti.
4. Per un collegamento, fai clic su «Collegamento», scrivi l'indirizzo e fai clic su «Applica».

Il comando «Immagine» della barra è spento. Per mettere un'immagine, aggiungi un blocco «Immagine».

#### Spostare ed eliminare un blocco

1. Nell'albero usa le frecce «Sposta su» e «Sposta giù». Puoi anche trascinare il blocco.
2. Per eliminare, fai clic sul cestino «Elimina» della riga.

Risultato: l'albero cambia. La modifica va nella copia di lavoro e non cambia il sito finché non
salvi.

#### Cambiare le colonne di una riga

1. Nell'albero fai clic su una riga.
2. Scegli una ripartizione, per esempio «Due colonne uguali».

Puoi scegliere solo ripartizioni con lo stesso numero di colonne della riga.

#### Blocco HTML (riserva)

Il blocco contiene codice del vecchio sito, non trasformato in blocchi.

> **ATTENZIONE:** se cambi il codice, la pagina può apparire diversa sul sito. Modificalo solo se sai
> che cosa fai.

### 4.5 Immagini nei contenuti

#### Inserire un'immagine

1. Aggiungi un blocco «Immagine» (§4.4).
2. Nel pannello «Scegli un media», cerca e seleziona l'immagine.
3. Scrivi il «Testo alternativo»: che cosa mostra l'immagine per chi non la vede.
4. Se l'immagine è solo ornamentale, spunta «Immagine puramente decorativa (nessun testo
   alternativo)».
5. Fai clic su «Usa questo media».

Risultato: il blocco mostra l'immagine scelta.

Se lasci vuoti testo alternativo o didascalia nel blocco, il sito usa quelli scritti in «Media»
(DR-305).

#### Cambiare l'immagine di un solo blocco

1. Nell'albero fai clic sul blocco «Immagine».
2. Fai clic su «Cambia immagine».
3. Scegli l'immagine e fai clic su «Usa questo media».

Risultato: cambia solo questo blocco (DR-294). Per cambiare il file in tutte le pagine, usa
«Sostituisci il file» in «Media» (§4.8).

#### Immagine in evidenza

1. Apri la scheda «Elenchi e archivi» (notizie) oppure «Immagine in evidenza» (pagine).
2. Fai clic su «Scegli un'immagine» oppure su «Cambia l'immagine».
3. Scegli l'immagine.

> **AVVERTENZA:** su un contenuto pubblicato l'immagine scelta o tolta cambia subito sul sito.

Risultato: compare «Immagine salvata». Per toglierla, fai clic su «Togli l'immagine».

L'immagine in evidenza di una notizia compare negli archivi, nella ricerca e in «Elenco articoli».
Quella di una pagina non compare nella pagina.

### 4.6 Menu

**Prerequisiti:** sei nell'area «Redazione», schermata «Menu».

> **AVVERTENZA:** ogni modifica al menu cambia subito il sito pubblico. Il menu non ha copia di
> lavoro né anteprima.

#### Aggiungere una voce

1. Scegli il menu nel campo «Menu».
2. Fai clic su «Aggiungi una voce».
3. In «La voce punta a» scegli «Una pagina o una notizia», «Una categoria» oppure «Un indirizzo
   scritto a mano».
4. Scrivi l'«Etichetta».
5. Scegli il «Contenuto» o la «Categoria», oppure scrivi l'«Indirizzo».
6. Fai clic su «Aggiungi».

Risultato: compare «Voce aggiunta.». La voce va in fondo al primo livello.

#### Ordinare e annidare le voci

1. Usa i pulsanti della riga: «Sposta su», «Sposta giù», «Annida», «Riporta al livello superiore».
   Puoi anche trascinare la voce.

Risultato: il menu del sito cambia subito.

#### Modificare una voce

1. Fai clic sulla voce nell'albero.
2. Nel pannello cambia «Etichetta», «Indirizzo», «Apri in una scheda nuova» o «Classi CSS».
3. In «Chi vede questa voce» scegli la visibilità.
4. Fai clic su «Salva la voce».

| Visibilità                     | Effetto oggi                                    |
| ------------------------------ | ----------------------------------------------- |
| «Visibile a tutti»             | La voce compare a tutti.                        |
| «Solo a chi ha fatto accesso»  | Nessuno la vede: il sito non ha un accesso per i visitatori. |
| «Solo ad alcuni ruoli»         | Nessuno la vede, per lo stesso motivo.          |
| «Nascosta»                     | Nessuno la vede. La voce resta scritta.         |

#### Eliminare una voce

> **AVVERTENZA:** anche le sottovoci escono dal menu.

1. Fai clic sul cestino «Elimina» della voce.
2. Scrivi il nome della voce nel campo «Digita «…» per confermare».
3. Fai clic su «Elimina definitivamente».

Risultato: compare «Voce eliminata.». I contenuti collegati restano.

Non si creano menu nuovi e non si cambia il nome di un menu (DR-218).

### 4.7 Notizie e categorie

#### Assegnare le categorie a una notizia

1. Apri la notizia e la scheda «Elenchi e archivi».
2. Spunta una o più categorie.
3. Fai clic su «Salva le categorie».

Risultato: compare «Categorie salvate.».

> **ATTENZIONE:** una notizia senza categoria non si pubblica. Compare «Per pubblicare una notizia
> serve almeno una categoria». L'ultima categoria di una notizia pubblicata non si toglie.

#### Estratto e primo piano

- Il campo «Estratto» della scheda «Contenuto» compare negli archivi, nella ricerca, nel feed e come
  descrizione per i motori di ricerca. Se resta vuoto, il sito usa l'inizio del testo.
- La casella «Notizia in primo piano» della scheda «Pagina» oggi non cambia l'ordine di nessun
  elenco.

#### Creare una categoria

1. Nel menu laterale fai clic su «Categorie».
2. Fai clic su «Nuova categoria».
3. Scrivi «Nome» e controlla «Indirizzo».
4. Fai clic su «Crea categoria».

> **ATTENZIONE:** l'indirizzo dell'archivio non cambia dopo la creazione. Controllalo prima.

Risultato: compare «Categoria creata.».

#### Modificare una categoria

1. Nella riga della categoria fai clic su «Modifica».
2. Cambia «Nome», «Descrizione», «Categoria genitrice» o la sezione «SEO dell'archivio».
3. Fai clic su «Salva».

Se cambi la categoria genitrice, cambia l'indirizzo dell'archivio. L'area crea un redirect 301 dal
vecchio indirizzo al nuovo.

### 4.8 Media e file rifiutati

#### Caricare un file

1. Nel menu laterale fai clic su «Media».
2. Trascina i file nel riquadro, oppure fai clic su «Scegli i file».

Risultato: ogni file mostra «File caricato.» oppure il numero di dimensioni derivate generate.

Tipi ammessi e limiti:

| Tipo              | Peso massimo | Altro limite                     |
| ----------------- | ------------ | -------------------------------- |
| JPEG, PNG, WebP   | 20 MB        | 50 milioni di pixel, solo immagini ferme |
| PDF               | 20 MB        | —                                |
| MP4               | 100 MB       | —                                |

SVG, HTML e tutti gli altri tipi non si caricano. Un file rifiutato mostra il motivo, per esempio
«Il file «…» non è di un tipo ammesso.». Vedi anche §5.

#### Modificare titolo, testo alternativo e didascalia

1. Fai clic sul nome del file nella tabella.
2. Nel pannello cambia «Titolo», «Testo alternativo», «Didascalia» o «Descrizione».
3. Fai clic su «Salva».

Risultato: compare «Modifiche salvate.».

#### Sostituire il file

> **AVVERTENZA:** il file precedente viene sovrascritto e non si recupera. Tutte le pagine che lo
> usano mostrano subito il file nuovo.

1. Apri il pannello del file.
2. Fai clic su «Sostituisci il file».
3. Scegli il file nuovo. Deve essere dello stesso tipo.
4. Nella finestra «Sostituisci il file», fai clic su «Sostituisci».

Risultato: compare «File sostituito. L'indirizzo non è cambiato: …».

#### Eliminare un file

> **AVVERTENZA:** l'eliminazione è definitiva.

1. Apri il pannello del file.
2. Fai clic su «Elimina».
3. Scrivi il nome del file nel campo di conferma.
4. Fai clic su «Elimina definitivamente».

Risultato: compare «File eliminato.». Se un contenuto usa il file, l'area rifiuta l'eliminazione e
elenca i contenuti.

### 4.9 Documenti

#### Creare un documento

**Prerequisiti:** esiste almeno una categoria dei download.

> **ATTENZIONE:** il documento nuovo è pubblico subito, appena creato.

1. Nel menu laterale fai clic su «Documenti».
2. Fai clic su «Nuovo documento».
3. Compila «Titolo» e scegli il «File PDF».
4. Compila la «Descrizione», se serve.
5. Scegli la «Categoria dei download».
6. Fai clic su «Crea il documento».

Risultato: si apre la scheda del documento con «Documento creato.».

#### Modificare o sostituire un documento

1. Nella tabella fai clic sul titolo del documento.
2. Cambia «Titolo» o «Descrizione» e fai clic su «Salva».
3. Per cambiare il PDF, fai clic su «Sostituisci il file», scegli il file e fai clic su
   «Sostituisci».

> **AVVERTENZA:** il PDF precedente non si recupera. Il collegamento «Download» scarica subito il
> file nuovo.

Lo slug di un documento non cambia (DR-218).

#### Inserire un documento in un contenuto

1. Aggiungi un blocco «Documento» (§4.4).
2. In «Quale documento?» scegli il documento.

Nel pannello del blocco puoi scrivere l'«Etichetta» del collegamento.

### 4.10 Caroselli

I caroselli esistenti si modificano. Non si creano, non si rinominano e non si eliminano (DR-218).

#### Modificare le immagini di un carosello

> **AVVERTENZA:** «Salva» cambia subito il sito, in tutte le pagine che mostrano il carosello.

1. Nel menu laterale fai clic su «Caroselli».
2. Fai clic sul titolo del carosello.
3. Per ogni slide usa «Sposta su», «Sposta giù», «Cambia immagine» o «Togli».
4. Scrivi «Titolo» e «Testo» delle slide. Il titolo è anche la descrizione dell'immagine per chi
   usa un lettore di schermo.
5. Per aggiungere una slide, fai clic su «Aggiungi un'immagine».
6. Fai clic su «Salva».

Risultato: compare «Modifiche salvate.». Un carosello ha almeno un'immagine.

#### Mostrare un carosello in un contenuto

1. Aggiungi un blocco «Presentazione a scorrimento» (§4.4).
2. In «Quale carosello?» scegli il carosello.

L'anteprima dell'editor non mostra le immagini del carosello. Usa «Anteprima sul sito» (§4.12).

### 4.11 SEO

#### SEO di un contenuto

> **ATTENZIONE:** «Salva i metadati SEO» cambia subito il sito, anche se il contenuto ha una copia
> di lavoro.

1. Apri il contenuto e la scheda «SEO».
2. Scrivi «Titolo SEO» e «Descrizione SEO». Sotto compare l'anteprima del risultato di ricerca.
3. Se serve, spunta «Non indicizzare questa pagina» o «Non seguire i collegamenti di questa pagina».
4. Se serve, compila «Titolo di condivisione», «Descrizione di condivisione» e scegli l'immagine di
   condivisione.
5. Fai clic su «Salva i metadati SEO».

Risultato: compare «Metadati SEO salvati.».

Lascia vuoto «Indirizzo canonico», salvo che la pagina ripeta il contenuto di un'altra.

#### Modelli SEO globali

1. Nel menu laterale fai clic su «SEO e indirizzi».
2. Apri la scheda «Template globali».
3. Fai clic sull'ambito, per esempio «Pagine» o «Notizie».
4. Cambia «Template del titolo» o «Template della descrizione».
5. Fai clic su «Salva il template».

I segnaposto fra graffe sono sostituiti dal sito: `{title}`, `{site_title}`, `{term_title}`,
`{query}`.

### 4.12 Anteprima

| Anteprima                 | Dove                              | Che cosa mostra                                                          |
| ------------------------- | --------------------------------- | ------------------------------------------------------------------------ |
| Anteprima nell'editor     | Colonna destra della scheda «Contenuto» | I blocchi come sul sito, con i pulsanti «Schermo» e «Telefono». Non mostra le immagini dei caroselli. |
| «Anteprima sul sito»      | Pulsante in alto nell'editor      | La pagina intera sul sito, con la tua copia di lavoro, in una scheda nuova. |

1. Fai clic su «Anteprima sul sito».

Risultato: l'editor salva la copia di lavoro e apre `https://<dominio-del-sito>/anteprima/<…>/` in
una scheda nuova. Solo chi è entrato nell'area vede questa pagina. Per tutti gli altri l'indirizzo
risponde «pagina non trovata».

### 4.13 Pubblicare e ritirare

#### Pubblicare

**Prerequisiti:**

- Hai controllato il contenuto con «Anteprima sul sito».
- Una notizia ha almeno una categoria.

1. Fai clic su «Pubblica» nella barra in fondo.

Risultato: compare «Contenuto pubblicato.». Lo stato diventa «Pubblicata».

#### Ritirare

1. Apri il contenuto pubblicato.
2. Fai clic su «Ritira» in alto.

Risultato: compare «Contenuto ritirato: non è più raggiungibile dal pubblico.». Lo stato diventa
«Ritirata». Per rimetterlo sul sito, fai clic su «Pubblica».

La pagina iniziale non si ritira (DR-314).

### 4.14 Cambiare indirizzo e pagina genitore

**Prerequisiti:** il contenuto è aperto nella scheda «Indirizzo».

1. Cambia lo «Slug».
2. Per una pagina, scegli la «Pagina genitore», oppure «Nessuna, primo livello».
3. Controlla la riga «Indirizzo risultante».
4. Fai clic su «Salva l'indirizzo».

> **ATTENZIONE:** se il contenuto è pubblicato, si apre la finestra «Cambia l'indirizzo pubblico».
> Leggi gli elenchi «Indirizzi che cambiano» e «Redirect che nascono» prima di confermare.

5. Nella finestra, fai clic su «Cambia l'indirizzo».

Risultato: compare «Indirizzo salvato». Chi apre il vecchio indirizzo arriva al nuovo con un redirect.
Le pagine figlie cambiano indirizzo insieme alla genitrice.

### 4.15 Redirect

#### Creare un redirect

1. Nel menu laterale fai clic su «SEO e indirizzi».
2. Apri la scheda «Redirect».
3. Fai clic su «Nuovo redirect».
4. Scrivi l'«Indirizzo di partenza», per esempio `/vecchia-pagina`. Comincia con una barra.
5. Scrivi l'«Indirizzo di arrivo».
6. Scegli il «Tipo di risposta». Di norma usa «301 — permanente».
7. In «Che cosa copre» scegli «Indirizzo esatto» oppure «Indirizzo e tutto ciò che sta sotto».
8. Scrivi una «Nota» che spiega a che cosa serve il redirect.
9. Fai clic su «Crea il redirect».

Risultato: compare «Redirect creato.».

#### Spegnere un redirect

I redirect non si eliminano: si spengono (DR-218).

1. Fai clic sull'indirizzo di partenza nella tabella.
2. Togli la spunta da «Attivo».
3. Fai clic su «Salva il redirect».

Risultato: nella colonna «Stato» compare «Spento».

### 4.16 Eliminare un contenuto, una categoria o un documento

L'eliminazione è definitiva. Non esiste un cestino e non esiste il ripristino (DR-246, DR-218).

> **AVVERTENZA:** dopo l'eliminazione l'indirizzo risponde «pagina non trovata». Se vuoi solo
> togliere un contenuto dal sito, usa «Ritira» (§4.13).

1. Apri il contenuto, la categoria o il documento.
2. Fai clic su «Elimina».
3. Se compare la finestra «Non si può eliminare», risolvi i motivi elencati. Poi ripeti dal passo 2.
4. Scrivi il nome esatto nel campo «Digita «…» per confermare».
5. Fai clic su «Elimina definitivamente».

Risultato: l'area torna all'elenco. Per un contenuto compare «Il contenuto è stato eliminato
definitivamente.».

Motivi che impediscono l'eliminazione:

| Oggetto    | Motivo                                                                                   |
| ---------- | ---------------------------------------------------------------------------------------- |
| Contenuto  | Ha pagine figlie · è usato in un menu · è la pagina iniziale.                            |
| Categoria  | Ha notizie, bozze comprese · ha sottocategorie · è usata in un menu.                     |
| Documento  | È citato da un blocco «Documento» · è usato in un menu.                                  |

I redirect che portano all'indirizzo eliminato restano. Correggili in «Redirect» (§4.15).

### 4.17 Persone e permessi (amministratore)

**Prerequisiti:** sei nell'area «Impostazioni», schermata «Persone e permessi».

La gestione degli account chiede una conferma recente, entro 10 minuti (DR-391, DR-396).

1. Se compare «Conferma necessaria», fai clic su «Conferma ora».
2. In «Conferma con» scegli «La password» oppure «Il codice dell'app».
3. Scrivi la password o il codice e fai clic su «Conferma».

#### Creare un account

1. Fai clic su «Nuova persona».
2. Compila «Nome e cognome» e «Indirizzo email».
3. In «Ruoli» spunta «Redazione», «Amministrazione» o entrambi.
4. Fai clic su «Crea account».

> **AVVERTENZA:** la password temporanea compare una sola volta. Copiala prima di chiudere il
> riquadro.

5. Fai clic su «Copia la password».
6. Consegna la password alla persona su un canale sicuro, di persona se possibile (DR-398).
7. Fai clic su «Ho consegnato la password».

Risultato: compare «Account creato.». Al primo accesso la persona attiva il secondo fattore e cambia
la password (§2.1).

#### Altre azioni sulla riga di un account

| Pulsante               | Effetto                                                                                       |
| ---------------------- | --------------------------------------------------------------------------------------------- |
| «Modifica»             | Cambia nome e indirizzo email.                                                                |
| «Ruoli»                | Cambia i ruoli. Fai clic su «Salva i ruoli».                                                  |
| «Disattiva»            | La persona non entra più e le sue sessioni si chiudono. L'account resta e si può riattivare. |
| «Riattiva»             | La persona può entrare di nuovo.                                                              |
| «Reimposta password»   | Nasce una password temporanea nuova, mostrata una sola volta. Le sessioni si chiudono.        |

Regole:

- Sul tuo account l'area chiede la «Password attuale» per ogni modifica (DR-288).
- Non puoi disattivare il tuo account né reimpostare la tua password da questa schermata.
- Deve restare almeno un account attivo con il ruolo «Amministrazione».
- Se cambi il tuo indirizzo o togli un tuo ruolo, la sessione si chiude. Entra di nuovo.
- Il secondo fattore non si reimposta da qui. Lo fa il manutentore (DR-397).

### 4.18 Impostazioni del sito e registro (amministratore)

#### Modificare un'impostazione

> **AVVERTENZA:** ogni impostazione salvata cambia subito il sito pubblico.

1. Nel menu laterale fai clic su «Impostazioni del sito».
2. Trova l'impostazione, per esempio «Titolo del sito» o «Testo del piè di pagina».
3. Cambia il valore.
4. Fai clic su «Salva «…»» sotto quella impostazione.

Risultato: compare «Salvata.».

- «Pagina iniziale» si sceglie da un elenco di pagine pubblicate.
- «Logo del sito» si sceglie con «Scegli il logo». «Togli il logo» lo toglie.

#### Leggere il registro delle operazioni

1. Nel menu laterale fai clic su «Registro delle operazioni».
2. Scegli «Modifiche al sito» oppure «Tutte le operazioni».
3. Se serve, usa i filtri «Persona», «Operazione», «Esito», «Contenuto», «Dal giorno», «Al giorno».
4. Fai clic su «Applica i filtri».

Risultato: la tabella mostra «Data e ora», «Chi», «Veste e area», «Operazione», «Oggetto», «Esito».
Per vedere righe più vecchie, fai clic su «Carica altre». «Azzera i filtri» toglie tutti i filtri.

Il filtro «Persona» chiede una conferma recente in «Persone e permessi».

Per sapere chi ha modificato un contenuto senza il registro, apri il contenuto: sotto il titolo
compare «Ultima modifica di … il … alle …» (§4.1).

## 5. Cosa fare se qualcosa non va

| Sintomo                                                                    | Azione                                                                                                   |
| -------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------- |
| «Indirizzo o password non corretti.»                                       | Controlla indirizzo e password. Se non ricordi la password, chiedi a un amministratore di reimpostarla.  |
| «Troppi tentativi. Riprovare più tardi.»                                   | Aspetta e riprova. Se il blocco resta, chiedi al manutentore di sbloccare l'account.                      |
| «Codice non corretto.»                                                     | Controlla l'ora del telefono. Scrivi il codice che l'app mostra ora, non quello precedente.               |
| Hai perso il telefono con l'app di autenticazione                          | Chiedi al manutentore di reimpostare il secondo fattore (DR-397).                                        |
| Una voce del menu laterale non compare                                     | Controlla l'area attiva in alto a destra. Cambia area (§2.3) o chiedi il ruolo a un amministratore.      |
| «Sola lettura: Il ruolo attivo non permette di modificare i contenuti.»    | Passa all'area «Redazione» (§2.3).                                                                       |
| La pagina non cambia sul sito dopo le modifiche                            | Hai solo la copia di lavoro. Fai clic su «Salva e aggiorna il sito» o su «Pubblica».                    |
| «Per pubblicare una notizia serve almeno una categoria»                    | Assegna una categoria nella scheda «Elenchi e archivi» (§4.7).                                           |
| «La pagina iniziale non si può ritirare»                                   | Chiedi a un amministratore di scegliere un'altra «Pagina iniziale» (§4.18).                              |
| La finestra «Non si può eliminare»                                         | Risolvi i motivi elencati (§4.16), poi riprova.                                                          |
| «Il file «…» non è di un tipo ammesso.»                                    | Usa JPEG, PNG, WebP, PDF o MP4.                                                                          |
| «Il file «…» pesa troppo»                                                  | Riduci il file sotto il limite (§4.8).                                                                   |
| «L'immagine «…» ha troppi pixel»                                           | Riduci le dimensioni dell'immagine e riprova.                                                            |
| «L'immagine «…» è animata e non si ammette»                                | Esporta un solo fotogramma e riprova.                                                                    |
| «Il nome «…» non corrisponde al contenuto»                                 | Correggi l'estensione del nome del file.                                                                 |
| «Il media è citato da questi contenuti e non si elimina»                   | Togli il media dai contenuti elencati, poi riprova.                                                      |
| «Troppi caricamenti in poco tempo.»                                        | Aspetta un minuto e riprova.                                                                             |
| «Il caricamento di PDF e video è sospeso»                                  | Avvisa il manutentore.                                                                                   |
| «Non è stato possibile contattare il servizio.»                            | Controlla la connessione e ricarica la pagina. Se il messaggio resta, avvisa il manutentore.            |
| «Esiste una copia di lavoro più vecchia del contenuto»                     | Qualcuno ha salvato il contenuto dopo di te. Controlla il contenuto attuale e rifai le tue modifiche.   |
| «Conferma necessaria» in «Persone e permessi»                              | Fai clic su «Conferma ora» e conferma con password o codice (§4.17).                                     |
| Il video o la mappa non si vedono subito sul sito                          | È il comportamento previsto: fai clic sulla copertina (§1.4).                                            |

## 6. Non ancora disponibile

Le funzioni di questa sezione non esistono oggi. Non cercarle nell'area.

| Funzione                                                        | Stato                                                                                              |
| --------------------------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| Invio delle compilazioni dei moduli via email                   | Previsto nella Fase 1F (1F-W6). Oggi le compilazioni restano nel database (DR-108).                 |
| Schermata «Compilazioni» in sola lettura per l'amministratore   | Decisa con DR-310, prevista nella Fase 1F.                                                          |
| Avviso di consenso su video e mappe con «Consenti e carica» e «Continua senza caricare» | Deciso con DR-453. Oggi il sito carica video e mappe al clic sulla copertina, senza avviso. |
| Revisioni e ripristino di versioni precedenti                   | Non disponibile in Fase 1 (DR-218).                                                                 |
| Cestino dei contenuti eliminati                                 | Escluso: l'eliminazione è definitiva (DR-246).                                                      |
| Programmazione della pubblicazione                              | Non disponibile in Fase 1 (DR-218).                                                                 |
| Contenuti privati o protetti da password                        | Non disponibile in Fase 1 (DR-218).                                                                 |
| Configurazione dei moduli e inserimento di «Video», «Mappa», «Modulo» | Non disponibile in Fase 1 (DR-218, DR-283).                                                  |
| Nuovi menu, nuovi caroselli, eliminazione dei redirect          | Non disponibile in Fase 1 (DR-218).                                                                 |
| Recupero della password via email                               | Non disponibile in Fase 1.                                                                          |
| Area gestionale del consultorio (appuntamenti, contabilità, corsi, soci, area riservata, pagamenti) | Bloccata dal gate pre-gestionale: non è pianificata finché parità visiva e produzione non sono approvate. |
