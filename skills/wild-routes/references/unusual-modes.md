# Catalogo dei mezzi insoliti

Spunti per comporre percorsi originali. **Nessun orario o prezzo qui è un dato**: ogni tratta va verificata con un tool o sul sito del fornitore.
Colonna "Fonte": *ricerca* = verificato nella ricerca di dicembre 2026 (`docs/research/2026-12-fonti-dati.md`); *noto* = conoscenza generale, da riconfermare.

| Mezzo | Dove ha senso | Come verificare | Vincoli tipici | Stress tipico | Fonte |
|---|---|---|---|---|---|
| Treno notte con cuccetta | Europa (Nightjet, European Sleeper, Intercity Notte, treni notte scandinavi e balcanici) | `search_public_transport` con `NIGHT_RAIL`, poi sito dell'operatore | posti limitati, prezzi variabili, sicurezza dei bagagli | basso-moderato con cuccetta, alto seduti | noto |
| Traghetto lungo con cabina | Mediterraneo, Adriatico, Mare del Nord, Baltico | server `ferryhopper` | orari stagionali, check-in anticipato, mare mosso | basso con cabina | ricerca |
| Postale costiero o battello di linea | fiordi norvegesi, laghi alpini, Danubio, isole minori | `search_public_transport` con `FERRY`, sito dell'operatore | lento, stagionale | basso | noto |
| Auto in relocation a 1 €/giorno | Europa, Australia, Nuova Zelanda, Nord America | link a Imoova, Transfercar e simili | date e chilometri rigidi, offerte last minute, sola andata | moderato (guida lunga) | ricerca |
| Passaggio in auto condivisa | Europa (BlaBlaCar) | link al sito | disponibilità incerta, orari del conducente | moderato | ricerca |
| Bus di linea locale attraverso un confine | zone di frontiera, Alpi (autopostali), Balcani | `search_public_transport` con `BUS`/`COACH` | coincidenze rade, pochi orari serali | moderato-alto | noto |
| Treni panoramici e a cremagliera | Alpi (Bernina, Glacier), Norvegia | `search_public_transport`, sito dell'operatore | prenotazione obbligatoria in alta stagione | basso | noto |
| Volo regionale minuscolo o idrovolante | isole scozzesi (Loganair, tra cui il volo di linea più breve del mondo, Westray–Papa Westray), Maldive, Canada | server `kiwi` se lo copre, sito del vettore | bagaglio ridotto, cancellazioni per meteo | moderato | noto |
| Bici più treno | ciclovie EuroVelo, treni regionali con posto bici | `search_public_transport`, regole bici dell'operatore | prenotazione posto bici, meteo, allenamento | moderato | noto |
| Nave cargo con passeggeri | rotte oceaniche | agenzie specializzate (solo link) | settimane di viaggio, pochi posti (spesso ≤ 12), limiti d'età, settore in forte calo | alto per l'incertezza | ricerca |
| Barca a vela come equipaggio | Mediterraneo, traversate atlantiche stagionali | piattaforme di crew finding (solo link) | esperienza richiesta, date dipendenti dal meteo | alto | noto |
| Jet privato "empty leg" | rotte tra aeroporti business | piattaforme di charter (solo link) | partenza che può cambiare o saltare all'ultimo | alto per l'incertezza | noto |

## Idee di combinazioni

- **Zero voli verso un'isola**: treno notte → traghetto con cabina → bus locale.
- **Costo minimo**: auto in relocation verso la città hub → bus notturno → traghetto con posto ponte.
- **Collezione di mezzi**: treno ad alta velocità → funicolare → battello → bici.
- **Record**: il volo più breve, la tratta ferroviaria più alta, la traversata più lunga.

Ogni combinazione va passata a `evaluate_journeys`, che la valuta come tutte le altre: stress, coincidenze, verdetto.
