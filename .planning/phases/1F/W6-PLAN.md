# Piano della wave 1F-W6 — Moduli, email e privacy

> **Per chi esegue:** passi con caselle `- [ ]`. Protocollo `PROGRESS.md`: un commento datato
> dopo ogni attività, una sola riga `STATUS:complete` a fine wave. Prima la prova che fallisce,
> poi il codice. Nessun commit, invio di email, rilascio o cancellazione senza la sua conferma.

Scritto il 2026-12-10 su `a719205`. Dipendenze (PLAN §3): `1F-W5` e parere MI-06. Il parere è
arrivato (DR-449). La `1F-W5` è ancora aperta: mancano T8 (HO-075 §7, l'11 dicembre), T9 e T10.
Su richiesta dell'utente del 2026-12-10 la W6 parte **in parallelo** con quelle tre attività.
Si lavora solo in locale (codice, prove, documenti). Sul server e sulla posta non si fa niente
finché la W5 non è chiusa: il primo rilascio con il codice della W6 viene dopo la T9.

**Obiettivo:** le compilazioni dei moduli arrivano a una casella del Centro con una notifica
minima. Il Centro le legge in una schermata in sola lettura, riservata a persone indicate per
nome, e ogni consultazione resta nel registro. Compilazioni, registro e registri del rilascio
scadono secondo termini decisi. Ogni esito del parere MI-06 che tocca il codice ha la sua
attuazione o un'accettazione registrata.

**Riferimenti:** PLAN §1 (riga `1F-W6`); criterio 1F-11 (`docs/qa/acceptance-criteria.md` §7);
ADR-010 §4.3, §4.5, §4.6, §9; DR-108, DR-232, DR-301, DR-310, DR-315, DR-381, DR-427, DR-449…DR-453;
`docs/legal/MI-06-risposte-operative-HO-054.md` (domande 1, 3a, 3c, 5a, 5b, 7c, 7d, 11, 12, 13;
testi A.1, A.2, A.6); skill `privacy-safe-development`.

**Cosa la wave non fa:** non importa le 425 compilazioni storiche (W7, condizionate da DR-451),
non attiva l'invio verso i destinatari reali (conferma puntuale prima della W8, ADR-010 §4.5),
non cambia gli embed (DR-453, fuori perimetro se non deciso diversamente), non dichiara
conformità GDPR. L'agente non vede compilazioni reali né credenziali della posta.

---

## 1. Punto di partenza (T0, letto il 2026-12-10 su `a719205`)

| Area | Fatto osservato | Che cosa conta per la wave |
|---|---|---|
| Invio dei moduli | `POST /forms/:slug/submissions` (`apps/api/src/modules/formSubmissions/routes.ts`) valida, applica antispam e limiti, salva in `form_submissions`; «salvata senza email (DR-108)» | si aggiunge la notifica **dopo** il salvataggio (ADR-010 §4.3) |
| Tabella | `form_submissions` ha già `notified_at` e `notification_error`, mai usate; `ip_hash` e `user_agent` senza scadenza | servono per la coda delle notifiche e per la scadenza a 7 giorni (3a) |
| Notifiche importate | `form_notifications` (destinatari, oggetto, corpo) popolata dall'importer con i testi di WordPress | il parere (11, A.6) chiede oggetto e corpo **fissi**, senza campi → **D350** |
| Posta | nessuna libreria di posta, nessuna variabile `SMTP_*` | una dipendenza nuova (§5) |
| Lettura | nessuna rotta né schermata «Compilazioni»; nessun permesso `submissions.read` (8 permessi in `apps/api/src/auth/permissions.ts`) | permesso, migrazione `0014`, rotte, schermata → **D351** |
| Registro | `audit_log` append-only; l'hook registra solo le richieste che modificano; nessuna scadenza (DR-232) | consultazioni con `writeAudit` esplicito; scadenza → **D348** |
| Pulizia | `apps/api/src/maintenance/purgeAuthData.ts` (sessioni e tentativi, 30 giorni), lanciata dal timer `auth-purge` tramite lo script dell'agente | la stessa via per compilazioni e registro → **D347**, **D348** |
| Registri del rilascio | `infra/deploy/rilascio/rilascia.sh` scrive in `/opt/amoris/rilasci/<ambiente>/registri/` senza potatura (DR-427) | → **D349** |
| Sito pubblico | `packages/blocks/src/render/Form.tsx` senza avviso privacy né link all'informativa | testi A.1 e A.2 → secondo round (D352) |
| Prove | integrazione API `apps/api/tests/formSubmissions.test.ts`; nessun e2e sull'invio dei moduli | e2e nuovo sull'invio e sulla schermata |
| Decisioni | ultima D usata: D346; nessuna DR adotta i termini 3a, 3c, 11 del parere | primo round D347…D351 (§4) |

## 2. Criteri di «fatto» della wave

| # | Criterio | Misura che lo chiude |
|---|---|---|
| W6-1 | Notifica minima | email con oggetto e corpo fissi secondo D350; nessun campo della compilazione nell'email; `notified_at` o `notification_error` scritti; un errore SMTP non perde la compilazione e non restituisce 500 al visitatore |
| W6-2 | Invio spento per default | senza `MAIL_ENABLED=true` nessun invio; con l'elenco dei destinatari ammessi un indirizzo non ammesso viene rifiutato (staging) |
| W6-3 | Lettura riservata | `submissions.read` solo secondo D351; prove negative per ogni altro ruolo (403) e senza sessione (401) |
| W6-4 | Consultazioni nel registro | elenco e dettaglio scrivono una riga con id della compilazione e del modulo, mai il contenuto |
| W6-5 | Scadenze | pulizia delle compilazioni, di `ip_hash` e `user_agent`, del registro secondo D347 e D348; prove con date sintetiche ai confini (un giorno prima, il giorno, un giorno dopo) |
| W6-6 | Registri del rilascio | potatura secondo D349 con prova dello script |
| W6-7 | Esiti del parere | tabella §6 compilata: ogni domanda con attuazione o accettazione registrata |
| W6-8 | Nessuna regressione | verifica come la CI (frozen, audit, lint, Prettier, typecheck, build, test, `db:verify`, copertura ≥ 80 %, e2e, `test:images`, `check-image`) |
| W6-9 | Riesame | revisore separato sul solo diff: zero critici e alti aperti |
| W6-10 | Staging (dopo la W5) | rilascio su conferma; email ricevuta dalla sola casella interna; schermata provata con una persona sintetica; handoff con esito |

## 3. Attività

### T0 — Linea di base

- [x] `PROGRESS.md` letto: W5 aperta (T8 §7, T9, T10); nessuna riga `1F-W6`.
- [x] Fatti del §1 letti nel codice e nei documenti il 2026-12-10. Nessun dato reale aperto.

### T1 — Decisioni (grill-me)

- [x] Primo round D347…D351 (§4); risposte nel registro delle decisioni e in `W6-decisioni.md`.
- [x] Secondo round: D352 testi A.1 e A.2 (informativa e avviso nel modulo), D353 titoli del
  registro ridotti a riferimenti tecnici (parere 3c, DR-315), D354 verifica di PayPal (7d).

### T2 — Permesso e ruolo (dopo D351, prova rossa prima)

- [x] Prove: 401 senza sessione, 403 per ogni ruolo esistente, 200 solo con il permesso.
- [x] `submissions.read` in `permissions.ts` e `areaMap.ts`; migrazione `0014`; contratti.

### T3 — Rotte di lettura e registro delle consultazioni (prova rossa prima)

- [x] `GET` elenco (filtri per modulo e data, paginazione, nessun contenuto nell'elenco oltre a
  modulo, data, origine e stato della notifica) e dettaglio; contratti e OpenAPI.
- [x] `writeAudit` esplicito a ogni consultazione, senza contenuto; prova che il `detail` non
  contiene valori del payload.

### T4 — Schermata «Compilazioni» (prova rossa prima)

- [x] Elenco e dettaglio nell'area amministrativa, sola lettura, visibili solo con il permesso;
  prove con React Testing Library. Lo e2e con dati sintetici è scritto ma non ancora eseguito
  (serve lo store a oggetti locale).

### T5 — Notifica email (dopo D350, prova rossa prima)

- [x] Dipendenza di posta dichiarata (§5); variabili `MAIL_ENABLED`, `SMTP_HOST`, `SMTP_PORT`,
  `SMTP_USER`, `SMTP_PASSWORD` (segreto), `MAIL_FROM`, `MAIL_TO`, `MAIL_ALLOWED_RECIPIENTS` in
  `config.ts` e negli `.env.example`, validate all'avvio.
- [x] Invio dopo il salvataggio, fuori dalla risposta al visitatore; esito in `notified_at` o
  `notification_error` (solo un codice da un elenco fisso, mai il testo del server SMTP).
- [x] Prove con un trasporto finto: testo fisso, nessun campo, errore SMTP, invio spento,
  destinatario non ammesso.

### T6 — Scadenze (dopo D347, D348, D349, prova rossa prima)

- [x] Pulizia di `ip_hash` e `user_agent` (le compilazioni restano, DR-461) e del registro nella
  manutenzione dell'API; conteggi senza contenuto nell'uscita.
- [~] Script dell'agente: la pulizia notturna chiama anche la nuova manutenzione (versione 8).
  Prove Docker e shellcheck da eseguire in CI (immagini assenti in locale); installazione con
  handoff dopo la W5, **dopo** il rilascio dell'immagine API con la nuova manutenzione, altrimenti
  `pulizia esegui` fallisce sul passo dei conteggi.
- [x] Potatura dei registri del rilascio in `rilascia.sh` con prova (Docker in CI).

### T7 — Avviso privacy nel modulo e informativa (dopo D352)

- [x] Avviso breve per tipo di modulo e link a `/informativa-privacy/` in `Form.tsx` (DR-468,
  DR-469); avviso PayPal nella conferma (DR-470); campo «Tipo di avviso» con migrazione `0015`,
  import e schermata «Impostazioni → Moduli» (permesso `site.settings.write`, DR-471);
  differenza visiva in `visual-parity-report.md` §16.1, in attesa della verifica a vista.
  Revisione separata 2026-12-11: nessun CRITICAL né HIGH; corretti il testo di ripiego silenzioso
  (tipo ora obbligatorio) e gli spazi iniziali del titolo nel riempimento.
- [ ] Testo dell'informativa aggiornato dal Centro nel CMS secondo A.1, validato da chi segue la
  privacy (DR-466).

### T8 — Verifica, riesame, documenti

- [x] Verifica come la CI; revisore separato sul diff (2026-12-11: nessun CRITICAL né HIGH);
  corretti il trabocco dei mesi e le cancellazioni senza conteggio, aggiunta la prova 403 prima
  di 404.
- Note dalla revisione, accettate: con l'invio spento ogni compilazione riceve il codice
  `disabled` (schermata: «Invio spento»); l'invio è in memoria, a un solo tentativo, senza
  ripresa dopo un riavvio (la compilazione resta «Non ancora tentata»); la cancellazione del
  registro non è a blocchi (volume atteso piccolo); nessun tetto orario alle email oltre al
  limite del modulo.
- [x] `docs/deploy/moduli-e-posta-1F-W6.md`; tabella §6; `infra/deploy/README.md` (variabili
  della posta, scadenze, potatura dei registri); HO-077 credenziali SMTP sullo staging, HO-078
  accordo art. 28 con Aruba (7c) e autenticazione a più fattori sulla casella (12). Da
  aggiornare con la T7.
- [ ] Audit W6-1…W6-9 prima della richiesta di commit; commit e push su conferma.

### T9 — Staging (dopo la chiusura della W5, conferme puntuali)

- [ ] Rilascio sullo staging; email di prova verso la sola casella interna; schermata con una
  persona sintetica; W6-10 chiuso; riga `PHASE:1F WAVE:1F-W6 STATUS:complete`.

## 4. Decisioni

| id | Decisione | Stato |
|---|---|---|
| **D347** | Conservazione delle compilazioni e dei digest (parere 3a) | **DR-461**: C, nessuna cancellazione automatica, revisione mensile del Centro, digest a 7 giorni; difforme dal parere finché manca la revisione |
| **D348** | Conservazione del registro applicativo (parere 3c, DR-232) | **DR-465**: A, 6 mesi; storico delle partecipazioni nelle compilazioni |
| **D349** | Conservazione dei registri del rilascio sul server (DR-427) | **DR-462**: A, 90 giorni |
| **D350** | Contenuto e destinatari della notifica email (parere 11, A.6) | **DR-463**: A, testo fisso, una casella operativa |
| **D351** | Chi riceve `submissions.read` (parere 11, DR-310) | **DR-464**: B, ruolo «amministrazione»; difforme dal parere, rischio accettato |
| **D352** | Testi A.1 e A.2 (informativa e avviso nel modulo) | **DR-466**: A, avvisi A.2 e A.4, nessuna casella, informativa nel CMS |
| **D353** | Nomi degli oggetti nel registro (parere 3c, DR-315) | **DR-467**: B, media solo con identificativo |
| D354 | PayPal (parere 7d) | chiusa con un fatto: l'indirizzo porta solo titolo del modulo e importo (`payment.ts`), `Referrer-Policy` `strict-origin-when-cross-origin`; resta l'avviso A.4 dentro D352 |
| **D355** | Scelta dell'avviso per modulo | **DR-468**: B, campo «Tipo di avviso» (iscrizione, adesione, contatto) precompilato dall'import |
| **D356** | «Canale dedicato» nel testo del contatto | **DR-469**: C, frase tolta; difforme da A.2, rischio accettato |
| **D357** | Posizione dell'avviso PayPal | **DR-470**: A, sopra «Vai al pagamento» nella conferma |

## 5. Dipendenze nuove

| Dipendenza | Perché | Alternativa |
|---|---|---|
| `nodemailer` (manutenuta, nessuna dipendenza transitiva) nell'API | invio SMTP con TLS verso Aruba (DR-301) | un client SMTP scritto a mano: sconsigliato |

## 6. Esiti del parere MI-06 nella wave

| Domanda | Attuazione nella W6 | Stato |
|---|---|---|
| 1 basi giuridiche, campi superflui | notifica minima (T5); campi dei moduli: elenco per il Centro | da fare |
| 3a compilazioni e digest | T6 secondo DR-461 | codice fatto, difforme con rischio accettato |
| 3c registro | T6 secondo DR-465; media senza nome (DR-467) | codice fatto |
| 5a, 5b informativa e avviso | T7 secondo DR-466 | da fare |
| 7c accordo con Aruba | HO-078 al Centro prima dell'invio reale | handoff scritto |
| 7d PayPal | nessun dato dei moduli nell'indirizzo (verificato il 2026-12-10); avviso A.4 con D352 | fatto |
| 11 lettura e notifiche | T2…T5 secondo DR-463 e DR-464 | codice fatto, lettura difforme con rischio accettato |
| 12 MFA sulla casella | HO-078 al Centro | handoff scritto |
| 13 notifiche spente durante il delta | W7: invio spento per default (T5) | coperto da W6-2 |
| 2, 4, 6, 8, 9, 10 | fuori dal codice della W6 (W7, Centro, documenti) | rimandati con motivo |

## 7. Conferme richieste durante la wave

Ogni commit e push; ogni rilascio sullo staging; il primo invio di prova; l'installazione dello
script dell'agente versione 8; ogni cancellazione di dati di prova sullo staging. Una conferma
vale per quella azione e non si eredita.
