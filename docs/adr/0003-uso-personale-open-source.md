# ADR 0003 — Progetto personale e open source

- **Stato**: accettata
- **Data**: 2026-12-17

## Contesto

Alcune fonti gratuite trovate nella ricerca ([docs/research/2026-12-fonti-dati.md](../research/2026-12-fonti-dati.md)) cambiano disponibilità secondo l'uso del progetto:

- **Transitous** (orari dei mezzi pubblici): consentito solo a progetti open source e non commerciali, con User-Agent che contiene un contatto, attribuzione visibile e traffico leggero (oltre ~720 ricerche al giorno va contattato il team).
- **Open-Meteo** (meteo, utile per la futura fase itinerario): piano gratuito solo per uso non commerciale.
- Le affiliazioni (Travelpayouts, Booking.com, Hostelworld, Omio) servono solo per guadagnare commissioni o per accedere ad API riservate ai partner.

## Decisione

travel-with-ai è un progetto **personale e open source**, rilasciato con licenza **MIT**, senza scopi commerciali.

## Conseguenze

- **Transitous** è utilizzabile. Si attiva da solo quando è impostato `TRAVEL_CONTACT` (email o URL del repository) e si spegne con `TRAVEL_ENABLE_TRANSITOUS=0`. Il contatto non ha un valore predefinito: lo imposta chi usa il plugin.
- Per rispettare le condizioni di Transitous:
  - il codice va pubblicato con la licenza open source (prima della pubblicazione sono ammessi test leggeri);
  - l'attribuzione è nell'output di `search_public_transport` e nel README;
  - il server limita le ricerche a 700 ogni 24 ore e le tiene in cache per 10 minuti.
- **Open-Meteo** gratuito è ammesso quando si farà la fase itinerario.
- **Nessuna affiliazione**: i link vanno direttamente ai siti dei fornitori.
- **Fonti non ufficiali** (scraping di Airbnb o Google Flights): i termini d'uso dei siti valgono anche per uso personale. Restano fuori dal default; ciascuna potrà essere aggiunta solo come scelta esplicita dell'utente, con un ADR dedicato.
- **Se un giorno il progetto diventasse commerciale**: sostituire Transitous e Open-Meteo gratuito, poi riprendere la fase 3 della ricerca (Distribusion o Busbud, affiliazioni).
