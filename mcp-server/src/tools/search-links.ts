import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import { ToolError } from '../lib/errors.js';
import { runTool } from '../lib/result.js';
import { Party } from '../schemas/common.js';
import { READ_ONLY_LOCAL, type ToolDeps } from './types.js';

const DESCRIPTION = `Costruisce i link di ricerca già impostati sui siti dove l'utente può verificare di persona prezzi e disponibilità.

Usalo quando un prezzo non è noto (non va mai stimato: si dà il link), per far confrontare all'utente i risultati con altri siti, e per le fonti senza API (Google Voli, Skyscanner, Kayak, Booking.com, Airbnb...).
- kind "flight": Google Voli, Skyscanner, Kayak, momondo (con codici IATA), più le pagine di Kiwi.com, eDreams e Skiplagged.
- kind "ground": Google Maps (mezzi pubblici), Rome2Rio, BlaBlaCar, più le pagine di Omio, Trainline, FlixBus e Ferryhopper.
- kind "lodging": Booking.com, Airbnb, Google Hotel, più le pagine di Hostelworld e trivago.
Calcolo locale: nessuna chiamata esterna. I formati degli URL dipendono dai siti e possono cambiare: "prefilled" indica se il link apre la ricerca già impostata o solo il sito.
Output: { kind, links[{ site, url, prefilled, note? }], note }.`;

const IsoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Data nel formato YYYY-MM-DD');

const LinksInput = z.object({
  kind: z.enum(['flight', 'ground', 'lodging']).describe('flight = voli; ground = treni, bus, traghetti, auto condivisa; lodging = alloggi'),
  from: z
    .string()
    .min(1)
    .max(100)
    .optional()
    .describe('Partenza (obbligatoria per flight e ground). Per i voli usa il codice IATA dell\'aeroporto o della città, es. "MXP" o "MIL".'),
  to: z
    .string()
    .min(1)
    .max(100)
    .describe('Destinazione (per i voli il codice IATA); per gli alloggi il luogo dove dormire, es. "Roma Trastevere".'),
  date: IsoDate.describe('Data di partenza o di check-in, YYYY-MM-DD'),
  returnDate: IsoDate.optional().describe('Data di ritorno o di check-out (obbligatoria per lodging), YYYY-MM-DD'),
  party: Party,
});

type LinksArgs = z.infer<typeof LinksInput>;

interface SearchLink {
  site: string;
  url: string;
  prefilled: boolean;
  note?: string;
}

const enc = encodeURIComponent;
const iataCode = (value: string | undefined): string | undefined =>
  value && /^[A-Za-z]{3}$/.test(value.trim()) ? value.trim().toUpperCase() : undefined;
const yymmdd = (date: string): string => date.slice(2).replaceAll('-', '');
const home = (site: string, url: string, note?: string): SearchLink => ({ site, url, prefilled: false, ...(note ? { note } : {}) });

function flightLinks(a: LinksArgs, from: string): SearchLink[] {
  const travellers = a.party.adults + a.party.childrenAges.length;
  const trip = a.returnDate ? ` returning ${a.returnDate}` : ' one way';
  const query = `Flights from ${from} to ${a.to} on ${a.date}${trip} for ${travellers} passengers`;
  const links: SearchLink[] = [{ site: 'Google Voli', url: `https://www.google.com/travel/flights?q=${enc(query)}&hl=it`, prefilled: true }];

  const origin = iataCode(from);
  const destination = iataCode(a.to);
  if (origin && destination) {
    const ret = a.returnDate ? `/${a.returnDate}` : '';
    const kids = a.party.childrenAges.length > 0 ? `&childrenv2=${a.party.childrenAges.join('%7C')}` : '';
    const kidsNote = a.party.childrenAges.length > 0 ? 'Aggiungi i bambini sul sito.' : undefined;
    links.push(
      {
        site: 'Skyscanner',
        url: `https://www.skyscanner.it/trasporti/voli/${origin.toLowerCase()}/${destination.toLowerCase()}/${yymmdd(a.date)}/${a.returnDate ? `${yymmdd(a.returnDate)}/` : ''}?adultsv2=${a.party.adults}${kids}`,
        prefilled: true,
      },
      { site: 'Kayak', url: `https://www.kayak.it/flights/${origin}-${destination}/${a.date}${ret}/${a.party.adults}adults`, prefilled: true, ...(kidsNote ? { note: kidsNote } : {}) },
      { site: 'momondo', url: `https://www.momondo.it/flight-search/${origin}-${destination}/${a.date}${ret}/${a.party.adults}adults`, prefilled: true, ...(kidsNote ? { note: kidsNote } : {}) },
    );
  } else {
    const note = 'Servono i codici IATA per precompilare la ricerca.';
    links.push(home('Skyscanner', 'https://www.skyscanner.it/', note), home('Kayak', 'https://www.kayak.it/', note));
  }
  links.push(home('Kiwi.com', 'https://www.kiwi.com/it/'), home('eDreams', 'https://www.edreams.it/'), home('Skiplagged', 'https://skiplagged.com/'));
  return links;
}

