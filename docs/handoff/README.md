# Handoff — istruzioni operative per il proprietario

Ogni volta che serve un'azione **tua**, qui trovi un documento con istruzioni passo
passo: prerequisiti, comandi esatti, esito atteso, cosa fare se fallisce, come
segnalare il completamento.

Convenzione: `HO-<numero>-<argomento>.md`.

| # | Documento | Fase | Stato |
|---|---|---|---|
| HO-001 | [Istanza WordPress di riferimento](HO-001-istanza-riferimento-wordpress.md) | 1A → 1E | ✅ **chiuso** — opzione A approvata, istanza costruita e validata |
| HO-002 | [Versione PHP del server di produzione](HO-002-versione-php-produzione.md) | 1B | ✅ **chiuso** — PHP 7.4.33, MySQL 5.6.51, registrato in DR-037 |
| HO-003 | [Rimozione della pagina `phpinfo()` dalla produzione](HO-003-rimozione-phpinfo-produzione.md) | 1B | ✅ **risposto** — l'utente sceglie la protezione con password (DR-042). Prosegue in HO-005 |
| HO-004 | [Scelta del design dell'area amministrativa](HO-004-scelta-ui-ux-area-amministrativa.md) | 1B | ✅ **chiuso** 2026-09-15 — DR-044…DR-048 |
| HO-005 | [Protezione con password della pagina di diagnostica](HO-005-protezione-con-password-della-pagina-di-diagnostica.md) | 1C | ✅ **chiuso** 2026-09-15 — DR-049 |
| HO-006 | [Prova a mano delle schermate della `1D-W9`](HO-006-prova-a-mano-delle-schermate-della-1D-W9.md) | 1D | ✅ **chiuso** 2026-12-06 senza esecuzione — assorbito nel collaudo della `1G-W8` (DR-226): le sue sei prove sono distribuite in HO-040 e HO-049 (media), HO-041 (menu), HO-042 (SEO), HO-043 (redirect), HO-051 (impostazioni) |
| HO-007 | [Eseguire a mano le suite della `1D-W10`](HO-007-eseguire-le-suite-della-1D-W10.md) | 1D | ✅ **chiuso** 2026-09-30 — tutti i test passati |
| HO-008 | [Conferma dell'import reale in locale](HO-008-conferma-import-reale-1D-W11.md) | 1D | ✅ **chiuso** 2026-10-04 — `apply` due volte, esito `success`; `import-completeness-report.md` |
| HO-009 | [Entrare nell'area amministrativa locale](HO-009-entrare-nell-area-amministrativa-locale.md) | 1D | ✅ **chiuso** 2026-10-09 — l'utente è entrato nell'area amministrativa locale |
| HO-010 | [Prova a vista del trascinamento](HO-010-prova-a-vista-del-trascinamento.md) | 1D | ✅ **chiuso** 2026-10-07 — resa approvata dall'utente |
| HO-011 | [Riavviare Docker per l'audit 1D-W12](HO-011-riavviare-docker-per-l-audit-1D-W12.md) | 1D | ✅ **chiuso** 2026-10-09 — Docker risponde; il comando del passo 4 era sbagliato ed è corretto |
| HO-012 | [Passare il volume di sviluppo alle immagini Chainguard](HO-012-passare-il-volume-di-sviluppo-alle-immagini-chainguard.md) | 1D | ✅ **chiuso** 2026-10-09 — server Chainguard sano, 1477 + 4 oggetti, anonimo 403 |
| HO-013 | [Conferma della riesecuzione dell'import](HO-013-conferma-riesecuzione-import-1E-W5.md) | 1E | ✅ **chiuso** 2026-10-13 — confermato (round 35), import eseguito, esito `success` |
| HO-014 | [Liberare memoria per la ricattura](HO-014-liberare-memoria-per-la-ricattura-1E-W6.md) | 1E | ✅ **chiuso** 2026-10-13 — 9,3 GB liberi (round 35), ricattura integrale fatta |
| HO-015 | [Approvazione di maschere e difformità](HO-015-approvazione-maschere-e-difformita-1E-W6.md) | 1E | ✅ fatto il 2026-10-13: 5 voci approvate (DR-124…128) |
| HO-016 | [UAT di parità visiva](HO-016-uat-di-parita-1E-W8.md) | 1E | ✅ fatto il 2026-10-18: UAT approvata (DR-210); compilazione di prova cancellata il 2026-10-19 |
| HO-017 | [Distruzione dell'istanza di riferimento](HO-017-distruzione-istanza-di-riferimento.md) | 1E → 1F | ✅ **fatto** il 2026-11-02 — contenitori, volumi e immagine tolti (DR-349) |
| HO-018 | [Conferma della riesecuzione dell'import (famiglie A–D)](HO-018-conferma-riesecuzione-import-1E-W6.md) | 1E | ✅ fatto il 2026-10-13: import `success`, esito in §7 |
| HO-019 | [Migrazione e import in locale (famiglie G, D58, D59)](HO-019-migrazione-e-import-1E-W6.md) | 1E | ✅ fatto il 2026-10-14: migrazione 0003, import `success` |
| HO-020 | [Migrazione e import in locale (ricerca E3)](HO-020-migrazione-e-import-ricerca-1E-W6.md) | 1E | ✅ fatto il 2026-10-14: migrazione 0004, import `success`, esito in `docs/qa/confronto/ricerca-E3.md` |
| HO-021 | [Migrazione e import in locale (spaziatura D69, testo D66)](HO-021-migrazione-e-import-spaziatura-1E-W6.md) | 1E | ✅ fatto il 2026-10-16: migrazione 0005, import `success`, `/chi-siamo/` con spaziatura 3 |
| HO-022 | [Import in locale (tipografia D70)](HO-022-import-tipografia-1E-W6.md) | 1E | ✅ fatto il 2026-10-16: import `success`, tipografia da 1.258 a 67 scarti |
| HO-023 | [Migrazione 0006 e import in locale (famiglie dopo DR-154)](HO-023-migrazione-e-import-famiglie-1E-W6.md) | 1E | ✅ fatto il 2026-10-16: migrazione 0006, import `success` 57/47/4, `summary_source` 108/108 |
| HO-024 | [Cancellazione delle compilazioni sintetiche](HO-024-cancellazione-compilazioni-sintetiche-1E-W7.md) | 1E | ✅ fatto il 2026-10-18: 2 compilazioni sintetiche cancellate, 425 importate invariate |
| HO-025 | [Migrazione 0007 e import in locale](HO-025-migrazione-0007-e-import-1E-W7.md) | 1E | ✅ fatto il 2026-10-18: migrazione 0007, import `success` |
| HO-026 | [Scritture locali dell'audit](HO-026-scritture-dell-audit-1E-W7.md) | 1E | ✅ fatto il 2026-10-18: 1E-19 e voce 4 dei form (24/24), compilazioni sintetiche cancellate |
| HO-027 | [Ripristino della description e 1E-19](HO-027-ripristino-description-e-1E-19-1E-W7.md) | 1E | ✅ fatto il 2026-10-18 (DR-199, DR-200) |
| HO-028 | [Home senza titolo e confronto di 1E-19](HO-028-home-senza-titolo-e-confronto-1E-19-1E-W7.md) | 1E | ✅ fatto il 2026-10-18 (DR-201, DR-202), 1E-19 4/4 |
| HO-029 | [Ultime difformità dell'audit](HO-029-ultime-difformita-dell-audit-1E-W7.md) | 1E | ✅ fatto il 2026-10-18 (DR-204, DR-205) |
| HO-030 | [Migrazione `0008` e primo account di amministrazione](HO-030-migrazione-0008-1G-W1.md) | 1G | ✅ migrazione eseguita il 2026-10-20 (copia `amoris-prima-HO-030-2026-10-20.dump`); account di amministrazione creato dall'utente (§3) |
| HO-031 | [Prove dell'anteprima e di 1E-19 sui contenuti veri](HO-031-prove-anteprima-e-1E-19-1G-W5.md) | 1G | ✅ fatto il 2026-10-26 con §3-bis (account sintetico `qa-1g-w5@locale.invalid`): anteprima 106/106 identici, 1E-19 4/4 |
| HO-032 | [Installare `qpdf` sulla macchina di sviluppo](HO-032-installare-qpdf-1G-W6.md) | 1G | ✅ fatto il 2026-10-26: `qpdf` 12.4.2 in `C:\Program Files\qpdf 12.4.2\bin`, fuori dal `PATH` di sistema; le prove lo trovano con `QPDF_PATH` |
| HO-033 | [Migrazione `0009` sul database di sviluppo](HO-033-migrazione-0009-1G-W6.md) | 1G | ✅ fatto il 2026-10-26: migrazione `0009` (copia `amoris-prima-HO-033-2026-10-26.dump`), esito nel §6 |
| HO-034 | [Ambiente di collaudo](HO-034-ambiente-di-collaudo-1G-W7.md) | 1G | ✅ fatto il 2026-10-27 (account verificati in sola lettura); ripristinato il 2026-10-27 sul commit `e61d20b` per la `1G-W8`: account sintetici da ricreare (§4.3) |
| HO-035 | [1E-19 e anteprima sul collaudo](HO-035-prove-sul-collaudo-1G-W7.md) | 1G | ✅ fatto il 2026-10-27: anteprima 106/106 identici, 1E-19 4/4 |
| HO-036 | [Compito 1G-1 — creare una pagina, pubblicarla, metterla nel menu](HO-036-creare-pagina-e-menu-1G-W8.md) | 1G | ✅ fatto il 2026-10-27: riuscito con difficoltà, 2 minuti; difetti W8-01, W8-03, W8-04, W8-05 (`docs/qa/collaudo-1G-W8.md`) |
| HO-037 | [Compito 1G-2 — testo e immagine di una pagina Gutenberg](HO-037-testo-e-immagine-gutenberg-1G-W8.md) | 1G | ✅ fatto il 2026-10-28: riuscito; immagine aggiunta invece che sostituita (W8-06); prove accessorie da riportare allo stato iniziale |
| HO-038 | [Compito 1G-3 — testo e immagine di una pagina Divi convertita](HO-038-testo-e-immagine-divi-1G-W8.md) | 1G | ✅ fatto il 2026-10-28 dall'utente: riuscito; andata e ritorno riuscita (W8-07: confronto dell'handoff troppo severo) |
| HO-039 | [Compito 1G-4 — contenuto con un blocco di riserva](HO-039-blocco-di-riserva-1G-W8.md) | 1G | ✅ eseguito dall'agente il 2026-10-28 (DR-290): riuscito (`docs/qa/collaudo-1G-W8.md`) |
| HO-040 | [Compito 1G-5 — sostituire un'immagine e il testo alternativo](HO-040-sostituire-immagine-1G-W8.md) | 1G | ✅ eseguito dall'agente il 2026-10-28 (DR-290): riuscito con difficoltà (`docs/qa/collaudo-1G-W8.md`) |
| HO-041 | [Compito 1G-6 — cambiare l'ordine di due voci del menu](HO-041-ordine-del-menu-1G-W8.md) | 1G | ✅ eseguito dall'agente il 2026-10-28 (DR-290): riuscito (`docs/qa/collaudo-1G-W8.md`) |
| HO-042 | [Compito 1G-7 — titolo SEO e suo effetto](HO-042-titolo-seo-1G-W8.md) | 1G | ✅ eseguito dall'agente il 2026-10-28 (DR-290): riuscito (`docs/qa/collaudo-1G-W8.md`) |
| HO-043 | [Compito 1G-8 — creare un redirect](HO-043-redirect-1G-W8.md) | 1G | ✅ eseguito dall'agente il 2026-10-28 (DR-290): riuscito con difficoltà (`docs/qa/collaudo-1G-W8.md`) |
| HO-044 | [Compito 1G-9 — chi ha modificato un contenuto e quando](HO-044-chi-ha-modificato-1G-W8.md) | 1G | ✅ eseguito dall'agente il 2026-10-28 (DR-290): riuscito (`docs/qa/collaudo-1G-W8.md`) |
| HO-045 | [Compito 1G-10 — la pagina pubblica corrisponde all'anteprima](HO-045-anteprima-e-sito-1G-W8.md) | 1G | ✅ eseguito dall'agente il 2026-10-28 (DR-290): riuscito con difficoltà (`docs/qa/collaudo-1G-W8.md`) |
| HO-046 | [Compito 1G-11 — indirizzo e pagina genitore](HO-046-indirizzo-e-genitore-1G-W8.md) | 1G | ✅ eseguito dall'agente il 2026-10-28 (DR-290): riuscito (`docs/qa/collaudo-1G-W8.md`) |
| HO-047 | [Compito 1G-12 — estratto, immagine in evidenza e categorie](HO-047-notizie-e-categorie-1G-W8.md) | 1G | ✅ eseguito dall'agente il 2026-10-28 (DR-290): riuscito (`docs/qa/collaudo-1G-W8.md`) |
| HO-048 | [Compito 1G-13 — eliminare un contenuto](HO-048-eliminare-contenuti-1G-W8.md) | 1G | ✅ eseguito dall'agente il 2026-10-28 (DR-290): riuscito con difficoltà (`docs/qa/collaudo-1G-W8.md`) |
| HO-049 | [Compito 1G-14 — file non ammessi rifiutati in italiano](HO-049-file-rifiutati-1G-W8.md) | 1G | ✅ eseguito dall'agente il 2026-10-28 (DR-290): riuscito (`docs/qa/collaudo-1G-W8.md`) |
| HO-050 | [Compito 1G-15 — documento scaricabile e carosello](HO-050-documenti-e-caroselli-1G-W8.md) | 1G | ✅ eseguito dall'agente il 2026-10-28 (DR-290): riuscito (`docs/qa/collaudo-1G-W8.md`) |
| HO-051 | [Compito 1G-16 — account, password e impostazioni del sito](HO-051-account-e-impostazioni-1G-W8.md) | 1G | ✅ eseguito dall'agente il 2026-10-28 (DR-290): riuscito con difficoltà (parte C) (`docs/qa/collaudo-1G-W8.md`) |
| HO-052 | [Compito 1G-17 — accessi negati alla redazione](HO-052-accessi-negati-alla-redazione-1G-W8.md) | 1G | ✅ eseguito dall'agente il 2026-10-28 (DR-290): riuscito (`docs/qa/collaudo-1G-W8.md`) |
| HO-053 | [Liberare memoria per la cattura integrale](HO-053-liberare-memoria-per-la-cattura-1G-W7.md) | 1G | ✅ **chiuso** 2026-12-06 senza esecuzione — superato: la `1G` è approvata e la cattura non serve più |
| HO-054 | [Incarico della verifica privacy e legale (MI-06)](HO-054-incarico-verifica-privacy-MI-06.md) | 1F | ✅ **parere ricevuto** il 2026-12-06 (`docs/legal/MI-06-risposte-operative-HO-054.md`, DR-449); decisioni DR-450–DR-453; altre regole e azioni del Centro nei round successivi |
| HO-055 | [Liberare memoria per la cattura integrale della `1G-W9`](HO-055-liberare-memoria-per-la-cattura-1G-W9.md) | 1G | ✅ **chiuso** 2026-12-06 senza esecuzione — superato: la `1G` è approvata e la cattura non serve più |
| HO-056 | [Acquisto del server Aruba Cloud VPS O4A8](HO-056-acquisto-server-aruba-1F.md) | 1F | ✅ **eseguito** 2026-11-14 — data center `CZ-1` invece che in Italia (DR-334): difformità aperta, D329 |
| HO-057 | [Liberare disco e riavviare Docker per le immagini](HO-057-liberare-disco-per-le-immagini-1F-W2.md) | 1F | ✅ **chiuso** 2026-11-05 — 122 GB liberi; snapshot di `node` troncato riparato |
| HO-058 | [Acquisto della Storage Box Hetzner BX11](HO-058-acquisto-storage-box-hetzner-1F.md) | 1F | ✅ **eseguito** 2026-11-16 — Falkenstein, DPA concluso; revisione per DR-438 assorbita da HO-059 (2026-12-06) |
| HO-059 | [Sotto-account, istantanee e chiavi dei backup](HO-059-chiavi-dei-backup-1F-W5.md) | 1F | ✅ **eseguito** 2026-12-10 — §4–§8 dall'agente (confine delle istantanee ok, repository creato), §9–§10 dal manutentore (due copie cifrate, consegna al Centro, `check` con la copia del Centro ok) — riscritto il 2026-12-06 per DR-456 e DR-457: §4–§8 li esegue l'agente (API Hetzner e script versione 2); a te gestore di password, due copie cifrate e consegna al Centro (DR-380) |
| HO-060 | [Approvazione scritta del rischio residuo di DR-385](HO-060-approvazione-rischio-DR-385-1F-W4.md) | 1F | ✅ **chiuso** 2026-11-08 — approvato dal legale rappresentante (DR-394); originale fuori da Git |
| HO-061 | [Azioni sul server nate dalla security review](HO-061-azioni-sul-server-dalla-security-review-1F-W5.md) | 1F | ✅ **§5–§7 eseguiti** 2026-12-10 — pulizia saltata finché manca lo schema (DR-460); li esegue l'agente (DR-456): controllo di `db-init`, firewall di `backup-out`, timer della pulizia |
| HO-062 | [Indurimento e impianto del server](HO-062-indurimento-e-impianto-del-server-1F-W5.md) | 1F | ✅ **eseguito** 2026-11-21, con riserve — regola `OpenSSH` di `ufw` e controlli mancanti in HO-066; ingresso con Caddy 2.11.7 (D330) |
| HO-063 | [Record DNS dello staging e certificato di prova](HO-063-dns-dello-staging-1F-W5.md) | 1F | ✅ **eseguito** 2026-12-05 — un record A, certificato di prova ottenuto, HTTP 308 e HTTPS 502 |
| HO-064 | [GitHub per il rilascio](HO-064-github-per-il-rilascio-1F-W5.md) | 1F | ✅ **eseguito** 2026-12-05 con HO-069 — chiave nuova, segreto, variabili e `sha_pinning_required` presenti |
| HO-065 | [Riavvio di Docker Desktop sulla postazione di sviluppo](HO-065-riavvio-docker-desktop-1F-W5.md) | 1F | superato — Docker Desktop di nuovo in uso dalla T5c (e2e e prove del 2026-11-22) |
| HO-066 | [Correzione del firewall e controlli mancanti di HO-062](HO-066-correzione-firewall-e-controlli-1F-W5.md) | 1F | ✅ **eseguito** 2026-11-21 — regola `OpenSSH` tolta; seguito in HO-067 |
| HO-067 | [Segreti mancanti e aggiornamento di `cloud-init`](HO-067-segreti-mancanti-e-cloud-init-1F-W5.md) | 1F | ✅ **eseguito** — esiti del 2026-12-05 confermati da HO-069 §4 |
| HO-068 | [Caddy 2.11.9 sull'ingresso del server](HO-068-caddy-2119-sull-ingresso-1F-W5.md) | 1F | ✅ **eseguito** 2026-12-04 — ingresso con Caddy 2.11.9, impronta del file uguale a `41fa537` |
| HO-069 | [Ricontrollo di HO-067 e completamento di HO-064](HO-069-ricontrollo-ho064-ho067-1F-W5.md) | 1F | ✅ **eseguito** 2026-12-05 — HO-067 confermato, HO-064 completato |
| HO-070 | [Primo rilascio sullo staging e certificato vero](HO-070-primo-rilascio-staging-1F-W5.md) | 1F | ✅ **eseguito** 2026-12-05 — staging con il candidato `41fa537`, servizi healthy, certificato vero di Let's Encrypt |
| HO-071 | [Chiave di rilascio rifatta con caricamento esatto](HO-071-chiave-di-rilascio-rifatta-1F-W5.md) | 1F | ✅ **eseguito** 2026-12-05 — impronte uguali, segreto caricato con `cmd`; rilascio ripetuto verde |
| HO-072 | [Rilascio della produzione non pubblicata](HO-072-rilascio-produzione-non-pubblicata-1F-W5.md) | 1F | ✅ eseguito il 2026-12-05: run 47525344694 verde, 7 servizi healthy, nome della produzione vuoto, disponibili 6566 MB su 7941 |
| HO-073 | [Dati reali fuori dallo sviluppo, parte 1: isolamento](HO-073-dati-reali-fuori-dallo-sviluppo-DR-450.md) | 1F | ✅ **chiuso** il 2026-12-11 — archivio cifrato controllato, cartelle e 40 volumi cancellati, restano 11 volumi di altri progetti; §7.4 non serve, SSD con BitLocker (DR-450) |
| HO-075 | [Timer del backup, rotazione e istantanee](HO-075-timer-del-backup-e-istantanee-1F-W5.md) | 1F | ✅ **chiuso** 2026-12-10/11 — istantanee ok, primo backup e `check` ok, timer installati, backup notturno dell'11 ok e nuova istantanea automatica; token revocato il 2026-12-11 — esegue l'agente (DR-456); rotazione 7/4 (DR-455); token di sola lettura (DR-457) |
| HO-076 | [Account `agente` sul server](HO-076-account-agente-sul-server-DR-456.md) | 1F | ✅ **eseguito** il 2026-12-09 — account `agente` attivo, script versione 2 e helper installati; `sudo -l` limitato allo script; comando rifiutato con codice 64 (DR-456) |
| HO-077 | [Casella di posta delle notifiche sul server](HO-077-casella-di-posta-sul-server-1F-W6.md) | 1F | ✅ **eseguito** il 2026-12-11 — valori SMTP nello staging, controllo 8, invio spento (DR-301, DR-463) |
| HO-078 | [Accordo con Aruba e secondo fattore sulla casella](HO-078-accordo-aruba-e-secondo-fattore-della-casella-1F-W6.md) | 1F | ✅ **eseguito**, segnalato il 2026-12-11 — accordo art. 28 verificato l’11-12-2026, secondo fattore attivo — parere MI-06 7c e 12 |
| HO-079 | [Candidato della T9 e script dell'agente versione 9](HO-079-candidato-della-T9-e-script-versione-9-1F-W5.md) | 1F | 🔄 staging verificato e versione 9 installata il 13-12-2026; resta la produzione — rilascio di `0850225` sullo staging e poi sulla produzione senza migrazioni, installazione della versione 9 (DR-472, DR-473) |
| HO-080 | [Sotto-account di prova della T9](HO-080-sotto-account-di-prova-della-T9-1F-W5.md) | 1F | ⏳ **da eseguire** dopo HO-079 — token temporaneo, sotto-account `amoris-prova-t9`, chiavi; cancellazione a fine T9 (DR-457, DR-474) |

## Chiuse nel Round 3 del 2026-09-14

MI-01, MI-02, MI-03 e MI-10 sono state decise dall'utente e registrate come DR-032,
DR-033, DR-037 e DR-034. Non diventano handoff.

## Azioni previste più avanti

Non ancora aperte come handoff: lo diventeranno quando la fase le rende attuali.
L'elenco completo è in [`../migration/missing-inputs.md`](../migration/missing-inputs.md).

| Input | Fase | Natura |
|---|---|---|
| MI-04 — provider, dominio, costi | 1F | decisione con costi reali |
| MI-05 — restrizione e rotazione della chiave Google Maps | 1F | azione sull'account Google |
| MI-06 — verifica privacy e legale | 1F | validazione professionale |
| MI-07 — backup aggiornato per il delta finale | 1F | azione operativa |

## Come segnalare il completamento

Nel prompt successivo scrivi `HO-<numero>: fatto` più eventuali note o errori.
Se un passo fallisce, incolla il messaggio d'errore: non serve che lo interpreti tu.
