---
name: trip-feasibility
description: Valuta fattibilità, rischi e livello di stress di un viaggio o di un'opzione già trovata (scali brevi, biglietti separati, cambi di aeroporto o stazione, attese e arrivi notturni, viaggi molto lunghi, bambini o mobilità ridotta) e suggerisce come renderlo più sicuro. Usala quando l'utente chiede "ce la faccio?", "è rischioso?", "quanto è stressante?" o vuole un parere su un itinerario trovato altrove.
---

# Parere su fattibilità e stress

## 1. Porta l'itinerario nel formato `Journey`

Segui il formato di `skills/journey-planner/references/journey-format.md`. Gli orari forniti dall'utente hanno `provider: "utente"`. Chiedi solo ciò che serve davvero:
- orari con il fuso (o almeno la città, per dedurlo);
- se le tratte sono sullo stesso biglietto (`ticketGroup`);
- bagagli da stiva, età dei bambini, mobilità ridotta.

## 2. Valuta con il tool

Chiama `evaluate_journeys` con l'itinerario (e le eventuali alternative) e `profiles: ["low_stress"]`. Non stimare lo stress a mente.

## 3. Come leggere il risultato

| Stress | Livello |
|---|---|
| 0–20 | basso |
| 21–40 | moderato |
| 41–60 | alto |
| 61–80 | molto alto |
| 81–100 | estremo |

| Coincidenza | Significato |
|---|---|
| `impossible` | la tratta successiva parte prima dell'arrivo |
| `critical` | meno tempo di quello necessario (uscita, trasferimento, imbarco) |
| `tight` | margine sotto il 50% del tempo necessario |
| `ok` | margine adeguato |
| `long` | attesa oltre 6 ore (`overnight` = attraversa la notte) |

Verdetto: `feasible`, `feasible_with_caveats`, `not_recommended`, `not_feasible`.

Biglietti "hidden city" (`hiddenCity: true`): almeno "fattibile con riserva"; con bagaglio da stiva "sconsigliato", perché il bagaglio prosegue fino alla destinazione finale del biglietto.

## 4. Il parere

1. Verdetto in una frase, con il punteggio di stress.
2. I 2–3 fattori che pesano di più (dal campo `factors`), spiegati in parole semplici.
3. Come ridurre il rischio, partendo dai suggerimenti del tool: biglietto unico, scalo più lungo, partenza precedente, notte in hotel vicino al nodo, tariffa flessibile, solo bagaglio a mano, transfer prenotato per arrivi notturni.
4. Cosa il tool **non sa**: ritardi reali, scioperi, meteo, controlli di frontiera, chiusura serale di stazioni e aeroporti. Suggerisci di verificarli; per l'Italia gli scioperi dei trasporti sono sul calendario ufficiale del Ministero: https://scioperi.mit.gov.it

Stress e tempi minimi sono **euristiche documentate** (ADR 0002), non probabilità statistiche: non presentarli come percentuali di successo.
