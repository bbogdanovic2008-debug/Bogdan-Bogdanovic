# Stadion Karađorđe 3D

Konceptni sajt za izbor sedišta: ceo stadion → zapadna tribina → sektor → sedište → pogled sa mesta → karta.
Nije zvanični sajt FK Vojvodina. Cene, zauzetost i raspored sedišta su primeri, ništa se ne naplaćuje.

    npm install
    npm run dev     # http://localhost:5173
    npm run build   # public/ za hosting i dist/karadjordje-3d.html, jedan fajl koji radi bez servera

| Fajl | Šta radi |
| --- | --- |
| `src/seats.js` | raspored sedišta, cene i zauzetost (ovde se kasnije povezuje pravi API) |
| `src/stadium.js` | 3D model stadiona i sedišta |
| `src/surroundings.js` | reflektori, semafor, golovi, nebo, drveće, grad |
| `src/app.js` | kamera, klikovi, tastatura, prikazi |
| `src/tickets.js` | „Moje karte", čuva se u pregledaču |

## Verzija 2

Izvor je u `v2/`, a ista komanda (`node build.mjs`) pravi i `dist/karadjordje-v2.html`. Detalji: `v2/NOTES.md`.
