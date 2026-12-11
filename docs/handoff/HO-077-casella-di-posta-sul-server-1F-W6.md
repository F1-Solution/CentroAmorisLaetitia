# HO-077 — Casella di posta delle notifiche sul server (Fase 1F, W6)

**Stato:** ✅ **eseguito** il 2026-12-11 — righe della posta nello staging, controllo `8`, invio spento.

**Scopo:** scrivere nel file dei segreti dello **staging** i valori della casella Aruba che invia
la notifica «Nuova compilazione ricevuta» (DR-301, DR-463). L'invio resta **spento**: si accende
solo alla T9, dopo la tua conferma dell'invio di prova. La produzione si configura alla W8 con lo
stesso schema.

**Dove si lavora:** pannello di Aruba della casella; server, come `gestore`.

**Tempo:** 15 minuti.

> **AVVERTENZA:** la password della casella non va in chat, nel repository, nel verbale né
> all'agente (DR-456). La scrivi solo nel file del server.

## 1. Prerequisiti

- [ ] HO-078 concluso dal Centro: accordo con Aruba verificato e secondo fattore sulla casella.
- [ ] Il Centro ha scelto la casella che **invia** e quella che **riceve** (può essere la stessa).
- [ ] Rilascio sullo staging dell'immagine con il commit `cb3796b` o successivo (T9).

## 2. [tu] Raccogli i valori dal pannello Aruba

Dal pannello della casella annota, senza scriverli in chat: server SMTP in uscita, porta con
SSL/TLS (di solito 465), nome utente (l'indirizzo completo) e password.

## 3. [server] Scrivi le righe nel file dello staging

```bash
sudo nano /opt/amoris/segreti/staging.env
```

In fondo al file le righe ci sono già, commentate (copiate da `.env.production.example`). Togli il
`#` e completa:

| Chiave | Valore |
|---|---|
| `MAIL_ENABLED` | `false` (resta spento fino alla T9) |
| `SMTP_HOST` | server SMTP del §2 |
| `SMTP_PORT` | porta del §2 |
| `SMTP_USER` | indirizzo della casella che invia |
| `SMTP_PASSWORD` | password della casella |
| `MAIL_FROM` | lo stesso indirizzo della casella che invia |
| `MAIL_TO` | casella che riceve |
| `MAIL_ALLOWED_RECIPIENTS` | la stessa casella che riceve (più caselle separate da virgole) |

Se le righe commentate non ci sono, scrivile tu con quei nomi.

## 4. [server] Controlla senza stampare valori

```bash
sudo grep -cE '^(MAIL_ENABLED=false|SMTP_HOST=.+|SMTP_PORT=[0-9]+|SMTP_USER=.+|SMTP_PASSWORD=.+|MAIL_FROM=.+|MAIL_TO=.+|MAIL_ALLOWED_RECIPIENTS=.+)$' /opt/amoris/segreti/staging.env
sudo stat -c '%U:%G %a %n' /opt/amoris/segreti/staging.env
```

**Esito atteso:** `8`; `root:deploy 640 /opt/amoris/segreti/staging.env`.

## 5. Che cosa fare se qualcosa non va

| Sintomo | Causa probabile | Cosa fare |
|---|---|---|
| Conteggio minore di 8 | riga ancora commentata, vuota o con spazi | riapri il file e correggi |
| Dopo il rilascio l'API non parte e cita `MAIL_TO` | `MAIL_TO` non è in `MAIL_ALLOWED_RECIPIENTS` | scrivi la stessa casella in tutte e due |
| Alla T9 la schermata mostra «accesso al server di posta» | utente o password sbagliati | ricontrolla nel pannello Aruba |
| Alla T9 la schermata mostra «connessione al server di posta» | host o porta sbagliati, o TLS non offerto | ricontrolla host e porta con SSL/TLS |

**Ritorno indietro:** rimetti `MAIL_ENABLED=false` o commenta le righe; l'invio si spegne al rilascio
successivo.

## 6. Come segnalare il completamento

```text
HO-077: righe della posta scritte nello staging, controllo 8, invio spento.
```

## 7. Esito

2026-12-11, segnalato dal proprietario: righe della posta scritte in `staging.env`, controllo del §4
`8`, `MAIL_ENABLED=false`. Nessun valore è passato all'agente. La posta si accende solo nella T9 della
W6, con il candidato di DR-473.
