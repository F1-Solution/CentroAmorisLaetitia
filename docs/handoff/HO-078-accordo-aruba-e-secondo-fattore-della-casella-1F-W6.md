# HO-078 — Accordo con Aruba e secondo fattore sulla casella (Fase 1F, W6)

**Stato:** ✅ **eseguito**, segnalato il 2026-12-11 — accordo art. 28 verificato l’11-12-2026, secondo fattore attivo sulla casella.

**Scopo:** chiudere due punti del parere MI-06 sulla notifica email:

- **7c:** la casella di Aruba riceve la notifica delle compilazioni. Serve verificare che le
  condizioni del servizio contengano l'accordo sul trattamento dei dati (art. 28 GDPR) e che il
  Centro lo abbia accettato;
- **12:** secondo fattore (MFA) attivo sulla casella, perché chi vi accede vede che sono arrivate
  richieste.

**Chi:** il Centro, con chi segue la privacy. Il manutentore non decide né firma (DR-450).

**Tempo:** 30 minuti, più eventuali tempi di Aruba.

> Questo documento non dichiara conformità al GDPR: la valutazione resta al Centro e a chi segue la
> privacy.

## 1. Prerequisiti

- [ ] Accesso all'area clienti di Aruba del Centro.
- [ ] Casella che riceverà le notifiche scelta (vedi HO-077 §1).

## 2. [Centro] Accordo sul trattamento dei dati (parere 7c)

1. Nell'area clienti di Aruba cerca le condizioni del servizio di posta e l'accordo o la nomina
   a responsabile del trattamento (art. 28).
2. Verifica che risulti accettato per il contratto della casella. Se va accettato o firmato,
   fallo secondo la procedura di Aruba.
3. Conserva la copia nell'archivio del Centro, **non** nel repository.

## 3. [Centro] Secondo fattore sulla casella (parere 12)

1. Nel pannello della casella attiva la verifica in due passaggi (app di autenticazione o SMS).
2. Esci e rientra: deve chiederti il secondo fattore.
3. Conserva i codici di recupero insieme alle altre credenziali del Centro, non in chat.

## 4. Che cosa fare se qualcosa non va

| Sintomo | Cosa fare |
|---|---|
| L'accordo non si trova | chiedi ad Aruba tramite assistenza il documento art. 28 del servizio di posta |
| La casella non offre il secondo fattore | segnalalo: si valuta con chi segue la privacy se usare un'altra casella prima di accendere la posta |

## 5. Come segnalare il completamento

```text
HO-078: accordo art. 28 con Aruba verificato il <data>; secondo fattore attivo sulla casella.
```

## 6. Esito

Segnalato il 2026-12-11: accordo art. 28 con Aruba verificato, secondo fattore attivo sulla casella.
La data della verifica dell'accordo, comunicata a parte lo stesso giorno, è l'**11-12-2026**.
