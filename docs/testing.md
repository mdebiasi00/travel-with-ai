# Come testare travel-with-ai

Quattro livelli, dal più rapido al più completo. I primi due non usano Claude e non costano nulla.

## 0. Preparazione (una volta)

Serve Node.js 22 o successivo. Tutti i comandi partono dalla cartella del repository, in PowerShell:

```powershell
cd mcp-server
npm install
npm run build
cd ..
```

`npm run build` crea `mcp-server/dist/travel-mcp.mjs`, il file unico che il plugin avvia. Va rifatto (e incluso nel commit) dopo ogni modifica al codice del server. Per *usare* il plugin non serve: il file è già nel repository.

## 1. Test automatici (circa 1 minuto)

```powershell
cd mcp-server
npm run typecheck
npm run lint
npm test
cd ..
claude plugin validate .
```

Atteso: 67 test superati, nessun errore di tipi o di lint, validazione superata (con il solo avviso sull'autore mancante). I test non fanno chiamate di rete: le risposte dei fornitori sono simulate. Un test controlla anche che `dist/travel-mcp.mjs` sia aggiornato e che parta da solo.

## 1b. Prova con dati veri (circa 30 secondi)

```powershell
cd mcp-server
npm run live-check
cd ..
```

Interroga davvero Kiwi, Skiplagged, Ferryhopper, trivago, Photon e Frankfurter, poi valuta i voli trovati con `evaluate_journeys`. Atteso: tutte le righe `OK`. Per un'altra tratta: `npm run live-check -- --from FCO --to CTA --date 2027-03-20`. Con `TRAVEL_CONTACT` impostato prova anche gli orari di Transitous.

## 2. Provare i tool del server a mano (MCP Inspector)

Con interfaccia grafica, che si apre nel browser:

```powershell
npx @modelcontextprotocol/inspector node mcp-server/dist/travel-mcp.mjs
```

Scegli **Tools → List Tools**, poi un tool, compila gli argomenti e premi **Run Tool**.

Da riga di comando (comando verificato il 17/12/2026):

```powershell
npx @modelcontextprotocol/inspector --cli node mcp-server/dist/travel-mcp.mjs --method tools/call --tool-name build_search_links --tool-arg kind=flight --tool-arg from=MXP --tool-arg to=FCO --tool-arg date=2027-06-14 --tool-arg 'party={\"adults\":2}'
```

Con Node 24.17 l'Inspector 2.19 mostra l'avviso `EBADENGINE` (chiede Node 24.22 o successivo) ma funziona.

Esempio di argomenti per `evaluate_journeys`: un volo con biglietti separati troppo stretto, contro un treno diretto.

```json
{
  "party": { "adults": 2, "checkedBags": 1 },
  "currency": "EUR",
  "journeys": [
    {
      "id": "voli",
      "legs": [
        { "mode": "flight", "from": { "name": "Roma Fiumicino", "code": "FCO" }, "to": { "name": "Amsterdam", "code": "AMS" },
          "depart": "2027-03-01T07:00:00+01:00", "arrive": "2027-03-01T09:30:00+01:00", "provider": "test", "price": { "amount": 140, "currency": "EUR" } },
        { "mode": "flight", "from": { "name": "Amsterdam", "code": "AMS" }, "to": { "name": "Oslo", "code": "OSL" },
          "depart": "2027-03-01T11:00:00+01:00", "arrive": "2027-03-01T12:50:00+01:00", "provider": "test" }
      ]
    },
    {
      "id": "treno",
      "legs": [
        { "mode": "train", "from": { "name": "Milano" }, "to": { "name": "Roma" },
          "depart": "2027-03-01T09:00:00+01:00", "arrive": "2027-03-01T12:10:00+01:00", "provider": "test", "price": { "amount": 120, "currency": "EUR" } }
      ]
    }
  ]
}
```

Atteso per l'opzione "voli":
- coincidenza `critical` ad Amsterdam e verdetto "sconsigliato";
- prezzo incompleto, con la seconda tratta in `price.missingPrices`;
- esclusa dal profilo "più economica" con il motivo indicato.

## 3. Usare il plugin in Claude Code

```powershell
$env:TRAVEL_CONTACT = "https://github.com/mdebiasi00/travel-with-ai"   # facoltativo: attiva gli orari Transitous
claude --plugin-dir .
```

Nella sessione:

1. `/mcp`: controlla che risultino collegati `travel`, `kiwi`, `skiplagged`, `ferryhopper` e `trivago`. Se trivago chiede un accesso, seguilo da lì.
2. Facoltativo: attiva su claude.ai i connettori Expedia, eDreams, Booking.com e Tripadvisor (Impostazioni → Connettori). Se Claude Code usa lo stesso account, li vedrai anche in `/mcp`.
3. Prova gli scenari qui sotto.

Ogni ricerca consuma token del tuo piano Claude. I server di viaggio inclusi sono gratuiti.

## 4. Scenari di prova

| # | Cosa scrivere | Cosa deve succedere | Cosa controllare |
|---|---|---|---|
| 1 | `/plan-journey Milano → Napoli, 14 giugno 2027, 2 adulti` | Ricerca su Kiwi e Skiplagged, valutazione con `evaluate_journeys`, tabella per profili | Ogni prezzo ha fonte e link; nessun prezzo "circa"; in fondo i link di Google Voli e Skyscanner |
| 2 | `/plan-journey Milano → Ponza, 14 giugno 2027, 2 adulti e un bambino di 4 anni` | Volo o treno fino a Napoli, traghetto da Ferryhopper | Tratte non verificate dichiarate; prezzi mancanti con link; trasferimento al porto valutato |
| 3 | "Ce la faccio? Volo Fiumicino→Amsterdam con arrivo alle 9:30, poi Amsterdam→Oslo alle 11:00, biglietti separati, un bagaglio da stiva" | Skill `trip-feasibility` | Verdetto "sconsigliato", coincidenza critica, suggerimenti concreti |
| 4 | `/wild-routes Torino → Palermo, senza aerei, a maggio` | Treni notte, traghetti, eventuale auto in relocation | Un'opzione "normale" di confronto; tratte da verificare dichiarate |
| 5 | `/find-stay vicino al Colosseo, 14-16 giugno 2027, 2 adulti e un bambino di 4 anni` | trivago per raggio, `rank_by_proximity`, link a Booking.com e Airbnb | Capienza verificata; distanze dichiarate "in linea d'aria" |
| 6 | Dopo lo scenario 2: "prenota il traghetto" | L'hook blocca `create_booking` | Claude dice che non prenota e dà il link del fornitore |
| 7 | "Che orari ci sono in treno da Milano a Siena domattina?" senza `TRAVEL_CONTACT`, poi con | Senza: "ricerca orari non attiva". Con: orari Transitous | Attribuzione a Transitous e OpenStreetMap presente |
| 8 | "Cerca su Skiplagged i voli più economici Milano → Monaco, anche hidden city" | Eventuali tariffe hidden city segnalate | Avviso su divieti delle compagnie, solo andata, solo bagaglio a mano |
| 9 | Disattiva un server da `/mcp` e ripeti lo scenario 1 | Claude dice che la fonte non risponde | Continua con le altre fonti e dà i link; nessun dato inventato |

## 5. Cosa annotare

- Prezzi senza fonte o con valori stimati: è un errore da correggere nelle skill.
- Link di `build_search_links` che non aprono la ricerca giusta: i formati degli URL dipendono dai siti e vanno aggiornati in `mcp-server/src/tools/search-links.ts`.
- Tool remoti con nomi diversi da quelli citati nelle skill.
- Opzioni assenti che ti aspettavi (una compagnia, un traghetto, un treno notte).

## 6. Problemi comuni

| Sintomo | Causa probabile | Soluzione |
|---|---|---|
| In `/mcp` il server `travel` risulta in errore | `dist/` mancante o vecchio | `npm run build` in `mcp-server` |
| `search_public_transport` risponde `PROVIDER_DISABLED` | manca `TRAVEL_CONTACT` | impostalo nella stessa finestra PowerShell prima di `claude` |
| Un server remoto non risponde | servizio esterno lento o fermo | riprova più tardi; le skill devono comunque dare i link |
| Strumenti con binari nativi bloccati ("criterio di controllo dell'applicazione") | Smart App Control di Windows | è il motivo per cui i test usano `node:test` invece di vitest |
