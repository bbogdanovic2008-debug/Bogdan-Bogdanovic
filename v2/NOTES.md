# Verzija 2: plan i stanje (rad pauziran 28.12.2026)

Verzija 1 (`src/`) ostaje netaknuta, da mogu da se uporede. Verzija 2 pravi poseban fajl `dist/karadjordje-v2.html`.

## Izgled
Tamna vinska i klupska crvena, zlatna slova (Forum, klasa `.foil`), tekst Onest. Boje i fontovi: `v2/src/tokens.css`.
Pravi grb (štit, zlatna ivica, plava zvezda, dijagonala „ВОЈВОДИНА", 1914) crta se kao SVG `#crest`, viewBox 0 0 139 200.

## Stadion prema fotografiji iz vazduha (fkvojvodina.rs, „Karađorđe kroz decenije")
- Zapad: 8 sektora × 24 sedišta × 21 red, bez 34 kod izlaza = 3.998. Sa ložom 149 i galerijama 67 i 88 to je 4.302, kao na sajtu kluba. Krov ne pokriva severni kraj.
- Istok: I1–I7, 36 sedišta × 11 redova = 2.772. Niska prava tribina, krajevi blago zakrivljeni.
- Sever 3.994: visok, dole beton, gore crvena sedišta, žuta stepeništa. Jug 3.480: odvojeni sivi i crveni blokovi, tunel za igrače, gosti.
- Semafor je na jugoistoku. Iza zapada su zgrade sa crvenim krovovima, na istoku parking i Spens.

## Delovi (plan, kod još nije napisan; gotovi su samo tokens.css i ove beleške)
- `surroundings.js`: grad, reflektori, nebo, dan i sumrak
- `matches.js`, `tickets.js`: prave utakmice i cene iz sezone 2026/27, veza ka zvaničnoj prodaji
- `content.js`, `sections.js`: utakmice, tabela, tim, istorija stadiona, klub, vesti, karte, ćirilica/latinica
- Glavni deo: `seats.js`, `stadium.js`, `app.js`, `index.html`, build za v2, provera

Oznaka „Konceptni redizajn. Nije zvanični sajt FK Vojvodina." ostaje u podnožju.
