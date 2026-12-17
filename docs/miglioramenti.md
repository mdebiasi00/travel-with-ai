# Analisi dei miglioramenti (versione 0.2.0, 17/12/2026)

Basata sul codice, sui controlli ECC e sulla prova con dati veri (`npm run live-check`: 7 verifiche su 7 superate).

## Priorità alta

| # | Problema | Perché conta | Proposta |
|---|---|---|---|
| 1 | La conversione dei risultati delle fonti (Kiwi, Skiplagged, Ferryhopper) nel formato `Journey` la fa il modello | È il punto più fragile: un campo letto male cambia prezzo, orario o stress | Ora che i formati reali sono noti (`sources-mapping.md`), tool deterministici di importazione per ogni fonte, oppure il server aggregatore (ADR 0001, alternativa B) |
| 2 | Nessuna prova automatica del comportamento di Claude con il plugin | I test coprono il server, non le skill | 15-20 richieste tipo con `ecc:eval-harness`: prezzi con fonte, nessuna stima, link presenti, rischi segnalati |
| 3 | Prezzi di treni e bus assenti | In Europa sono spesso l'opzione migliore | Tariffe GTFS di Transitous (`withFares`, sperimentale), poi una fonte con prezzi (Distribusion o Busbud se il progetto cresce) |
| 4 | Buchi di copertura dei traghetti locali | Con Ferryhopper, Napoli–Ischia e Napoli–Capri in inverno danno 0 risultati | Ricerca combinata con gli orari open data e link agli operatori locali |

## Priorità media

| # | Problema | Proposta |
|---|---|---|
| 5 | Kiwi dà orari senza fuso; il fuso IANA lo indica il modello | Tabella aeroporti → fuso orario (es. dati OurAirports o OpenFlights) per farlo in modo deterministico |
| 6 | Andata e ritorno e più mete non sono modellati come un unico viaggio | Struttura "viaggio" con più direzioni e ordine ottimale delle mete |
| 7 | Lo stress è un'euristica non tarata | Statistiche dei ritardi (AeroDataBox) e tempi minimi di coincidenza per aeroporto; taratura su viaggi reali |
| 8 | Documenti, avvisi e scioperi solo come link | Controlli di fattibilità: documenti d'ingresso, avvisi di Viaggiare Sicuri, scioperi (il calendario del Ministero non ha un feed documentato) |
| 9 | Nella chat di Desktop il blocco delle prenotazioni non è attivo | Avviso chiaro (già nella guida); valutare di escludere dalla chat i connettori che prenotano |
| 10 | Il plugin si installa solo con accesso al repository privato | Rendere pubblico il repository (ADR 0003) e pubblicare il file `.mcpb` come GitHub Release |

## Priorità bassa

| # | Problema | Proposta |
|---|---|---|
| 11 | I tool non dichiarano `outputSchema` | Aggiungerlo, partendo dai tool più semplici |
| 12 | Gli errori di validazione dell'input arrivano dall'SDK come testo | Accettato (ADR 0001); rivalutarlo con l'SDK v2 |
| 13 | Nessun profilo "più green" | Emissioni con l'API ufficiale Google Travel Impact Model |
| 14 | I formati dei link di verifica possono cambiare | Controllo periodico manuale (scenario della guida ai test) |
| 15 | Photon non supporta l'italiano | Nomi locali ("default") vanno bene in Italia; per l'estero valutare `en` |
| 16 | Commit non firmati, nessuna CI | GitHub Actions con test, `check:bundle` e AgentShield; firma dei commit |
