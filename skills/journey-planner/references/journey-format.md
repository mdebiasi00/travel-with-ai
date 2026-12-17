# Formato `Journey` per `evaluate_journeys`

Ogni opzione è un oggetto `Journey` con tratte (`legs`) in ordine cronologico. Lo schema completo, con la descrizione di ogni campo, è nell'`inputSchema` del tool; qui ci sono le regole pratiche e un esempio.

## Regole

| Campo | Regola |
|---|---|
| `id` | Univoco nella richiesta: "A", "B", "volo+traghetto-1"… |
| `legs[].mode` | `flight`, `train`, `night_train`, `bus`, `local_transit`, `ferry`, `car`, `car_relocation`, `rideshare`, `taxi`, `transfer`, `walk`, `bike`, `other` |
| `legs[].depart/arrive` | ISO 8601 con l'offset **del luogo**: `2027-06-14T06:40:00+02:00`. Se il fornitore dà orari UTC, convertili; se dà orari locali senza offset, aggiungi l'offset del fuso del luogo. |
| `legs[].from/to` | `name` sempre; `code` IATA per gli aeroporti; `coord` quando la conosci: serve a stimare i trasferimenti tra nodi diversi |
| `legs[].provider` | Da dove viene il dato: `kiwi`, `ferryhopper`, `transitous`, `utente`… |
| `legs[].price` | Totale della tratta **per tutto il gruppo**, con valuta ISO 4217, quando è **noto** da una fonte (tool, pagina ufficiale letta, utente). Se il fornitore dà il prezzo a persona, chiedi il totale o usa un tool: non a mente. Se non è noto, ometti il campo: mai stimarlo. |
| `legs[].priceUrl` | Pagina da cui viene il prezzo o, se il prezzo manca, dove verificarlo (vedi `build_search_links`). Solo `http(s)`. |
| `legs[].priceObservedAt` | Quando hai rilevato il prezzo, ISO 8601 con fuso |
| `legs[].hiddenCity` | `true` per i biglietti "hidden city" (Skiplagged) |
| `legs[].ticketGroup` | Stesso valore solo per tratte sullo stesso biglietto o PNR (coincidenza protetta). Voli di Kiwi con "self-transfer", vettori diversi o biglietti separati: valori diversi o campo omesso. |
| `legs[].sleeper` | `true` per cuccetta, vagone letto o cabina |
| `legs[].comfortClass` | `basic` (low cost, posto ponte), `standard`, `premium` (business, prima, cabina), `luxury` |
| `legs[].verified` | `false` per tratte ipotizzate e non trovate con un tool |
| `extraCosts` | Bagagli, notte in hotel durante uno scalo, parcheggio… con valuta |

## Esempio: Milano → Ponza (volo + transfer + aliscafo)

```json
{
  "id": "volo-traghetto",
  "label": "Volo per Napoli + aliscafo",
  "legs": [
    {
      "mode": "flight",
      "from": { "name": "Milano Linate", "code": "LIN" },
      "to": { "name": "Napoli Capodichino", "code": "NAP", "coord": { "lat": 40.886, "lon": 14.2908 } },
      "depart": "2027-06-14T06:40:00+02:00",
      "arrive": "2027-06-14T08:05:00+02:00",
      "carrier": "ITA Airways",
      "provider": "kiwi",
      "price": { "amount": 178.0, "currency": "EUR" },
      "comfortClass": "standard",
      "bookingUrl": "https://www.kiwi.com/…"
    },
    {
      "mode": "transfer",
      "from": { "name": "Napoli Capodichino", "coord": { "lat": 40.886, "lon": 14.2908 } },
      "to": { "name": "Napoli Molo Beverello", "kind": "port", "coord": { "lat": 40.8378, "lon": 14.2556 } },
      "depart": "2027-06-14T08:40:00+02:00",
      "arrive": "2027-06-14T09:10:00+02:00",
      "provider": "utente",
      "verified": false
    },
    {
      "mode": "ferry",
      "from": { "name": "Napoli Molo Beverello", "kind": "port", "coord": { "lat": 40.8378, "lon": 14.2556 } },
      "to": { "name": "Ponza", "kind": "port" },
      "depart": "2027-06-14T10:30:00+02:00",
      "arrive": "2027-06-14T13:10:00+02:00",
      "provider": "ferryhopper",
      "price": { "amount": 96.0, "currency": "EUR" },
      "priceUrl": "https://www.ferryhopper.com/…",
      "priceObservedAt": "2026-12-17T10:05:00+01:00"
    }
  ],
  "extraCosts": [{ "description": "bagaglio da stiva", "amount": { "amount": 35.0, "currency": "EUR" } }]
}
```

Gli orari e i prezzi dell'esempio sono fittizi: servono solo a mostrare il formato.
