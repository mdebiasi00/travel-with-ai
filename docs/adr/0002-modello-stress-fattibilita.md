# ADR 0002 — Modello euristico di stress, comfort e fattibilità

- **Stato**: proposta (bozza 0.1.0)
- **Data**: 2026-12-17
- **Codice**: `mcp-server/src/scoring/` (costanti in `rules.ts`)

## Contesto

L'utente vuole un parere sulla **fattibilità** e sulla **buona riuscita** di ogni opzione e un **livello di stress** che tenga conto di scali brevi, distanze, durata, orari e composizione del gruppo. Non abbiamo ancora dati statistici (ritardi reali, tempi minimi di coincidenza ufficiali). Servono quindi regole **deterministiche, spiegabili e tarabili**.

## Decisione

### Coincidenze

Per ogni cambio tra due tratte principali (le tratte a piedi sono assorbite nel trasferimento):

`tempo necessario = (uscita dal mezzo + trasferimento + imbarco sul successivo) × fattore del gruppo`

- **Uscita**: volo 25' senza bagagli, 45' con bagagli. Zero se si resta in transito sullo stesso biglietto. Traghetto 15'.
- **Trasferimento**: 0 se è lo stesso nodo (stesso codice, stesso nome o distanza ≤ 500 m). Altrimenti la durata delle tratte a piedi, oppure `15' + 2,5'/km` in linea d'aria, oppure 45' se mancano le coordinate (stima segnalata come incerta).
- **Imbarco**: volo protetto 60' (tempo minimo di coincidenza tipico); volo con biglietto separato 75', o 105' con bagagli; treno 5'/10'; bus 5'/10'; traghetto 30'/45'; ritiro auto 30–45'. Valori completi in `rules.ts`.
- **Fattore del gruppo**: ×1,25 con mobilità ridotta, ×1,15 con bambini sotto i 6 anni.

Classificazione: `impossible` (attesa < 0), `critical` (sotto il necessario), `tight` (sotto 1,5 volte il necessario), `ok`, `long` (oltre 6 h), con il flag `overnight` se l'attesa attraversa la fascia 01–05.

### Stress (0–100)

Somma di punti per fattore, moltiplicata (×1,15 bambini piccoli, ×1,2 mobilità ridotta) e limitata a 100:

| Fattore | Punti |
|---|---|
| Coincidenza impossibile / critica / tirata / lunga | 40 / 25 / 12 / 4 |
| Attesa notturna | 10 |
| Biglietti separati tra mezzi con biglietto (+5 con bagagli e voli) | 8 |
| Cambio di nodo / trasferimento non stimabile | 6 / 4 |
| Ogni cambio | 3 |
| Animali / bici, per ogni cambio | 3 / 2 per unità |
| Durata oltre 6 h | 1,5 per ora, massimo 20 |
| Partenza prima delle 6 / arrivo tra le 23 e le 5 (ora locale) | 5 / 6 |
| Notte in viaggio senza cuccetta | 8 |
| Bus oltre 8 h / guida oltre 4 h | 5 / 6 |
| Tratta non verificata da un tool | 5 |

Livelli: 0–20 basso, 21–40 moderato, 41–60 alto, 61–80 molto alto, 81–100 estremo.

### Fattibilità

- `not_feasible`: almeno una coincidenza impossibile.
- `not_recommended`: coincidenza critica con biglietti separati.
- `feasible_with_caveats`: coincidenza critica protetta, tirata con biglietti separati, attesa notturna, trasferimento non stimabile, tratte non verificate o stress oltre 60.
- `feasible`: tutti gli altri casi.

### Comfort (0–100) e classifiche

Media del comfort di base per mezzo, pesata sulla durata, corretta per classe e cuccetta, meno 4 punti per ogni cambio. Le classifiche per profilo usano una normalizzazione min-max di prezzo, durata, stress, comfort e originalità con pesi fissi per profilo (`rank.ts`). Le opzioni non fattibili sono escluse; quelle sconsigliate restano, con il punteggio ridotto del 40%.

## Perché così

- **Spiegabile**: ogni punto di stress ha un codice e una frase; l'utente vede perché.
- **Prudente**: in assenza di informazioni (biglietto, coordinate) si assume il caso peggiore e lo si dichiara.
- **Tarabile**: tutte le soglie stanno in un unico file e sono coperte da test.

## Limiti noti

- Non sono **probabilità**: le skill non devono presentarle come percentuali di successo.
- I tempi minimi di coincidenza reali variano per aeroporto e terminal (dati OAG o Cirium, a pagamento).
- I ritardi reali per volo o tratta non sono considerati: con AeroDataBox o FlightAware si potrà stimare la probabilità di perdere una coincidenza.
- Il comfort non usa ancora recensioni né configurazioni reali dei posti.

## Prossimi passi

1. Raccogliere 20–30 viaggi reali, con il giudizio dei viaggiatori, e tarare i pesi.
2. Integrare le statistiche di puntualità per le tratte aeree.
3. Tempi di trasferimento reali tra nodi (Transitous o Google Routes) al posto della stima in linea d'aria.
