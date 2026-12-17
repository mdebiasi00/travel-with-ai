# ADR 0001 — Architettura ibrida: MCP ufficiali remoti + server locale deterministico

- **Stato**: proposta (bozza 0.1.0)
- **Data**: 2026-12-17

## Contesto

- Nessuna API gratuita e ufficiale copre da sola voli, treni, bus, traghetti e alloggi. Amadeus Self-Service ha chiuso il 17/07/2026; Skyscanner, Booking.com Demand API, Trainline, Omio e FlixBus sono riservati ai partner.
- Esistono però **server MCP ufficiali remoti** gratuiti: Kiwi.com (voli), Ferryhopper (traghetti), trivago (hotel). Esistono anche i connettori Claude di Booking.com, Expedia e Tripadvisor.
- Il valore distintivo del plugin non è la ricerca in sé, ma **combinare** mezzi diversi e **valutarli** (prezzo, comfort, stress, fattibilità) per profili diversi. Nessun fornitore lo offre.
- Il CLAUDE.md vieta i calcoli "a mente": confronti, cambi e stress vanno fatti da un tool deterministico.

## Decisione

1. Il `.mcp.json` del plugin registra **i server ufficiali remoti** (`kiwi`, `ferryhopper`, `trivago`) accanto al server locale `travel`. I connettori Claude (Booking.com, Expedia, Tripadvisor) restano facoltativi e si attivano dall'interfaccia di Claude.
2. Il server locale `travel` contiene **solo ciò che nessuno fornisce**:
   - `evaluate_journeys`: coincidenze, stress, comfort, fattibilità, classifiche per profilo, frontiera di Pareto;
   - `rank_by_proximity`: vicinanza e capienza degli alloggi;
   - `get_exchange_rates` / `convert_currency` (Frankfurter);
   - `search_public_transport` (Transitous, disattivato di default);
   - `list_data_sources`: catalogo delle fonti con stima di affidabilità.
3. L'**orchestrazione** (quali fonti interrogare, come comporre le tratte) sta nelle skill. Il modello converte i risultati delle fonti remote nel formato `Journey`, e lo schema zod di `evaluate_journeys` lo valida.
4. Treni e bus senza API: orari da Transitous, prezzi tramite link ai siti (Omio, Trainline, FlixBus, operatori).

## Alternative considerate

| Alternativa | Perché no (per ora) |
|---|---|
| Server aggregatore: il server locale chiama i server MCP remoti e normalizza da sé | Più deterministico, ma molto più codice e accoppiamento con schemi remoti instabili (Kiwi si dichiara prototipo). Da rivalutare quando gli schemi saranno stabili. |
| Un solo fornitore a pagamento (Duffel) | Copre voli e parte degli alloggi, non treni, traghetti e bus. |
| Scraping (Google Flights, Airbnb, Trenitalia) | Copertura ampia ma fragile e in conflitto con i termini d'uso. Al massimo come opzione sperimentale, disattivata di default. |
| Solo skill, senza server locale | Calcoli di stress e prezzi fatti dal modello: vietato dal CLAUDE.md. |

## Conseguenze

- **Pro**: costo zero e MVP rapido; ogni fonte resta ufficiale.
- **Pro**: la logica di valutazione è testabile e indipendente dai fornitori.
- **Rischio**: la qualità dipende dalla conversione in `Journey` fatta dal modello; va coperta con eval delle skill (`ecc:eval-harness`).
- **Rischio**: nomi e schemi dei tool remoti possono cambiare senza preavviso; le skill non devono dipendere da nomi rigidi.
- **Rischio**: Transitous non consente l'uso commerciale; se il progetto diventa un prodotto, va sostituito.

## Rischi accettati dopo `/security-scan` (AgentShield 1.6.0, 2026-12-17)

| Segnalazione | Decisione | Motivo e mitigazione |
|---|---|---|
| HIGH: i server `kiwi`, `skiplagged`, `ferryhopper` e `trivago` si collegano a URL esterni | Accettata | Sono il cuore dell'architettura e sono server ufficiali dei fornitori. Ricevono solo i parametri delle ricerche di viaggio, mai codice o file del progetto. Le skill vietano di inviare dati personali dei viaggiatori (nomi, contatti, documenti). |
| MEDIUM: metacaratteri shell negli argomenti del server `travel` | Falso positivo | `${CLAUDE_PLUGIN_ROOT}` è la variabile documentata da Claude Code per i plugin; `node` è avviato con un array di argomenti, senza shell. |
| LOW: nessun hook `Stop` per la verifica a fine sessione | Non necessario | L'unico hook del plugin blocca le prenotazioni (ADR 0004); a fine sessione non c'è nulla da verificare. |
| INFO: server MCP senza descrizione | Rimandata | Lo schema di `.mcp.json` non prevede un campo descrizione: lo scopo di ogni server è descritto in questo ADR e nel README. |
| Errori di validazione dell'input in testo semplice | Accettata | Li genera l'SDK MCP prima del nostro handler ("Input validation error: …", con `isError: true`), non nel formato `{ error: { code, message, retryable } }`. Sono comunque leggibili dal modello e senza stack trace. |

## Decisioni aperte

- **SDK MCP**: la bozza usa `@modelcontextprotocol/sdk@1.32.2`, come indica il CLAUDE.md. Esiste la serie v2 (`@modelcontextprotocol/server@2.5.0`, aprile 2026): valutare la migrazione in un ADR dedicato.
- **Test runner**: vitest 5 non parte su questa macchina, perché Windows (controllo delle applicazioni) blocca il binding nativo di rolldown. I test usano `node:test` sul codice compilato da `tsc`, senza dipendenze native.
