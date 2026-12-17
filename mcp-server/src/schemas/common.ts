import { z } from 'zod';
import { ISO_DATETIME_WITH_OFFSET, isValidTimeZone, LOCAL_DATETIME } from '../lib/time.js';

/** Schemi condivisi. Ogni campo ha .describe(): è ciò che il modello legge. */

export const CurrencyCode = z
  .string()
  .regex(/^[A-Z]{3}$/, 'Codice ISO 4217 di tre lettere maiuscole')
  .describe('Codice valuta ISO 4217 in maiuscolo, es. "EUR"');

export const Money = z
  .object({
    amount: z
      .number()
      .nonnegative()
      .describe('Importo in unità decimali (es. 129.90). Per le tratte: totale per tutto il gruppo di viaggiatori.'),
    currency: CurrencyCode,
  })
  .describe('Importo con valuta');

/** Solo link http(s): gli URL arrivano spesso da dati esterni (javascript: e data: rifiutati). */
export const WebUrl = z.url({ protocol: /^https?$/ }).max(2000);

export const IsoDateTime = z
  .string()
  .regex(ISO_DATETIME_WITH_OFFSET, 'ISO 8601 con fuso esplicito, es. 2027-03-01T08:30:00+01:00')
  .describe(
    'Data e ora ISO 8601 con l\'offset del luogo (es. "2027-03-01T08:30:00+01:00"). Usa "Z" solo se il luogo è davvero in UTC: l\'ora locale serve a riconoscere arrivi notturni.',
  );

/** Orario di una tratta: con offset, oppure ora locale senza fuso se il luogo ha `tz`. */
export const LegDateTime = z
  .string()
  .refine((v) => ISO_DATETIME_WITH_OFFSET.test(v) || LOCAL_DATETIME.test(v), 'Data e ora ISO 8601, es. 2027-02-12T13:00:00+01:00')
  .describe(
    'Data e ora ISO 8601. Con offset (es. "2027-02-12T13:00:00+01:00") oppure ora locale senza offset (es. "2027-02-12T13:00:00", come la restituisce Kiwi): in quel caso il luogo deve avere `tz` e l\'offset lo calcola il tool, ora legale compresa.',
  );

export const TimeZone = z
  .string()
  .refine(isValidTimeZone, 'Fuso IANA non valido, es. "Europe/Rome"')
  .describe('Fuso orario IANA del luogo, es. "Europe/Rome", "Europe/London", "America/New_York"');

export const Coordinates = z
  .object({
    lat: z.number().min(-90).max(90).describe('Latitudine WGS84 in gradi decimali'),
    lon: z.number().min(-180).max(180).describe('Longitudine WGS84 in gradi decimali'),
  })
  .describe('Coordinate WGS84');

export const PlaceKind = z
  .enum(['airport', 'station', 'port', 'bus_stop', 'city', 'address', 'poi', 'other'])
  .describe('Tipo di luogo');

export const Place = z
  .object({
    name: z.string().min(1).max(200).describe('Nome leggibile del luogo, es. "Roma Fiumicino"'),
    code: z
      .string()
      .max(32)
      .optional()
      .describe('Codice del nodo se noto: IATA per gli aeroporti (es. "FCO"), id di stazione o porto'),
    kind: PlaceKind.optional(),
    coord: Coordinates.optional().describe(
      'Coordinate del nodo, da geocode_place o dal fornitore (mai a memoria). Servono per stimare i trasferimenti tra nodi diversi.',
    ),
    tz: TimeZone.optional().describe('Fuso IANA del luogo. Obbligatorio se gli orari della tratta non hanno offset.'),
  })
  .describe('Luogo di partenza o arrivo di una tratta');

export const TransportMode = z
  .enum([
    'flight',
    'train',
    'night_train',
    'bus',
    'local_transit',
    'ferry',
    'car',
    'car_relocation',
    'rideshare',
    'taxi',
    'transfer',
    'walk',
    'bike',
    'other',
  ])
  .describe(
    'Mezzo: flight, train, night_train (treno notte), bus (linee extraurbane), local_transit (metro/tram/bus urbano), ferry, car (auto propria o noleggio), car_relocation (auto da riconsegnare a 1 €/giorno), rideshare (es. BlaBlaCar), taxi, transfer (navetta), walk, bike, other.',
  );

export const ComfortClass = z
  .enum(['basic', 'standard', 'premium', 'luxury'])
  .describe('Classe di comfort: basic (low cost, posto ponte), standard, premium (business, prima classe, cabina), luxury');

