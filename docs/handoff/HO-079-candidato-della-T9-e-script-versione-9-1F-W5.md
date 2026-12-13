# HO-079 — Candidato della T9 e script dell'agente versione 9 (Fase 1F, W5, T9)

**Stato:** ✅ chiuso 2026-12-13: staging e produzione su `0850225` e verificati, script versione 9 installato. I due rilasci (§3) sono **deploy**: ciascuno
richiede una conferma in chat. L'installazione dello script (§5) è la tua approvazione dei nuovi
comandi (DR-472).

**Scopo:** passi 3 e 4 della procedura `docs/deploy/prova-di-ripristino-T9-1F-W5.md`.

- Rilasciare sullo staging e poi sulla produzione non pubblicata il candidato nuovo da `main`, con
  il codice della W6 e la posta spenta (DR-473), **senza migrazioni**: lo schema arriva con i
  ripristini della T9.
- Installare lo script dell'agente versione 9, con i comandi `ripristino`, `riferimento`,
  `prova` e `chiavi pubblica`.

**Dove si lavora:** **[agente]** dal PC con `gh`; **[server]** in `bash`, come `gestore`;
**[PC]** in PowerShell, dalla radice del repository.

**Tempo:** 30 minuti.

> **AVVERTENZA:** Non inviare all'agente valori dei file d'ambiente o righe del registro del
> rilascio. I comandi di questo documento stampano solo stati, codici e conteggi.

## 1. Fatti già verificati

- Candidato: `08502254226fc0e6ab508d47bfedf7fdc32b0760` (commit `0850225`). La CI 48822845704 è
  verde, cinque immagini comprese.
- Staging e produzione girano oggi con `41fa537…`, rilasciato senza migrazioni (HO-070, HO-072):
  i due database non hanno tabelle dell'applicazione.
- Lo staging ha le righe della posta con `MAIL_ENABLED=false` (HO-077). La produzione non ha
  righe della posta, quindi la notifica resta spenta (valore predefinito `false`).
- Il nome della produzione nell'ingresso è vuoto: nessun visitatore la raggiunge.
- Sul server lo script dell'agente è alla versione 7. La versione 8 non è mai stata installata:
  la versione 9 la comprende.

## 2. Riepilogo per la conferma

