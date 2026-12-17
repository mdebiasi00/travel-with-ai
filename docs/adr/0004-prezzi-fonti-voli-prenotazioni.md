# ADR 0004 — Prezzi con fonte, nuove fonti per i voli, blocco delle prenotazioni

- **Stato**: accettata
- **Data**: 2026-12-17

## Contesto

- L'utente vuole che un prezzo **noto** venga sempre mostrato. Se non è noto, non va stimato: va indicata la fonte dove verificarlo di persona.
- Fino a oggi il plugin cercava voli su un solo server incluso (Kiwi.com), più il connettore Expedia se attivato.
- Verifica dal vivo dei server MCP di viaggio (17/12/2026, solo `tools/list`, nessuna ricerca):

| Server | Esito |
|---|---|
| Kiwi.com `mcp.kiwi.com` | risponde (HTTP 200) |
| Skiplagged `mcp.skiplagged.com/mcp` | risponde senza login, 15 tool (voli, calendari flessibili, mete "ovunque", previsione prezzi, voli premio, hotel, auto) |
| Ferryhopper `mcp.ferryhopper.com/mcp` | risponde, 11 tool, **compreso `create_booking`** |
| trivago `mcp.trivago.com/mcp` | risponde, 3 tool |
| Expedia `www.expedia.com/mcp` | rifiuta i client diretti (HTTP 403): va usato come connettore di Claude |
| eDreams (connettore Claude) | rifiuta i client diretti (HTTP 406): va usato come connettore di Claude |
| Turkish Airlines (connettore Claude) | richiede l'accesso con un account Miles&Smiles |

- Google Voli non ha un'API pubblica dal 2018 (fine di QPX Express) e collegare un account Google non dà accesso ai dati.

## Decisioni

1. **Prezzi**:
   - prezzo noto (da tool, da una pagina ufficiale letta o detto dall'utente): si mostra, con fonte (`provider`, `priceUrl`) e momento della rilevazione (`priceObservedAt`);
   - prezzo non noto: non si stima mai; `evaluate_journeys` lo elenca in `price.missingPrices` con il link di verifica;
   - le opzioni con prezzo incompleto restano escluse dai profili che pesano il prezzo, ma con il motivo e i link.
2. **Link di verifica**: nuovo tool locale e deterministico `build_search_links` per Google Voli, Skyscanner, Kayak, momondo, Google Maps, Rome2Rio, BlaBlaCar, Booking.com, Airbnb e Google Hotel, più le pagine principali degli altri siti.
3. **Fonti voli**:
   - Skiplagged entra nel `.mcp.json` del plugin;
   - Expedia ed eDreams si attivano come connettori di Claude; Turkish Airlines è opzionale, con login;
   - Google Voli è raggiungibile solo con i link;
   - SerpApi e `fli` (endpoint interni di Google) non vengono attivati per i rischi legali e di stabilità;
   - Duffel e Travelpayouts restano adapter futuri, quando ci sarà una chiave. La documentazione di Travelpayouts rifiuta le letture automatiche (HTTP 403), quindi va verificata prima di scrivere codice.
4. **Biglietti "hidden city"** (Skiplagged): nuovo campo `hiddenCity`. Aggiunge 10 punti di stress e porta il verdetto almeno a "fattibile con riserva"; con bagaglio da stiva il verdetto diventa "sconsigliato".
5. **Blocco delle prenotazioni**: un hook PreToolUse (`hooks/block-booking.mjs`) nega i tool di prenotazione e pagamento dei server del plugin, per esempio `create_booking` di Ferryhopper. La regola "non prenota" diventa deterministica, come chiede il CLAUDE.md §4.
6. **Tariffe GTFS tramite Transitous** (`withFares`, sperimentale nella spec MOTIS v2.11.4): rimandate. Le regole GTFS-Fares (A_AB, A_AB_B, AB, categorie di passeggero) rendono rischioso calcolare un totale senza dati reali da testare.

## Conseguenze

- Voli cercati direttamente: da 1 server (Kiwi) a 2 inclusi (Kiwi, Skiplagged), più 2 connettori facoltativi (Expedia, eDreams), 1 compagnia con login (Turkish Airlines) e 4 metamotori raggiungibili con link (Google Voli, Skyscanner, Kayak, momondo).
- I formati dei link dipendono dai siti: vanno ricontrollati nei test manuali (vedi [docs/testing.md](../testing.md)).
- L'hook vale solo per i server del plugin: i connettori che l'utente attiva in Claude non sono toccati.
