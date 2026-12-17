# Guida all'uso di travel-with-ai

## In breve

travel-with-ai aiuta Claude a **organizzare il viaggio verso una o più mete**:
- cerca voli, treni, bus, traghetti e combinazioni insolite;
- dice prezzo (con la fonte), durata, comfort, stress e se il viaggio è fattibile;
- trova dove dormire per tutto il gruppo, vicino alle mete.

**Non prenota e non paga**: ti dà sempre il link per prenotare o per verificare. Un prezzo che non conosce non lo inventa: ti dice dove controllarlo.

## Dove usarlo

| App | Funziona | Consiglio |
|---|---|---|
| **Claude Code** (terminale) e **scheda Code di Claude Desktop** | tutto | la scelta migliore |
| **Cowork** (Claude Desktop) | tutto; il server locale richiede Node.js sul computer | consigliato |
| **Chat di Claude Desktop** | skill e connettori; il server locale va installato come estensione | ok, con un passo in più |
| **claude.ai nel browser** | solo skill e connettori, niente server locale | limitato |

## Prima di iniziare

1. Un account Claude. Plugin e connettori personalizzati in Desktop richiedono in genere un piano a pagamento.
2. Per Claude Code e Cowork: **Node.js 22 o successivo** ([nodejs.org](https://nodejs.org), versione LTS). Per la chat di Desktop non serve: l'estensione usa il Node incluso nell'app.
3. Accesso al repository `mdebiasi00/travel-with-ai`: è privato, quindi il computer o l'account Claude deve poterlo leggere.

## Installazione

### A. Claude Code (terminale o scheda Code di Desktop)

1. In una sessione di Claude Code scrivi:
   ```
   /plugin marketplace add mdebiasi00/travel-with-ai
   /plugin install travel-with-ai@travel-with-ai-local
   ```
   Finché le modifiche non sono su `main`, aggiungi il branch al primo comando: `mdebiasi00/travel-with-ai#feat/bozza-plugin`.
   Nella scheda Code di Desktop puoi fare lo stesso dal pulsante **+** accanto al campo del messaggio → **Aggiungi plugin**.
2. Claude Code può chiederti il **contatto per gli orari dei mezzi pubblici**: è facoltativo. Inserisci la tua email o l'indirizzo del progetto se vuoi gli orari di treni, bus e traghetti; altrimenti lascia vuoto.
3. Scrivi `/mcp` e controlla che risultino collegati `travel`, `kiwi`, `skiplagged`, `ferryhopper` e `trivago`. Se trivago chiede un accesso, seguilo da lì.
4. Scrivi `/travel-help`: Claude ti spiega cosa può fare e controlla che tutto sia collegato.

I server partono da soli a ogni sessione: non devi avviare nulla.

### B. Cowork (Claude Desktop)

1. Apri **Cowork** → **Personalizza** → **Sfoglia plugin** → **+** → **Aggiungi marketplace da GitHub**.
2. Inserisci `mdebiasi00/travel-with-ai`. Essendo privato, Claude ti chiederà di collegare GitHub e di dare accesso al repository alla Claude GitHub App.
3. Installa **travel-with-ai**.
4. Nella pagina del plugin, collega i connettori **Kiwi.com, Skiplagged, Ferryhopper e trivago**.
5. Avvia una nuova sessione Cowork e scrivi `/travel-with-ai:travel-help`.

Cowork non chiede il contatto per gli orari dei mezzi pubblici: quella funzione resta spenta, il resto funziona.

### C. Chat di Claude Desktop

La chat ignora i server locali dei plugin, quindi servono due passi:

1. **Plugin** (skill e connettori): come nella sezione B, dallo stesso account. Poi collega i connettori in **Impostazioni → Connettori**.
2. **Estensione** (il server locale): fai doppio clic su `travel-with-ai-0.2.0.mcpb`, oppure vai in **Impostazioni → Estensioni → Impostazioni avanzate → Installa estensione…** e scegli il file. Il campo "contatto" è facoltativo.

Il file `.mcpb` si crea con `cd mcp-server && npm install && npm run pack:desktop`, e finisce in `release/`.

**Attenzione:** nella chat il blocco automatico delle prenotazioni non è attivo, perché la chat ignora gli hook. Claude segue comunque la regola di non prenotare, ma se ti propone di farlo rifiuta.

## Primo utilizzo

Prova uno di questi:

- `/plan-journey Milano → Napoli, 12 febbraio, 2 adulti`
- `/find-stay vicino al Colosseo, 14-16 giugno, 2 adulti e un bambino di 4 anni`
- `/wild-routes Torino → Palermo senza aerei, a maggio`
- "Ce la faccio con un'ora di scalo a Monaco e biglietti separati?"

In Cowork i comandi hanno il prefisso: `/travel-with-ai:plan-journey`.

## Buone pratiche

1. **Dai subito i dati che contano**: partenza, mete, date e flessibilità, chi viaggia (età dei bambini), bagagli da stiva, animali, esigenze di mobilità.
2. **Di' cosa conta di più**: prezzo, comodità, velocità, poco stress, avventura.
3. **Verifica prima di prenotare**: i prezzi cambiano; usa i link che il plugin ti dà.
4. **Coincidenze strette con biglietti separati**: se il plugin le segnala come rischiose, credici.
5. **Biglietti "hidden city"** (Skiplagged): solo andata e solo bagaglio a mano; molte compagnie li vietano.
6. **Isole e linee locali**: le fonti possono non avere tutti i traghetti; chiedi anche gli orari dei mezzi pubblici e controlla sul sito dell'operatore.

## Cosa aspettarti dalle fonti

| Fonte | Cosa dà | Da sapere |
|---|---|---|
| Kiwi.com | voli con prezzo totale e link | combina compagnie su biglietti separati |
| Skiplagged | voli, date flessibili, mete "ovunque", hotel | prezzi approssimati; propone hidden city |
| Ferryhopper | traghetti con prezzi | alcune linee locali (es. Napoli–Ischia in inverno) mancano |
| trivago | hotel per raggio dalla meta | prezzi dai siti di prenotazione |
| Orari open data | treni, bus e traghetti di linea | niente prezzi; serve il contatto |
| Link di verifica | Google Voli, Skyscanner, Kayak, Booking.com, Airbnb… | li apri tu, nel tuo browser |

## Domande frequenti

- **Posso prenotare dal plugin?** No: per scelta. Ti dà il link.
- **Perché un prezzo è "non disponibile"?** Perché la fonte non lo fornisce, e il plugin non stima i prezzi. Segui il link di verifica.
- **Posso usare il mio account Google per Google Voli?** No: Google Voli non ha un'API. Il plugin ti dà il link già impostato.
- **Quanto costa?** Le fonti incluse sono gratuite; consumi solo il tuo piano Claude.

Per chi sviluppa: [guida ai test](testing.md) e prova con dati veri con `npm run live-check`.
