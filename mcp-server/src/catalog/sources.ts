/**
 * Catalogo delle fonti dati note al plugin (ricerca di dicembre 2026, vedi
 * docs/research/2026-12-fonti-dati.md). Le stime di affidabilità sono giudizi
 * soggettivi 0-100, non misure: azienda = solidità e continuità del fornitore,
 * strumento = qualità, ufficialità e stabilità dell'accesso.
 */
export type SourceCategory = 'flights' | 'trains' | 'buses' | 'ferries' | 'multimodal' | 'lodging' | 'maps' | 'fx' | 'unusual';
/** plugin_mcp = nel .mcp.json del plugin; optional_mcp = MCP da aggiungere a mano (con chiave). */
export type SourceAccess = 'plugin_mcp' | 'optional_mcp' | 'local_tool' | 'claude_connector' | 'link_out';

export interface DataSource {
  id: string;
  name: string;
  categories: SourceCategory[];
  access: SourceAccess;
  official: boolean;
  endpoint?: string;
  requires: string;
  notes: string;
  reliability: { company: number; tool: number };
}

export const SOURCES: readonly DataSource[] = [
  {
    id: 'kiwi',
    name: 'Kiwi.com (server MCP ufficiale)',
    categories: ['flights'],
    access: 'plugin_mcp',
    official: true,
    endpoint: 'https://mcp.kiwi.com',
    requires: 'Nessuna chiave.',
    notes: 'Ricerca voli con link di prenotazione. Combina spesso vettori diversi su biglietti separati ("virtual interlining"): controlla i self-transfer. Il server è descritto come prototipo.',
    reliability: { company: 78, tool: 70 },
  },
  {
    id: 'ferryhopper',
    name: 'Ferryhopper (server MCP ufficiale)',
    categories: ['ferries'],
    access: 'plugin_mcp',
    official: true,
    endpoint: 'https://mcp.ferryhopper.com/mcp',
    requires: 'Nessuna chiave.',
    notes: 'Rotte, orari, prezzi e disponibilità dei traghetti in Europa e nel Mediterraneo, con link di prenotazione.',
    reliability: { company: 75, tool: 75 },
  },
  {
    id: 'trivago',
    name: 'trivago (server MCP ufficiale)',
    categories: ['lodging'],
    access: 'plugin_mcp',
    official: true,
    endpoint: 'https://mcp.trivago.com/mcp',
    requires: 'Nessuna chiave (alcune directory indicano OAuth: verificare al primo collegamento).',
    notes: 'Metasearch hotel: ricerca per testo, per raggio da coordinate (utile per la vicinanza) e andamento dei prezzi.',
    reliability: { company: 85, tool: 80 },
  },
  {
    id: 'booking',
    name: 'Booking.com (connettore Claude)',
    categories: ['lodging'],
    access: 'claude_connector',
    official: true,
    requires: 'Attivare il connettore Booking.com in Claude. La Demand API e il suo MCP sono solo per partner approvati.',
    notes: 'Ricerca alloggi (hotel, case). Prenotazione sul sito Booking.com.',
    reliability: { company: 92, tool: 75 },
  },
  {
    id: 'expedia',
    name: 'Expedia (connettore Claude)',
    categories: ['flights', 'lodging'],
    access: 'claude_connector',
    official: true,
    endpoint: 'https://www.expedia.com/mcp',
    requires: 'Attivare il connettore Expedia in Claude.',
    notes: 'Voli e hotel con prezzi in tempo reale. Secondo alcune fonti è pensato per viaggiatori USA: verificare la copertura in Europa.',
    reliability: { company: 90, tool: 70 },
  },
  {
    id: 'tripadvisor',
    name: 'Tripadvisor (connettore Claude)',
    categories: ['lodging'],
    access: 'claude_connector',
    official: true,
    requires: 'Attivare il connettore Tripadvisor in Claude.',
    notes: 'Ricerca e confronto hotel basati sulle recensioni: utile per stimare il comfort reale.',
    reliability: { company: 85, tool: 70 },
  },
  {
    id: 'google-maps',
    name: 'Google Maps Experience agent tools (ex Grounding Lite)',
    categories: ['maps'],
    access: 'optional_mcp',
    official: true,
    endpoint: 'https://mapstools.googleapis.com/mcp',
    requires: 'Progetto Google Cloud con API key o OAuth: a pagamento oltre le soglie gratuite.',
    notes: 'Luoghi, percorsi e meteo. Da aggiungere a .mcp.json quando servirà la geocodifica di qualità.',
    reliability: { company: 95, tool: 85 },
  },
  {
    id: 'transitous',
    name: 'Transitous (tool locale search_public_transport)',
    categories: ['trains', 'buses', 'ferries', 'multimodal'],
    access: 'local_tool',
    official: true,
    endpoint: 'https://api.transitous.org/api/v6/plan',
    requires: 'TRAVEL_CONTACT (email o URL del repository). Consentito perché il progetto è personale e open source (ADR 0003).',
    notes: 'Orari di treni, bus, traghetti e trasporto locale da open data, in tutto il mondo dove esistono feed GTFS. Niente prezzi. Servizio volontario "best effort".',
    reliability: { company: 60, tool: 70 },
  },
  {
    id: 'frankfurter',
    name: 'Frankfurter (tool locali get_exchange_rates / convert_currency)',
    categories: ['fx'],
    access: 'local_tool',
    official: true,
    endpoint: 'https://api.frankfurter.dev/v2/rates',
    requires: 'Nessuna chiave. Uso commerciale consentito.',
    notes: 'Tassi di riferimento giornalieri delle banche centrali, non quotazioni di mercato.',
    reliability: { company: 75, tool: 85 },
  },
  {
    id: 'airbnb',
    name: 'Airbnb',
    categories: ['lodging'],
    access: 'link_out',
    official: false,
    endpoint: 'https://www.airbnb.com',
    requires: 'Nessuna API o MCP ufficiale. I server comunitari fanno scraping (zona grigia dei termini d\'uso).',
    notes: 'Fornire il link di ricerca all\'utente; non estrarre dati dal sito.',
    reliability: { company: 92, tool: 0 },
  },
  {
    id: 'hostelworld',
    name: 'Hostelworld',
    categories: ['lodging'],
    access: 'link_out',
    official: false,
    endpoint: 'https://www.hostelworld.com',
    requires: 'API solo per affiliati, valutata caso per caso.',
    notes: 'Ostelli: fornire il link. Valutare la richiesta di affiliazione se il progetto diventa pubblico.',
    reliability: { company: 75, tool: 30 },
  },
  {
    id: 'omio',
    name: 'Omio',
    categories: ['trains', 'buses', 'flights', 'ferries'],
    access: 'link_out',
    official: false,
    endpoint: 'https://www.omio.com',
    requires: 'Search API solo per partner affiliati. App ufficiale solo in ChatGPT.',
    notes: 'Buon riferimento per i prezzi di treni e bus in Europa: fornire il link.',
    reliability: { company: 80, tool: 25 },
  },
  {
    id: 'trainline',
    name: 'Trainline',
    categories: ['trains', 'buses'],
    access: 'link_out',
    official: false,
    endpoint: 'https://www.thetrainline.com',
    requires: 'API B2B con contratto commerciale.',
    notes: 'Fornire il link per prezzi e biglietti dei treni europei.',
    reliability: { company: 85, tool: 15 },
  },
  {
    id: 'flixbus',
    name: 'FlixBus',
    categories: ['buses'],
    access: 'link_out',
    official: false,
    endpoint: 'https://www.flixbus.com',
    requires: 'API per partner di distribuzione con accordo.',
    notes: 'Bus a lunga percorrenza: fornire il link.',
    reliability: { company: 85, tool: 20 },
  },
  {
    id: 'blablacar',
    name: 'BlaBlaCar (passaggi e bus)',
    categories: ['unusual', 'buses'],
    access: 'link_out',
    official: false,
    endpoint: 'https://www.blablacar.com',
    requires: 'API non pubblica.',
    notes: 'Passaggi in auto condivisa: disponibilità molto variabile, da verificare a ridosso della partenza.',
    reliability: { company: 80, tool: 10 },
  },
  {
    id: 'imoova',
    name: 'Imoova (relocation di auto e camper)',
    categories: ['unusual'],
    access: 'link_out',
    official: false,
    endpoint: 'https://www.imoova.com',
    requires: 'Nessuna API pubblica documentata.',
    notes: 'Auto da riportare a destinazione da 1 €/giorno: date rigide, chilometri limitati, offerte last minute.',
    reliability: { company: 65, tool: 10 },
  },
];
