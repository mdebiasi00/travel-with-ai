# Fonti dati per travel-with-ai — ricerca del 17 dicembre 2026

Obiettivo: trovare MCP e API affidabili per **voli, treni, bus, traghetti, mezzi insoliti** e **alloggi** (hotel, case, ostelli), e stimare l'affidabilità di ogni fornitore.

## Come leggere le percentuali

Sono **stime soggettive**, non misure. Servono a ordinare le scelte, non a fare previsioni.

- **Azienda**: solidità e continuità del fornitore (dimensione, storia, stabilità delle sue API, rischi legali).
- **Strumento**: quanto lo strumento è utilizzabile *da noi* e affidabile nel tempo (ufficialità, accesso davvero ottenibile, stabilità, dati in tempo reale, termini d'uso compatibili con il progetto).

Uno strumento ottimo ma riservato ai partner ha un punteggio basso nella colonna "Strumento", perché oggi non possiamo usarlo.

> Le fonti consultate sono in buona parte directory e blog di terze parti, spesso in disaccordo tra loro. Dove un dato è incerto è segnalato. Prima di integrare uno strumento, verifica le condizioni sul sito ufficiale.

## Le tre scoperte che cambiano il progetto

1. **Amadeus Self-Service ha chiuso il 17 luglio 2026.** Era l'API "di default" per i voli. Gli MCP comunitari basati su Amadeus self-service con ogni probabilità non funzionano più.
2. **Esistono MCP ufficiali, gratuiti e senza chiave** per voli (Kiwi.com), traghetti (Ferryhopper) e hotel (trivago), più i connettori Claude di Booking.com, Expedia e Tripadvisor. Conviene **comporli** invece di riscriverne gli adapter.
3. **Treni e bus sono il punto debole**: nessuna API di prezzi pubblica e gratuita (Trainline, Omio, FlixBus e BlaBlaCar sono solo per partner). Per gli orari c'è Transitous (open data, gratuito ma **non commerciale**), per i prezzi per ora solo il link al sito.

## Voli

| Strumento | Tipo | Accesso | Costo | Azienda | Strumento | Note |
|---|---|---|---|---|---|---|
| **Kiwi.com MCP** (`mcp.kiwi.com`) | MCP ufficiale remoto | libero, senza chiave | gratis | 78% | 70% | Ricerca e link di prenotazione. Definito "prototipo". Combina vettori diversi su biglietti separati: va gestito come self-transfer. |
| **Expedia** (connettore Claude, `expedia.com/mcp`) | MCP ufficiale | connettore | gratis | 90% | 70% | Voli e hotel con prezzi in tempo reale. Secondo una fonte è pensato per viaggiatori USA. |
| Expedia travel-recommendations-mcp | MCP open source ufficiale | API key Expedia | partner | 90% | 50% | Raccomandazioni, non una ricerca completa. |
| **Duffel API** | REST self-serve con sandbox | registrazione | 3 $/ordine + 1%, ricerche in eccesso a 0,005 $ | 85% | 80% | Il sostituto più citato di Amadeus. Nessun MCP ufficiale; i server comunitari (`ravinahp/flights-mcp`, `bokangsibolla/duffel-mcp`) valgono circa 50%. |
| Google Flights via SerpApi | API di scraping | chiave, piano gratuito limitato | a consumo | 55% | 50% | Google ha fatto causa a SerpApi (dicembre 2025); lo stato della causa è incerto. |
| `fast-flights` (Python) | reverse engineering | nessuna | gratis | 30% | 30% | Usa un endpoint interno di Google: si rompe senza preavviso. |
| Travelpayouts / Aviasales Data API | API affiliati | registrazione affiliato | gratis (commissioni) | 70% | 55% | Prezzi in cache: utile per calendari e tendenze. La ricerca in tempo reale richiede 50.000 utenti al mese. |
| Skyscanner Travel API | API partner | oltre 100.000 utenti al mese e approvazione | commerciale | 90% | 10% | Ottima qualità ma inaccessibile. L'MCP è solo per partner. |
| Amadeus Self-Service | — | **chiuso il 17/07/2026** | — | 90% | 0% | Resta solo Amadeus Enterprise, con contratto. |
| HasData Skyscanner MCP | scraping | chiave HasData | a consumo | 50% | 40% | Non affiliato a Skyscanner. |
| Startup nella directory MCP (LetsFG, SlickTrip, AUTONOMAD, Otto) | MCP | connettori | vario | 30–45% | 35–50% | Aziende giovani, alcune prenotano (fuori dal nostro perimetro). |

## Treni

| Strumento | Tipo | Accesso | Costo | Azienda | Strumento | Note |
|---|---|---|---|---|---|---|
| **Transitous** (motore MOTIS) | API open data GTFS | User-Agent con contatto; **solo progetti open source e non commerciali** | gratis | 60% | 70% | Orari mondiali di treni, bus, traghetti e trasporto locale, senza prezzi. Volontari, "best effort", circa 720 ricerche al giorno. Endpoint verificato: `/api/v6/plan`. |
| Navitia / API SNCF | API | token | gratis fino a ~5.000 richieste/mese (fonti discordanti) | 80% | 60% | Soprattutto Francia. |
| db-rest (`v6.db.transport.rest`) | wrapper comunitario di Deutsche Bahn | libero | gratis | 50% | 45% | Stato 2026 non verificato. |
| Trainline | API B2B | contratto commerciale | — | 85% | 10% | App in ChatGPT, MCP non pubblico. |
| Omio | Search API per affiliati | partner | — | 80% | 25% | App in ChatGPT da aprile 2026. Gli MCP disponibili sono di terze parti (~30%). |
| Italo / Trenitalia (API non ufficiali) | reverse engineering | libero | gratis | — | 30% | Probabile violazione dei termini d'uso. |
| RailCore (India) | MCP di terze parti | connettore | — | 50% | 55% | Solo ferrovie indiane. |

## Bus e passaggi

| Strumento | Tipo | Accesso | Azienda | Strumento | Note |
|---|---|---|---|---|---|
| FlixBus | API per partner di distribuzione | accordo | 85% | 20% | `flixbus-mcp` comunitario via RapidAPI non ufficiale: ~30%. |
| BlaBlaCar (auto condivisa e bus) | API non pubblica; Bus API per partner | — | 80% | 10% | Solo link. |
| Busbud | API per partner | B2B | 70% | 30% | Bus e treni intercity. |
| **Distribusion** | API B2B, oltre 1.000 operatori di bus, treni e traghetti | contratto | 75% | 35% | Il miglior candidato se il progetto diventa commerciale. |
| 12Go / Travelier Connect | API per partner (Asia) | trattativa commerciale | 70% | 30% | Sud-est asiatico. |

## Traghetti

| Strumento | Tipo | Accesso | Azienda | Strumento | Note |
|---|---|---|---|---|---|
| **Ferryhopper MCP** (`mcp.ferryhopper.com/mcp`) | MCP ufficiale remoto | libero | 75% | 75% | Lanciato a dicembre 2025: orari, prezzi e disponibilità, con link. Dichiara 33 paesi e oltre 190 operatori. |
| Transitous | open data | vedi treni | 60% | 60% | Traghetti di linea con feed GTFS, senza prezzi. |

## Multimodale e mappe

| Strumento | Tipo | Accesso | Azienda | Strumento | Note |
|---|---|---|---|---|---|
| Google Maps Experience agent tools (ex Grounding Lite) | MCP ufficiale (`mapstools.googleapis.com/mcp`) | progetto Google Cloud | 95% | 85% | `compute_routes`, `search_places`, `lookup_weather`. A pagamento oltre le soglie gratuite. |
| Rome2Rio | API | stato 2026 incerto | 70% | 25% | Multimodale, ma senza prezzi live (lo dice la sua documentazione). |

## Alloggi

| Strumento | Tipo | Accesso | Azienda | Strumento | Note |
|---|---|---|---|---|---|
| **trivago MCP** (`mcp.trivago.com/mcp`) | MCP ufficiale | libero (una directory indica OAuth) | 85% | 80% | Ricerca per testo, **per raggio da coordinate** e andamento dei prezzi. |
| **Booking.com** (connettore Claude) | MCP ufficiale per consumatori | connettore | 92% | 75% | La Demand API e il suo MCP sono solo per Managed Affiliate Partner. |
| **Expedia** (connettore Claude) | MCP ufficiale | connettore | 90% | 70% | Vedi voli. |
| **Tripadvisor** (connettore Claude) | MCP ufficiale | connettore | 85% | 70% | Confronto basato sulle recensioni. Una fonte indica la dismissione della vecchia Content API il 31/08/2026. |
| LiteAPI (Nuitée) | API + MCP ufficiale | self-serve con sandbox | 65% | 70% | Permette anche di prenotare (fuori perimetro). |
| Duffel Stays | API | su richiesta | 85% | 55% | Modello di ricavo non pubblico. |
| Hotelbeds APItude | API | prova a 50 richieste al giorno, contratto per la produzione | 85% | 40% | |
| Airbnb | nessuna API o MCP ufficiale | — | 92% | 35% | `openbnb-org/mcp-server-airbnb` fa scraping: zona grigia dei termini d'uso. Per ora solo link. |
| Hostelworld | API per affiliati, caso per caso | affiliazione | 75% | 30% | Gli scraper su Apify violano probabilmente i termini. |
| Wyndham (connettore Claude) | MCP ufficiale di catena | connettore | 85% | 70% | Copre una sola catena. |
| Brek | MCP di tariffe all'ingrosso | connettore | 40% | 40% | Azienda poco nota. |
| Google Hotels via SerpApi | scraping | chiave | 55% | 50% | Stessi rischi legali di Google Flights via SerpApi. |

## Supporto (cambi, meteo, ritardi)

| Strumento | Uso | Accesso | Azienda | Strumento | Note |
|---|---|---|---|---|---|
| **Frankfurter** | cambi | libero, uso commerciale consentito | 75% | 85% | Già integrato. Verificato: `/v2/rates` → `[{date, base, quote, rate}]`. |
| Open-Meteo | meteo (fase itinerario) | gratis solo per uso non commerciale | 80% | 90% | |
| AeroDataBox | statistiche ritardi | chiave (RapidAPI) | 65% | 70% | Per passare dallo stress euristico a probabilità reali di perdere la coincidenza. |
| FlightAware AeroAPI | stato voli e storico dal 2011 | chiave, pagamento per richiesta | 90% | 90% | Più caro, più autorevole. |

## Mezzi insoliti

| Strumento | Uso | Accesso | Azienda | Strumento |
|---|---|---|---|---|
| Imoova, Transfercar, Movacar | auto in relocation da 1 €/giorno | solo link | 65% | 10% |
| BlaBlaCar | passaggi in auto | solo link | 80% | 10% |
| Agenzie di viaggi in cargo | nave cargo con passeggeri | solo link; settore in forte calo (un'agenzia neozelandese ha chiuso nel 2025) | 40% | 10% |
| Jet privati "empty leg", crew su barca a vela | — | non verificati in questa ricerca | — | — |

## Raccomandazione per fasi

1. **Subito** (uso personale e open source): Kiwi + Ferryhopper + trivago nel `.mcp.json` del plugin, connettori Booking.com, Expedia e Tripadvisor da attivare in Claude, Transitous e Frankfurter nel server locale. Treni, bus, Airbnb e ostelli: solo link.
2. **Precisione**: Duffel per i prezzi dei voli (sandbox gratuita), AeroDataBox per la probabilità reale di perdere una coincidenza, Google Maps per geocodifica e tempi di trasferimento.
3. **Prodotto pubblico o commerciale**: Distribusion o Busbud per treni e bus con prezzi, affiliazioni Travelpayouts, Booking.com e Hostelworld. Transitous andrà sostituito (Navitia, HERE o Google Routes), perché non consente l'uso commerciale.

## Aggiornamento del 17 dicembre (sera): voli, Google Voli, database pubblici

### Verifica dal vivo dei server MCP

Ho interrogato i server con `tools/list`, senza fare ricerche:

| Server | Esito | Azienda | Strumento |
|---|---|---|---|
| **Skiplagged** (`mcp.skiplagged.com/mcp`, ufficiale) | risponde senza login, 15 tool | 60% | 75% |
| Kiwi.com | risponde | 78% | 70% |
| Ferryhopper | risponde, 11 tool, compreso `create_booking` | 75% | 75% |
| trivago | risponde, 3 tool | 85% | 80% |
| Expedia | HTTP 403 ai client diretti: usarlo come connettore di Claude | 90% | 70% |
| **eDreams** (connettore ufficiale nella directory di Claude) | HTTP 406 ai client diretti: usarlo come connettore | 70% | 65% |
| **Turkish Airlines** (connettore ufficiale) | richiede l'account Miles&Smiles | 85% | 60% |

Skiplagged è noto per i biglietti "hidden city", cioè scendere a uno scalo intermedio. Molte compagnie li vietano e alcune hanno fatto causa all'azienda (da qui il 60%). Il plugin li marca con `hiddenCity` e ne spiega i rischi.

### Altre fonti di prezzi dei voli

| Fonte | Tipo | Accesso | Azienda | Strumento | Note |
|---|---|---|---|---|---|
| SerpApi, SearchApi, HasData, FlightPowers, Air Scraper | API che leggono Google Voli o Skyscanner | chiave, piani gratuiti da 20 a 250 ricerche al mese | 50–60% | 45–55% | Un benchmark 2026 trova lo stesso prezzo minimo su tutte; i rischi legali sono quelli della causa di Google contro SerpApi |
| `fli` | MCP comunitario, endpoint interni di Google Voli | installazione manuale | 30% | 35% | Attivo nel 2026 ma fragile e contrario ai termini di Google |
| Travelpayouts Data API | prezzi in cache dalle ricerche degli utenti Aviasales | token gratuito da affiliato | 70% | 55% | Il dato pubblico più vicino a un "database dei prezzi" aggiornato di continuo |
| Duffel | API delle compagnie | test mode gratuito; live mode da attivare con Duffel | 85% | 80% | La fonte più affidabile per prezzi reali, se Duffel concede la live mode |
| Startup nella directory (SlickTrip, LetsFG, Otto, AUTONOMAD) | MCP | connettori | 30–45% | 35–50% | Alcune prenotano e pagano: fuori dal perimetro del plugin |

### Google Voli e l'account Google

- **Non esiste un'API di Google Voli** dal 10 aprile 2018 (chiusura di QPX Express), né un MCP ufficiale. L'MCP ufficiale di Google più vicino (Maps Experience agent tools) non dà prezzi dei voli.
- **Collegare l'account Google non cambia nulla**: non esiste un'autorizzazione OAuth per i dati di Google Voli.
- Cosa si può fare:
  1. **link precompilato** a Google Voli (`build_search_links`), che apri tu nel browser: zero rischi;
  2. **lettura dal tuo browser**: con Claude in Chrome, Claude può aprire Google Voli nel tuo browser e leggere i risultati che vedi. Funziona per uso personale e a basso volume, ma resta automazione su un sito che la vieta nei termini;
  3. **servizi a pagamento** che leggono Google Voli (SerpApi e simili): comodi, ma con il contenzioso in corso.

### Database pubblici aggiornati di frequente

| Fonte | Cosa contiene | Aggiornamento | Utile per |
|---|---|---|---|
| Travelpayouts Data API | prezzi trovati dagli utenti Aviasales | continuo (cache delle ricerche recenti) | calendari e tendenze, non prezzi garantiti |
| Dataset "flight-fare-history" (Hugging Face, CC BY 4.0) | circa 735.000 tariffe osservate su circa 49.000 tratte dal giugno 2026 | giornaliero | statistiche e tendenze; copertura irregolare |
| BTS "Air Fares" e "AFF" (USA) | tariffe medie per aeroporto e vettore | trimestrale o annuale | solo Stati Uniti, solo storico |
| Feed GTFS con tariffe (GTFS-Fares) dei punti di accesso nazionali UE | orari e, per alcuni operatori, tariffe di treni e bus | continuo | prezzi via terra; Transitous li espone in modo sperimentale (`withFares`) |
| OAG, Cirium | tariffe e ritardi | settimanale | dati ottimi ma commerciali |

In breve: per i voli **non esiste un database pubblico e gratuito di prezzi in tempo reale**, perché le tariffe sono dati proprietari delle compagnie e dei GDS. Le cose più vicine sono la cache di Travelpayouts e i dataset storici.

## Scraping dei siti più famosi e altre alternative (17 dicembre, notte)

**Scraping: tecnicamente possibile, ma non nel plugin.** Esistono servizi che lo fanno (attori Apify per Google Voli, Skyscanner, Booking.com, Airbnb, Trainline; Bright Data; automazione con Playwright). I motivi per non usarlo:
- i termini d'uso dei siti lo vietano;
- molti siti hanno protezioni anti-bot, verificate oggi: Expedia risponde HTTP 403 ed eDreams HTTP 406 ai client che non sono un browser;
- ci sono cause in corso (Google contro SerpApi);
- si rompe a ogni cambio del sito;
- Claude non aiuta ad aggirare protezioni anti-bot: il controllo di sicurezza ha bloccato un tentativo di presentarsi come un altro client.

**Alternative non ancora usate:**

| Alternativa | Cosa dà | Stato |
|---|---|---|
| Navigazione assistita nel tuo browser (Claude in Chrome o il browser integrato di Desktop) | Claude apre i link di `build_search_links` e legge i prezzi che vedi tu; uso personale e a basso volume, senza aggirare protezioni né risolvere CAPTCHA | disponibile oggi |
| Ricerca web dei prezzi "a partire da" | pagine pubbliche di operatori e comparatori, riportate con fonte e data | disponibile oggi (ricerca web di Claude) |
| Strumenti extra di Skiplagged | previsione dei prezzi, calendari flessibili, mete "ovunque", voli premio con miglia | verificati, già nel plugin |
| Google Travel Impact Model API | emissioni di CO2 per volo (non prezzi), ufficiale | segnalata da una fonte, da verificare |
| OpenStreetMap (Overpass) | campeggi, rifugi, ostelli, conventi, con coordinate e contatti, senza prezzi | da verificare |
| Ospitalità alternativa | Couchsurfing, Trustroots, Warmshowers (ciclisti), house-sitting, rifugi CAI, agriturismi: solo link | da verificare |
| Fattibilità | calendario scioperi del Ministero dei Trasporti (solo consultazione: nessun feed documentato), Viaggiare Sicuri, requisiti di ingresso | il calendario è già linkato nella skill |
| Treni con API comunitarie | interfacce non ufficiali di Deutsche Bahn (anche prezzi di tratte internazionali) e Viaggiatreno (ritardi in tempo reale) | non ufficiali, da valutare |

## Fonti

- Calendario scioperi: [MIT](https://www.mit.gov.it/calendario-scioperi)
- Skiplagged MCP: [skiplagged.github.io/mcp](https://skiplagged.github.io/mcp)
- Google Voli senza API: [DEV Community](https://dev.to/ktemia/google-flights-api-there-isnt-an-official-one-2026-4k8m), [vorplabs](https://vorplabs.com/agent-tools/google-flights-api-cli)
- fli: [GitHub punitarani/fli](https://github.com/punitarani/fli)
- API di prezzi: [FlightPowers benchmark 2026](https://flightpowers.com/guides/flight-api-benchmark-2026), [Thunderbit](https://thunderbit.com/blog/best-flight-api-with-free-tiers)
- Travelpayouts: [requisiti di accesso](https://support.travelpayouts.com/hc/en-us/articles/203956083-Requirements-for-Aviasales-data-API-access)
- Duffel: [pricing](https://duffel.com/pricing), [test mode](https://duffel.com/docs/api/overview/test-mode)
- Dataset: [flight-fare-history](https://huggingface.co/datasets/DeusHorizon/flight-fare-history), [BTS Air Fares](https://catalog.data.gov/dataset/air-fares), [OAG](https://www.oag.com/airfare-data)
- Kiwi: [kiwi.com/ag/pages/mcp](https://www.kiwi.com/ag/pages/mcp/), [annuncio del prototipo](https://media.kiwi.com/company-news/kiwi-com-releases-mcp-server-prototype/?cat=491)
- Ferryhopper: [comunicato stampa](https://www.ferryhopper.com/en/press-releases/ferryhopper-launches-ai-ready-mcp-server-to-power-the-future-of-ferry-travel), [Travel Daily News](https://www.traveldailynews.com/sea-travel/ferries/ferryhopper-launches-mcp-server-to-bring-real-time-ferry-data-into-the-ai-era/)
- trivago: [mcp.trivago.com/docs](https://mcp.trivago.com/docs)
- Booking.com: [MCP server docs](https://developers.booking.com/mcp-server/docs/about), [Demand API (vorplabs)](https://vorplabs.com/agent-tools/booking-demand-api)
- Expedia: [expedia-travel-recommendations-mcp](https://github.com/ExpediaGroup/expedia-travel-recommendations-mcp), [Bitravel su B2A MCP](https://www.bitravel.com/blog/2026-06-02-expedia-b2a-mcp/)
- Amadeus: [Tripgic](https://www.tripgic.com/playbook/amadeus-api-shutdown-migration/), [FlightPowers](https://flightpowers.com/guides/amadeus-self-service-alternatives)
- Duffel: [pricing](https://duffel.com/pricing), [duffel-mcp](https://github.com/bokangsibolla/duffel-mcp)
- Skyscanner: [criteri di accesso](https://skyscannerpartnersupport.zendesk.com/hc/en-us/articles/10881149122717-What-is-the-acceptance-criteria-for-the-Travel-API)
- Travelpayouts: [Aviasales Data API](https://support.travelpayouts.com/hc/en-us/articles/203956163)
- SerpApi e Google: [blog Google](https://blog.google/technology/safety-security/serpapi-lawsuit/), [Search Engine Roundtable](https://www.seroundtable.com/google-vs-serpapi-lawsuit-ammend-42756.html)
- fast-flights: [PyPI](https://pypi.org/project/fast-flights), [ScrapingBee](https://www.scrapingbee.com/blog/how-to-build-python-flight-scraper/)
- Transitous: [transitous.org/api](https://transitous.org/api/), [spec MOTIS v2.11.4](https://raw.githubusercontent.com/motis-project/motis/refs/tags/v2.11.4/openapi.yaml)
- Navitia: [condizioni](https://navitia.io/en/?p=1571), [documentazione](https://doc.navitia.io)
- Treni italiani non ufficiali: [Italo-API](https://github.com/SimoDax/Italo-API)
- Omio: [comunicato ChatGPT](https://www.omio.co.uk/corporate/newsroom/press-releases/omio-launches-in-chatgpt-bringing-its-real-time-multimodal-travel-search-to-900-million-users/); Trainline: [diginomica](https://diginomica.com/trainline-stays-track-ai-investment-across-three-key-goals-business)
- Bus: [FlixBus affiliati](https://www.flixbus.com/company/partners/affiliate-partners), [Busbud API](https://www.busbud.com/en/distribution), [Distribusion docs](https://docs.distribusion.com/dt/api), [BlaBlaCar (apis.io)](https://apis.io/providers/blablacar/)
- Rome2Rio: [documentazione Search API](https://cms.rome2rio.com/documentation/1-4/search)
- Google Maps: [Maps Experience agent tools](https://developers.google.com/maps/ai/grounding-lite)
- LiteAPI: [docs MCP](https://docs.liteapi.travel/docs/mcp); Hotelbeds: [developer portal](https://developer.hotelbeds.com/documentation)
- Airbnb: [openbnb (Algolia DocSearch)](https://docsearch.algolia.com/mcp/docs/repo/openbnb-org/mcp-server-airbnb), [nowistay](https://www.nowistay.com/airbnb-mcp-chatgpt-claude-hosts)
- Hostelworld: [partner FAQ](https://partners.hostelworld.com/faqs)
- Tripadvisor: [connettore Claude](https://claude.com/marketplace/connectors/tripadvisor)
- Frankfurter: [frankfurter.dev](https://frankfurter.dev/); Open-Meteo: [termini](https://open-meteo.com/en/terms)
- Ritardi: [FlightAware AeroAPI](https://flightaware.com/commercial/aeroapi/), [AeroDataBox (apis.io)](https://apis.io/providers/aerodatabox/)
- Relocation: [Imoova](https://imoova.com/es/what-is-a-relocation); Cargo: [The Spinoff](https://thespinoff.co.nz/business/26-12-2025/inside-the-dying-industry-of-cargo-ship-travel)
- Panoramiche: [ChatForest](https://chatforest.com/guides/mcp-travel-tourism/), [FlightPowers 2026](https://flightpowers.com/guides/best-travel-mcp-servers-2026)
