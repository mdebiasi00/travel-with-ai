---
name: wild-routes
description: Propone modi insoliti, avventurosi o volutamente "assurdi" ma realizzabili per raggiungere una meta, combinando mezzi strani (treni notte, traghetti e battelli, auto in relocation a 1 €/giorno, passaggi condivisi, bici più treno, voli regionali minuscoli, cargo) e valutandone stress e fattibilità. Usala quando l'utente chiede opzioni originali o creative, il modo più strano o avventuroso di arrivare, o di evitare l'aereo.
---

# Percorsi insoliti

Obiettivo: opzioni **sorprendenti ma oneste**. Ogni tratta è verificata con un tool, oppure è dichiarata come da verificare.

## Principi

1. **Creatività sì, invenzioni no.** Orari e prezzi vengono dai tool o da fonti dichiarate. Una tratta plausibile ma non verificata entra con `verified: false` ed è segnalata come "da verificare"; il prezzo compare solo se è noto da una fonte, altrimenti si dà il link dove verificarlo (`build_search_links`).
2. **Fattibilità sempre.** Anche l'opzione più strana passa da `evaluate_journeys`.
3. **Trasparenza sui vincoli.** Le relocation hanno date rigide, i cargo richiedono settimane, i passaggi condivisi sono incerti: dillo subito.

## Procedura

1. Leggi il catalogo in [references/unusual-modes.md](references/unusual-modes.md) e scegli i mezzi plausibili per la tratta: area geografica, stagione, durata accettabile.
2. Verifica ciò che si può verificare:
   - treni notte: `search_public_transport` con `transitModes: ["NIGHT_RAIL"]`;
   - traghetti: server `ferryhopper`, oppure `search_public_transport` con `["FERRY"]`;
   - collegamenti locali tra un mezzo e l'altro: `search_public_transport`;
   - voli insoliti: Skiplagged per mete "ovunque" (`sk_destinations_anywhere`), voli premio con miglia (`sk_award_search`) e biglietti "hidden city" (sempre con `hiddenCity: true` e i rischi spiegati).
3. Componi 3–6 opzioni, ognuna con una riga "perché è interessante" (panorama, record, avventura, costo ridicolo, zero voli).
4. Valuta con `evaluate_journeys` e `profiles: ["adventurous", "low_stress", "cheapest"]`.
5. Presenta per ogni opzione: tratte, originalità, stress, verdetto, cosa resta da verificare e link. Metti a confronto almeno un'opzione "normale", così il prezzo dell'avventura è chiaro.

## Limiti da non superare

- Niente suggerimenti illegali o pericolosi: passaggi su mezzi non autorizzati, attraversamenti di frontiera non ufficiali, autostop con minori.
- Con bambini, mobilità ridotta o animali, filtra i mezzi incompatibili prima di proporli.
- **Mai inventare** orari, prezzi o disponibilità, nemmeno per rendere l'opzione più divertente.
