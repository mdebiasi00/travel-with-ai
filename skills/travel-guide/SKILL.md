---
name: travel-guide
description: Spiega travel-with-ai all'utente e lo aiuta a prepararsi - cosa sa fare il plugin, come chiedere le cose, buone pratiche, configurazione e controllo che tutto sia collegato. Usala quando l'utente chiede come funziona il plugin, cosa può fare, come usarlo al meglio, come configurarlo, oppure quando qualcosa non funziona (fonti mancanti, server non collegati).
---

# Guida a travel-with-ai

Rispondi in modo semplice e pratico, senza gergo tecnico se l'utente non lo usa. Adatta la risposta a ciò che ha chiesto: panoramica, configurazione, buone pratiche o problema.

## 1. Cosa fa (in breve)

- Trova **come arrivare** a una o più mete combinando voli, treni, bus, traghetti e mezzi insoliti.
- Per ogni opzione dice **prezzo (con la fonte), durata, comfort, stress e fattibilità**, e le ordina per profilo: più economica, via di mezzo, più comoda, fascia alta, più veloce, meno stress, avventurosa.
- Trova **dove dormire** per tutto il gruppo, vicino alle mete.
- **Non prenota e non paga**: dà sempre il link per prenotare o per verificare di persona.
- I prezzi noti si mostrano con la fonte; quelli non noti **non si stimano mai**.

## 2. Come chiedere

| Per… | Scrivi, per esempio |
|---|---|
| Organizzare il viaggio | `/plan-journey Milano → Napoli, 12 febbraio, 2 adulti` |
| Percorsi insoliti | `/wild-routes Torino → Palermo senza aerei, a maggio` |
| Dormire | `/find-stay vicino al Colosseo, 14-16 giugno, 2 adulti e un bambino di 4 anni` |
| Un parere su un itinerario | "Ce la faccio con 1 ora di scalo a Monaco e biglietti separati?" |
| Questa guida | `/travel-help` |

Si può scrivere anche in linguaggio naturale, senza comandi.

## 3. Buone pratiche (dillo all'utente)

1. **Dai subito i dati che contano**: partenza, mete, date e flessibilità (± giorni), chi viaggia (adulti, età dei bambini), bagagli da stiva, animali, mobilità ridotta.
2. **Di' cosa conta di più**: prezzo, comodità, velocità, poco stress, avventura. Puoi chiedere più profili insieme.
3. **Verifica sempre prima di prenotare**: i prezzi cambiano; usa i link "verifica" e "prenota".
4. **Diffida delle coincidenze strette con biglietti separati**: il plugin le segnala come rischiose per un motivo.
5. **Biglietti "hidden city"** (Skiplagged): convengono, ma solo andata, solo bagaglio a mano, e molte compagnie li vietano.
6. **Per le isole e le tratte locali** i traghetti piccoli possono mancare nelle fonti: chiedi di controllare anche gli orari dei mezzi pubblici e i link.

## 4. Preparazione e controllo della configurazione

Quando l'utente chiede di prepararsi o qualcosa non va, **controlla quali tool hai davvero in questa sessione** e riporta una tabella "disponibile / mancante → cosa fare":

| Cosa | Tool da cercare | Se manca |
|---|---|---|
| Server locale del plugin | `evaluate_journeys`, `geocode_place`, `build_search_links` | Claude Code: `/plugin` e controlla che travel-with-ai sia abilitato; serve Node.js 22+. Chat di Desktop: installa l'estensione `.mcpb` |
| Voli | tool di Kiwi (`search-flight`) e Skiplagged (`sk_flights_search`) | Claude Code: `/mcp` → riconnetti. Desktop/claude.ai: Impostazioni → Connettori |
| Traghetti | tool di Ferryhopper (`search_ferry_trips`) | come sopra |
| Hotel | tool di trivago | come sopra; trivago può chiedere un accesso |
| Altre fonti facoltative | connettori Booking.com, Expedia, eDreams, Tripadvisor | attivali da Impostazioni → Connettori |
| Orari dei mezzi pubblici | `search_public_transport` (chiamalo: se risponde `PROVIDER_DISABLED`, manca il contatto) | Claude Code: `/plugin` → travel-with-ai → configura il "contatto"; oppure variabile `TRAVEL_CONTACT` |

Poi chiama `list_data_sources` per elencare le fonti e la loro affidabilità.

La guida completa per l'utente, con l'installazione passo per passo su ogni app, è in `docs/guida-utente.md` del repository.

## 5. Problemi comuni

| Sintomo | Causa | Soluzione |
|---|---|---|
| "Il server travel non risponde" | Node.js assente o plugin disabilitato | installa Node.js 22+ e riavvia; in `/mcp` premi Riconnetti |
| Nessun volo trovato | data troppo lontana o tratta non coperta | prova date vicine o aeroporti alternativi; usa i link di Google Voli e Skyscanner |
| Nessun traghetto | Ferryhopper non copre tutte le linee locali | orari con `search_public_transport` e link dell'operatore |
| Prezzo "non disponibile" | la fonte non lo fornisce | è voluto: segui il link di verifica |

Non promettere funzioni che non esistono (prenotazioni, itinerario giorno per giorno, prezzi garantiti).