| | Staging | Produzione |
|---|---|---|
| Comando | `gh workflow run rilascio.yml --ref main -f ambiente=staging -f hash=08502254226fc0e6ab508d47bfedf7fdc32b0760 -f migrazioni=false` | lo stesso con `-f ambiente=production` |
| File coinvolti | `/opt/amoris/rilasci/staging/` (cartella dell'hash e `corrente`) | `/opt/amoris/rilasci/production/` |
| Impatto | contenitori `amoris-staging-*` ricreati con le immagini nuove; volumi intatti; breve interruzione dello staging | contenitori `amoris-production-*` ricreati; volumi intatti; nessun visitatore coinvolto |
| Backup | nessun dato da salvare: database senza tabelle dell'applicazione (§4.4) | come lo staging; il backup notturno resta attivo |
| Ritorno indietro | §6: rilascio di `41fa537…` con lo stesso workflow | come lo staging |
| Verifica | §4 | §4 |

Per confermare scrivi in chat, una frase per ambiente, la produzione solo dopo il §4 dello staging:

- «Confermo il rilascio del candidato della T9 sullo staging»
- «Confermo il rilascio del candidato della T9 sulla produzione»

## 3. [agente] Rilasci

1. Dopo la prima conferma l'agente avvia il workflow per lo staging e ne segue l'esito.
2. Tu esegui il §4 con `A=staging` e mandi l'esito.
3. Dopo la seconda conferma l'agente avvia il workflow per la produzione.
4. Tu esegui il §4 con `A=production`.

**Esito atteso:** due lavori verdi.

## 4. [server] Verifiche, per ciascun ambiente

1. Comando del Compose (README §3):

   ```bash
   A=staging   # poi A=production
   R=$(sudo readlink -f /opt/amoris/rilasci/$A/corrente)
   C="sudo docker compose -f $R/infra/deploy/compose.yml --env-file /opt/amoris/segreti/$A.env --env-file $R/rilascio.env"
   basename "$R"
   ```

   **Esito atteso:** `08502254226fc0e6ab508d47bfedf7fdc32b0760`.

2. Servizi e lavori d'avvio:

   ```bash
   $C ps --format '{{.Service}} {{.State}} {{.Health}}'
   $C ps -a --format '{{.Service}} {{.State}} {{.ExitCode}}' db-init objects-init
   ```

   **Esito atteso:** sette servizi `running healthy`; `db-init exited 0`, `objects-init exited 0`.

3. Salute dell'API dall'interno:

   ```bash
   $C exec api node -e "fetch('http://127.0.0.1:3002/health/ready').then((r) => { console.log(r.status); process.exit(r.ok ? 0 : 1); })"
   ```

   **Esito atteso:** `200`.

4. Il database non ha tabelle dell'applicazione. Il ripristino della T9 rifiuta un database
   con tabelle:

   ```bash
   $C exec -T db sh -c 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -At' <<'SQL'
   select count(*) from pg_tables where schemaname not in ('pg_catalog', 'information_schema');
   SQL
   ```

   **Esito atteso:** `0`.

5. Registro del rilascio:

   ```bash
   sudo bash -c "f=\$(ls -t /opt/amoris/rilasci/$A/registri/*.log | head -n 1); basename \"\$f\"; grep -c 'pool overlaps' \"\$f\""
   ```

   **Esito atteso:** il nome del registro, poi `0`.

## 5. [PC] Installazione dello script versione 9

Solo dopo il §4 della produzione. È il comando di HO-076 §8; `<IPv4>` è l'indirizzo del server
che conosci tu:

```powershell
git pull
scp -i "$env:USERPROFILE\.ssh\amoris_vps" infra/deploy/agente/amoris-agente.sh infra/deploy/agente/amoris-askpass.sh gestore@<IPv4>:/tmp/
ssh -i "$env:USERPROFILE\.ssh\amoris_vps" -t gestore@<IPv4> "grep -c $'\r' /tmp/amoris-agente.sh /tmp/amoris-askpass.sh; sudo install -o root -g root -m 0755 /tmp/amoris-agente.sh /opt/amoris/agente/amoris-agente && sudo install -o root -g root -m 0755 /tmp/amoris-askpass.sh /opt/amoris/agente/amoris-askpass && rm /tmp/amoris-agente.sh /tmp/amoris-askpass.sh"
ssh amoris-agente versione
```

**Esito atteso:** due righe `:0` (nessun ritorno a capo di Windows), poi la versione `9`.

Con la versione 9 installata, l'agente esegue il resto della T9. Ogni comando che scrive sul server
richiede comunque una conferma in chat.

## 6. Ritorno indietro

Rilascio di `41fa537b49951c7b63ba024ac0ba6cd8a85a7673` con lo stesso workflow e `migrazioni=false`,
ambiente per ambiente, dopo una conferma in chat. Per lo script: reinstallazione della versione 7
da `git show 9f8f32b:infra/deploy/agente/amoris-agente.sh`, salvata in un file e copiata con il comando del §5.

## 7. Che cosa fare se qualcosa non va

| Sintomo | Causa probabile | Cosa fare |
|---|---|---|
| Il workflow dice che mancano le immagini | l'hash non è quello del §1 | l'agente ricontrolla l'hash e la CI 48822845704 |
| `"fase":"configurazione"` | manca una chiave obbligatoria nel file d'ambiente | `sudo tail -n 5` del registro; riporta **solo** il nome della chiave |
| `"fase":"avvio"` | un servizio non diventa `healthy` | §4.2; riassumi la riga d'errore del registro, senza incollarla |
| §4.4 maggiore di `0` | il database ha già tabelle | fermati: lo svuotamento richiede una decisione e un handoff a parte |
| §5 con `:1` | lo script ha ritorni a capo di Windows | non installare; l'agente controlla `.gitattributes` |
| `versione` stampa ancora `7` | `install` non è andato a buon fine | ripeti il §5 e riporta l'errore |

## 8. Come segnalare il completamento

Scrivi all'agente, **e salva** il messaggio. Lo staging prima della conferma della produzione:

```text
HO-079 <staging | production>.
Data: <data>
§4.1 hash: <uscita>
§4.2 servizi: <righe>; db-init: <codice>; objects-init: <codice>
§4.3 health/ready: <codice>
§4.4 tabelle: <numero>
§4.5 registro: <nome>; pool overlaps: <numero>
```

Dopo il §5:

```text
HO-079 script: righe ":0" <sì/no>; versione <numero>.
```

## 9. Esito

2026-12-12: rilascio sullo staging confermato in chat ed eseguito dall'agente, run 48901933346 verde. In attesa: §4 dello staging, poi la conferma della produzione.

2026-12-13: §4 dello staging superato — hash `0850225`, sette servizi running healthy, `db-init` e
`objects-init` exited 0, health/ready 200, 0 tabelle, registro del rilascio con pool overlaps 0.
Il §4 della produzione mostra ancora l'hash `41fa537`, con tutti i controlli in regola e 0 tabelle:
è lo stato di prima del rilascio, perché la conferma della produzione non era ancora arrivata. §5
fatto: righe `:0` sì, versione 9, confermata dall'agente con `ssh amoris-agente versione`. Resta il
rilascio sulla produzione (conferma in chat), poi di nuovo il §4 della produzione.

2026-12-13: rilascio sulla produzione confermato in chat ed eseguito dall'agente, run 49168010847
verde. In attesa: §4 della produzione.

2026-12-13: §4 della produzione superato — hash `0850225`, sette servizi running healthy, `db-init`
e `objects-init` exited 0, health/ready 200, 0 tabelle, registro del rilascio con pool overlaps 0.
HO-079 chiuso.
