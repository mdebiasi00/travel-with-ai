# travel-with-ai

Plugin per Claude che **organizza il viaggio verso una o più mete**: confronta voli, treni, bus, traghetti, combinazioni insolite e alloggi per **prezzo, durata, comfort, vicinanza, stress e fattibilità**, e propone più opzioni per profilo (più economica, via di mezzo, più comoda, fascia alta, più veloce, meno stress, avventurosa).

Il plugin **cerca e confronta, non prenota**: si ferma al link del fornitore.

> Stato: bozza 0.1.0. La creazione dell'itinerario giorno per giorno arriverà più avanti.

## Cosa contiene

| Parte | Contenuto |
|---|---|
| Server MCP locale `travel` | `evaluate_journeys`, `rank_by_proximity`, `build_search_links`, `get_exchange_rates`, `convert_currency`, `search_public_transport`, `list_data_sources` |
| MCP ufficiali remoti | Kiwi.com e Skiplagged (voli), Ferryhopper (traghetti), trivago (hotel) |
| Connettori Claude consigliati | Expedia, eDreams, Booking.com, Tripadvisor (da attivare in Claude) |
| Skill | `journey-planner`, `lodging-finder`, `trip-feasibility`, `wild-routes` |
| Comandi | `/plan-journey`, `/find-stay`, `/wild-routes` |
| Hook | `hooks/block-booking.mjs`: blocca i tool di prenotazione e pagamento dei server del plugin |

Prezzi: quelli noti si mostrano sempre con la fonte; quelli non noti non si stimano e il plugin dà il link dove verificarli ([ADR 0004](docs/adr/0004-prezzi-fonti-voli-prenotazioni.md)).

Come provarlo: [guida ai test](docs/testing.md).

Perché questa architettura: [ADR 0001](docs/adr/0001-architettura-ibrida.md). Come si calcolano stress e fattibilità: [ADR 0002](docs/adr/0002-modello-stress-fattibilita.md). Fonti dati e affidabilità: [ricerca di dicembre 2026](docs/research/2026-12-fonti-dati.md).

## Avvio in locale

Requisiti: Node.js 22 o successivo, Claude Code.

```bash
cd mcp-server
npm install
npm run build
cd ..
claude --plugin-dir .
```

Poi, per esempio: `/plan-journey Milano → Ponza, 14 giugno, 2 adulti e un bambino di 4 anni`.

### Variabili d'ambiente (facoltative)

Vedi [.env.example](.env.example). Vanno impostate nell'ambiente prima di avviare Claude Code.

- `TRAVEL_CONTACT=<email o URL del repository>` attiva gli orari dei mezzi pubblici da [Transitous](https://transitous.org): il servizio chiede un contatto in ogni richiesta. Per spegnerli anche con il contatto impostato: `TRAVEL_ENABLE_TRANSITOUS=0`.

## Sviluppo

```bash
cd mcp-server
npm run typecheck
npm run lint
npm test
```

Dalla radice: `claude plugin validate .`

I test usano `node:test` sul codice compilato da `tsc`. Vitest è stato tolto perché su Windows con il controllo delle applicazioni attivo il suo binding nativo viene bloccato.

## Licenza e dati

Progetto personale e open source, con licenza [MIT](LICENSE) ([ADR 0003](docs/adr/0003-uso-personale-open-source.md)).

- Orari dei mezzi pubblici: [Transitous](https://transitous.org) — [fonti dei dati](https://transitous.org/sources/), © contributori [OpenStreetMap](https://www.openstreetmap.org/copyright).
- Tassi di cambio: [Frankfurter](https://frankfurter.dev).
- Voli, traghetti e hotel: server MCP ufficiali di Kiwi.com, Ferryhopper e trivago, soggetti ai rispettivi termini d'uso.