export const Party = z
  .object({
    adults: z.number().int().min(1).max(20).describe('Numero di adulti (dai 18 anni)'),
    childrenAges: z
      .array(z.number().int().min(0).max(17))
      .max(20)
      .default([])
      .describe('Età di ciascun minore, es. [3, 8]. Servono per capacità, tariffe e tempi di coincidenza.'),
    reducedMobility: z.boolean().default(false).describe('Qualcuno ha mobilità ridotta'),
    pets: z.number().int().min(0).max(5).default(0).describe('Numero di animali al seguito'),
    bikes: z.number().int().min(0).max(10).default(0).describe('Numero di biciclette al seguito'),
    checkedBags: z
      .number()
      .int()
      .min(0)
      .max(40)
      .default(0)
      .describe('Bagagli da stiva in totale. Con bagagli i cambi con biglietti separati richiedono più tempo.'),
  })
  .describe('Chi viaggia. Non inserire nomi, documenti o date di nascita.');

export const Leg = z
  .object({
    mode: TransportMode,
    from: Place,
    to: Place,
    depart: LegDateTime,
    arrive: LegDateTime,
    carrier: z.string().max(100).optional().describe('Vettore o operatore, es. "Ryanair", "Trenitalia", "Grimaldi"'),
    provider: z
      .string()
      .min(1)
      .max(100)
      .describe('Fonte del dato: "kiwi", "ferryhopper", "transitous", "utente", ... Obbligatorio.'),
    price: Money.optional().describe(
      'Prezzo totale della tratta per tutto il gruppo, se noto da una fonte (tool, pagina del fornitore, utente). Mai stimato: se non è noto, omettilo e indica priceUrl.',
    ),
    priceUrl: WebUrl.optional().describe(
      'Pagina dove il prezzo è stato letto o dove l\'utente può verificarlo. Se il prezzo manca, è il link di verifica (vedi build_search_links).',
    ),
    priceObservedAt: IsoDateTime.optional().describe('Quando è stato rilevato il prezzo di questa tratta'),
    hiddenCity: z
      .boolean()
      .optional()
      .describe(
        'true per i biglietti "hidden city" (es. Skiplagged): si scende a uno scalo prima della destinazione finale del biglietto.',
      ),
    ticketGroup: z
      .string()
      .max(100)
      .optional()
      .describe(
        'Tratte con lo stesso ticketGroup sono sullo stesso biglietto: coincidenza protetta. Tratte senza ticketGroup o con valori diversi sono biglietti separati (self-transfer).',
      ),
    comfortClass: ComfortClass.optional(),
    sleeper: z
      .boolean()
      .optional()
      .describe('true se la tratta notturna ha cuccetta, vagone letto o cabina'),
    bookingUrl: WebUrl.optional().describe(
      'Link http(s) alla pagina del fornitore per prenotare. Altri schemi (javascript:, data:) sono rifiutati.',
    ),
    verified: z
      .boolean()
      .default(true)
      .describe(
        'false se orario o prezzo NON vengono da un tool (es. collegamento ipotizzato da verificare). Le tratte non verificate aumentano lo stress e vanno segnalate.',
      ),
  })
  .describe('Una tratta del viaggio');

export const ExtraCost = z.object({
  description: z.string().min(1).max(200).describe('Es. "notte in hotel a Bari tra traghetto e treno", "bagaglio da stiva"'),
  amount: Money,
});

export const Journey = z
  .object({
    id: z.string().min(1).max(64).describe('Identificativo univoco dell\'opzione, es. "A", "volo+traghetto-1"'),
    label: z.string().max(200).optional().describe('Nome breve dell\'opzione'),
    legs: z.array(Leg).min(1).max(20).describe('Tratte in ordine cronologico'),
    extraCosts: z.array(ExtraCost).max(20).default([]).describe('Costi aggiuntivi fuori dalle tratte'),
    priceObservedAt: IsoDateTime.optional().describe('Quando sono stati rilevati i prezzi'),
  })
  .describe('Un\'opzione completa porta a porta (o nodo a nodo)');

export const FxRates = z
  .object({
    base: CurrencyCode.describe('Valuta di base: deve coincidere con la valuta del confronto'),
    rates: z
      .record(z.string().regex(/^[A-Z]{3}$/), z.number().positive())
      .describe('Quante unità di ciascuna valuta vale 1 unità di base, es. {"USD": 1.07}'),
  })
  .describe('Output di get_exchange_rates');

export type CurrencyCodeT = z.infer<typeof CurrencyCode>;
export type MoneyT = z.infer<typeof Money>;
export type CoordinatesT = z.infer<typeof Coordinates>;
export type PlaceT = z.infer<typeof Place>;
export type TransportModeT = z.infer<typeof TransportMode>;
export type ComfortClassT = z.infer<typeof ComfortClass>;
export type PartyT = z.infer<typeof Party>;
export type LegT = z.infer<typeof Leg>;
export type JourneyT = z.infer<typeof Journey>;
export type FxRatesT = z.infer<typeof FxRates>;