function groundLinks(a: LinksArgs, from: string): SearchLink[] {
  const seats = a.party.adults + a.party.childrenAges.length;
  return [
    {
      site: 'Google Maps (mezzi pubblici)',
      url: `https://www.google.com/maps/dir/?api=1&origin=${enc(from)}&destination=${enc(a.to)}&travelmode=transit`,
      prefilled: true,
      note: 'Imposta data e ora sul sito.',
    },
    { site: 'Rome2Rio', url: `https://www.rome2rio.com/map/${enc(from)}/${enc(a.to)}`, prefilled: true },
    { site: 'BlaBlaCar', url: `https://www.blablacar.it/search?fn=${enc(from)}&tn=${enc(a.to)}&db=${a.date}&seats=${seats}`, prefilled: true },
    home('Omio', 'https://www.omio.it/'),
    home('Trainline', 'https://www.thetrainline.com/it'),
    home('FlixBus', 'https://www.flixbus.it/'),
    home('Ferryhopper', 'https://www.ferryhopper.com/it/'),
  ];
}

function lodgingLinks(a: LinksArgs, checkout: string): SearchLink[] {
  const ages = a.party.childrenAges;
  const bookingAges = ages.map((age) => `&age=${age}`).join('');
  // Airbnb conta come adulti gli ospiti dai 13 anni, come bambini 2-12 anni, come neonati sotto i 2.
  const airbnbAdults = a.party.adults + ages.filter((age) => age >= 13).length;
  const airbnbChildren = ages.filter((age) => age >= 2 && age < 13).length;
  const airbnbInfants = ages.filter((age) => age < 2).length;
  return [
    {
      site: 'Booking.com',
      url: `https://www.booking.com/searchresults.it.html?ss=${enc(a.to)}&checkin=${a.date}&checkout=${checkout}&group_adults=${a.party.adults}&group_children=${ages.length}${bookingAges}&no_rooms=1`,
      prefilled: true,
    },
    {
      site: 'Airbnb',
      url: `https://www.airbnb.it/s/${enc(a.to)}/homes?checkin=${a.date}&checkout=${checkout}&adults=${airbnbAdults}&children=${airbnbChildren}&infants=${airbnbInfants}`,
      prefilled: true,
    },
    { site: 'Google Hotel', url: `https://www.google.com/travel/search?q=${enc(`hotel ${a.to}`)}&hl=it`, prefilled: true, note: 'Imposta le date sul sito.' },
    home('Hostelworld', 'https://www.hostelworld.com/'),
    home('trivago', 'https://www.trivago.it/'),
  ];
}

/** Link di ricerca per verificare prezzi e disponibilità di persona. */
export function buildSearchLinks(args: LinksArgs): Record<string, unknown> {
  if (args.returnDate && args.returnDate < args.date) {
    throw new ToolError('INVALID_INPUT', 'La data di ritorno o di check-out precede quella di partenza o di check-in.');
  }
  let links: SearchLink[];
  if (args.kind === 'lodging') {
    if (!args.returnDate) throw new ToolError('INVALID_INPUT', 'Per gli alloggi serve returnDate (data di check-out).');
    links = lodgingLinks(args, args.returnDate);
  } else {
    if (!args.from) throw new ToolError('INVALID_INPUT', 'Per voli e trasporti via terra serve from (partenza).');
    links = args.kind === 'flight' ? flightLinks(args, args.from) : groundLinks(args, args.from);
  }
  return {
    kind: args.kind,
    links,
    note: 'Link per verificare di persona prezzi e disponibilità; il plugin non legge queste pagine. Il formato degli URL dipende dai siti e può cambiare.',
  };
}

/** Registra il tool build_search_links. */
export function registerSearchLinks(server: McpServer, deps: ToolDeps): void {
  server.registerTool(
    'build_search_links',
    {
      title: 'Link per verificare prezzi e disponibilità',
      description: DESCRIPTION,
      inputSchema: LinksInput.shape,
      annotations: READ_ONLY_LOCAL,
    },
    async (args) => runTool('build_search_links', deps.logger, () => buildSearchLinks(args)),
  );
}
