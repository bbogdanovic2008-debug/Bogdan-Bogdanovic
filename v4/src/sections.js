import { MATCHES, PRICES, NO_PRICE, NO_TIME, OFFICIAL_SALES, fmtDate } from './matches.js';
import * as C from './content.js';

const MON = ['januara', 'februara', 'marta', 'aprila', 'maja', 'juna', 'jula', 'avgusta', 'septembra', 'oktobra', 'novembra', 'decembra'];
const parts = (iso) => iso.split('-').map(Number);
const day = (iso) => parts(iso)[2];
const month = (iso) => MON[parts(iso)[1] - 1];
const short = (iso) => `${day(iso)}. ${parts(iso)[1]}.`;
const money = (n) => String(n).replace(/\B(?=(\d{3})+$)/g, '.');
const ROMAN = ['', 'I', 'II', 'III'];
const roman = (n) => `<span class="notranslit">${ROMAN[n]}</span>`;
const ext = (url, text, cls = '') => `<a class="${cls}" href="${url}" target="_blank" rel="noopener">${text}</a>`;

function daysTo(iso) {
  const [y, m, d] = parts(iso);
  const now = new Date();
  return Math.round((Date.UTC(y, m - 1, d) - Date.UTC(now.getFullYear(), now.getMonth(), now.getDate())) / 864e5);
}
const danaWord = (n) => (n % 10 === 1 && n % 100 !== 11 ? 'dan' : 'dana');

function priceRange(cat) {
  const p = PRICES[cat];
  if (!p) return NO_PRICE;
  const v = Object.values(p);
  return `${money(Math.min(...v))} do ${money(Math.max(...v))} dinara`;
}

/* ---------- Crtež stadiona: ista geometrija za veliki plan i za godine ---------- */
const CX = 450, YN = 400, YS = 780;
const pt = (cy, r, a) => `${(CX + r * Math.cos(a * Math.PI / 180)).toFixed(1)} ${(cy + r * Math.sin(a * Math.PI / 180)).toFixed(1)}`;
const ring = (cy, r1, r2, a1, a2) =>
  `M${pt(cy, r1, a1)}A${r1} ${r1} 0 0 1 ${pt(cy, r1, a2)}L${pt(cy, r2, a2)}A${r2} ${r2} 0 0 0 ${pt(cy, r2, a1)}Z`;
const arcs = (cy, rs, a1, a2) => rs.map((r) => `M${pt(cy, r, a1)}A${r} ${r} 0 0 1 ${pt(cy, r, a2)}`).join('');
const spokes = (cy, r1, r2, as) => as.map((a) => `M${pt(cy, r1, a)}L${pt(cy, r2, a)}`).join('');
const steps = (a, b, s) => { const o = []; for (let i = a; i <= b + 1e-6; i += s) o.push(+i.toFixed(2)); return o; };
const oval = (r) => `M${CX - r} ${YN}A${r} ${r} 0 0 1 ${CX + r} ${YN}V${YS}A${r} ${r} 0 0 1 ${CX - r} ${YS}Z`;

const SOUTH_BLOCKS = [[8, 27], [30, 49], [52, 71], [74, 85], [95, 106], [109, 128], [131, 150], [153, 172]];
const G = {
  pitch: 'M297 354H603V826H297Z',
  marks: `M297 590H603M${CX - 41} 590a41 41 0 1 0 82 0a41 41 0 1 0 -82 0`
    + 'M359 354V428H541V354M409 354V379H491V354M359 826V752H541V826M409 826V801H491V826'
    + 'M417 428A41 41 0 0 0 483 428M417 752A41 41 0 0 1 483 752',
  goals: 'M434 354V343H466V354M434 826V837H466V826',
  track: [164, 171, 178, 185, 192, 199, 206].map(oval).join(''),
  west: { fill: 'M112 376H222V804H112Z', rows: steps(120, 216, 8).map((x) => `M${x} 376V804`).join(''), aisles: steps(429.5, 750.5, 53.5).map((y) => `M112 ${y}H222`).join('') },
  roof: 'M98 428H190V816H98Z',
  roofLines: steps(460, 784, 32.4).map((y) => `M98 ${y}H190`).join('') + 'M144 428V816',
  east: { fill: 'M678 372Q676 590 678 808L734 818Q742 590 734 362Z', rows: steps(686, 728, 8).map((x) => `M${x} ${372 - (x - 678) * 0.18}Q${x + (x - 686) * 0.1} 590 ${x} ${808 + (x - 678) * 0.18}`).join(''), aisles: [435, 497, 559, 621, 683, 745].map((y) => `M678 ${y}H738`).join('') },
  north: { fill: ring(YN - 34, 232, 346, 184, 356), rows: arcs(YN - 34, steps(240, 338, 8), 184, 356), aisles: spokes(YN - 34, 232, 346, steps(201.2, 338.8, 17.2)) },
  south: { fill: SOUTH_BLOCKS.map(([a, b]) => ring(YS + 34, 232, 312, a, b)).join(''), rows: SOUTH_BLOCKS.map(([a, b]) => arcs(YS + 34, steps(240, 304, 8), a, b)).join(''), aisles: '' },
  tunnel: `M436 ${YS + 34 + 226}V${YS + 34 + 322}M464 ${YS + 34 + 226}V${YS + 34 + 322}`,
  board: 'M690 986L742 934L756 948L704 1000Z',
  lights4: [[92, 330], [808, 330], [92, 884], [808, 884]],
  lights2: [[808, 420], [808, 760]],
};
const mast = ([x, y], r = 15) => `M${x - r} ${y}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0M${x - r * 1.7} ${y}H${x + r * 1.7}M${x} ${y - r * 1.7}V${y + r * 1.7}`;

/** Mali crtež: šta je postojalo te godine i šta je tada dodato. */
function eraPlan({ year, has, now, title }) {
  const on = (k) => has.includes(k);
  const cls = (k) => (now.includes(k) ? 'e-now' : 'e-on');
  const stand = (k) => (on(k)
    ? `<g class="${cls(k)}"><path class="e-fill" d="${G[k].fill}"/><path class="e-thin" d="${G[k].rows}${G[k].aisles}"/></g>`
    : `<path class="e-off" d="${G[k].fill}"/>`);
  return `<svg class="s-era" viewBox="60 0 780 1180" role="img" aria-label="Crtež stadiona, ${year}: ${title}">
    <g class="${cls('turf')}"><path class="${on('turf') ? 'e-fill' : 'e-line'}" d="${G.pitch}"/><path class="e-mark" d="${G.marks}"/></g>
    ${on('track') ? `<path class="e-track ${cls('track')}" d="${G.track}"/>` : `<path class="e-off" d="${oval(206)}"/>`}
    ${stand('north')}${stand('south')}<path class="e-off" d="${G.east.fill}"/>${stand('west')}
    ${on('roof') ? `<g class="${cls('roof')}"><path class="e-roof" d="${G.roof}"/><path class="e-rooflines" d="${G.roofLines}"/></g>` : ''}
    ${on('broken') ? '<path class="e-broken" d="M98 428H190L176 520L196 560L150 600L98 560ZM98 610L160 640L190 700L140 730L98 690ZM112 750L190 740V816H98V780Z"/>' : ''}
    ${on('board') ? `<path class="e-solid ${cls('board')}" d="${G.board}"/>` : ''}
    ${['lights2', 'lights4'].filter(on).map((k) => `<path class="e-mast ${cls(k)}" d="${G[k].map((p) => mast(p, 17)).join('')}"/>`).join('')}
    ${now.includes('name') ? '<text class="e-name" x="450" y="604" text-anchor="middle">Karađorđe</text>' : ''}
  </svg>`;
}

/** Veliki plan sa tribinama koje se biraju. */
function bigPlan() {
  const stand = (id, extra = '') => {
    const s = C.STANDS.find((x) => x.id === id);
    return `<g class="p-stand" data-stand="${id}" role="button" tabindex="0" aria-pressed="false" aria-label="Tribina ${s.name}, ${s.cap} mesta">
      <path class="p-hit" d="${G[id].fill}"/><path class="p-fill" d="${G[id].fill}"/><path class="p-rows" d="${G[id].rows}"/><path class="p-aisles" d="${G[id].aisles}"/>${extra}</g>`;
  };
  return `<svg class="s-plan" viewBox="0 -30 900 1240" role="group" aria-label="Plan stadiona sa četiri tribine">
    <defs>
      <pattern id="s-mow" width="306" height="78.7" x="297" y="354" patternUnits="userSpaceOnUse"><rect width="306" height="39.35" fill="#ffffff" opacity=".07"/></pattern>
      <pattern id="s-hatch" width="9" height="9" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><path d="M0 0V9" stroke="#ffffff" stroke-width="1" opacity=".5"/></pattern>
    </defs>
    <path class="p-axis" d="M450 -14V1182M20 590H880"/>
    <path class="p-axis" d="M190 400H710M190 780H710"/>
    <path class="p-track" d="${G.track}"/>
    <path d="${G.pitch}" fill="url(#s-mow)"/><path class="p-line" d="${G.pitch}${G.marks}${G.goals}"/>
    <path class="p-dot" d="M450 587a3 3 0 1 0 .1 0M450 402a2.5 2.5 0 1 0 .1 0M450 773a2.5 2.5 0 1 0 .1 0"/>
    ${stand('north')}${stand('south')}${stand('east')}
    ${stand('west', `<path class="p-roof" d="${G.roof}"/><path class="p-rooflines" d="${G.roofLines}"/>`)}
    <path class="p-line" d="${G.tunnel}"/>
    <path class="p-board" d="${G.board}"/><path class="p-leader" d="M730 976L772 1012H872"/>
    <path class="p-mast" d="${G.lights4.map((p) => mast(p)).join('')}"/>
    <g class="p-labels" aria-hidden="true">
      <text x="450" y="4" text-anchor="middle">Sever</text>
      <text x="450" y="1174" text-anchor="middle">Jug</text>
      <text transform="translate(68 622) rotate(-90)" text-anchor="middle">Zapad</text>
      <text transform="translate(776 590) rotate(90)" text-anchor="middle">Istok</text>
      <text class="p-small" x="872" y="1002" text-anchor="end">Semafor</text>
    </g>
    <g class="p-north" aria-hidden="true"><path d="M836 118V22M822 52L836 18L850 52M812 82a24 24 0 1 0 48 0a24 24 0 1 0 -48 0"/><text x="836" y="4" text-anchor="middle">S</text></g>
  </svg>`;
}

/* ---------- Delovi strane ---------- */
function utakmice() {
  const next = C.FIXTURES.find((f) => daysTo(f.date) >= 0);
  const home = MATCHES.filter((m) => daysTo(m.date) >= 0);
  const away = C.FIXTURES.filter((f) => f.away === 'Vojvodina' && f !== next && daysTo(f.date) >= 0);
  const n = next ? daysTo(next.date) : 0;
  const outcome = ({ home: h, score: [a, b] }) => {
    const d = h === 'Vojvodina' ? a - b : b - a;
    return d > 0 ? ['pobeda', 'w'] : d < 0 ? ['poraz', 'l'] : ['nerešeno', 'd'];
  };
  const team = (t) => (t === 'Vojvodina' ? `<b>${t}</b>` : t);
  return `<section id="utakmice" class="s-utakmice" aria-labelledby="h-utakmice">
    <div class="s-in s-next">
      <h2 id="h-utakmice" class="foil">Utakmice</h2>
      ${next ? `<div class="s-next-match">
        <h3><span>${next.home}</span> <span>${next.away}</span></h3>
        <p class="s-next-when">${fmtDate(next.date)}</p>
        <p>Super liga Srbije, ${next.home === 'Vojvodina' ? 'stadion Karađorđe' : 'gostovanje'}. ${NO_TIME}.</p>
      </div>
      <p class="s-count">${n ? `<span class="foil">${n}</span> ${danaWord(n)} do utakmice` : '<span class="foil s-today">Danas</span> se igra'}</p>` : '<p>Raspored narednih utakmica još nije objavljen.</p>'}
    </div>
    <div class="s-red s-home">
      <div class="s-in">
        <h3 class="s-h3">Na Karađorđu</h3>
        <ul class="s-homelist">${home.map((m) => `<li>
          <p class="s-date"><span class="foil">${day(m.date)}.</span> ${month(m.date)}</p>
          <p class="s-opp">${m.opponent}</p>
          <p class="s-price">${priceRange(m.cat)}<br>Kategorija ${roman(m.cat)}</p>
          <button type="button" class="s-btn" data-book="${m.id}" aria-label="Izaberi sedište, Vojvodina – ${m.opponent}">Izaberi sedište</button>
        </li>`).join('')}</ul>
        ${away.length ? `<p class="s-away">Gostovanja: ${away.map((f) => `${short(f.date)} ${f.home}`).join(', ')}</p>` : ''}
      </div>
    </div>
    <div class="s-in s-form">
      <div>
        <h3 class="s-h3">Poslednjih šest</h3>
        <ol class="s-results">${C.RESULTS.map((r) => { const [w, k] = outcome(r); return `<li class="is-${k}">
          <span class="s-rdate">${short(r.date)}</span>
          <span class="s-rteams">${team(r.home)} – ${team(r.away)}${r.comp ? `<small>${r.comp}</small>` : ''}</span>
          <span class="s-score">${r.score.join(':')}</span>
          <span class="s-out">${w}</span></li>`; }).join('')}</ol>
      </div>
      <div>
        <h3 class="s-h3">Tabela Super lige</h3>
        <table class="s-table"><thead><tr><th scope="col">Mesto</th><th scope="col">Klub</th><th scope="col">Bodovi</th></tr></thead>
        <tbody>${C.TABLE.map(([t, p], i) => `<tr${t === 'Vojvodina' ? ' class="is-us"' : ''}><td>${i + 1}.</td><th scope="row">${t}</th><td>${p}</td></tr>`).join('')}</tbody></table>
      </div>
    </div>
  </section>`;
}

function tim() {
  const max = C.SCORERS[0][1];
  return `<section id="tim" class="s-tim" aria-labelledby="h-tim"><div class="s-in">
    <div class="s-timhead"><h2 id="h-tim" class="foil">Prvi tim</h2>
      <div class="s-filter" role="group" aria-label="Prikaži liniju tima">
        <button type="button" data-line="" aria-pressed="true">Svi</button>${C.SQUAD.map((l) => `<button type="button" data-line="${l.id}" aria-pressed="false">${l.name}</button>`).join('')}
      </div></div>
    ${C.SQUAD.map((l) => `<div class="s-line" data-line="${l.id}"><h3 class="s-h3">${l.name}</h3>
      <ul>${l.players.map(([n, f, s, c]) => `<li><span class="s-num foil">${n}</span><span class="s-pname">${f} <b>${s}</b></span><span class="s-country">${c}</span></li>`).join('')}</ul></div>`).join('')}
    <div class="s-scorers"><h3 class="s-h3">Strelci ove sezone</h3>
      <ol>${C.SCORERS.map(([n, g]) => `<li><span>${n}</span><i aria-hidden="true"><i style="width:${(g / max) * 100}%"></i></i><b>${g}<span class="s-vh"> ${g % 10 > 1 && g % 10 < 5 && (g < 10 || g > 20) ? 'gola' : 'golova'}</span></b></li>`).join('')}</ol></div>
  </div></section>`;
}

function stadion() {
  return `<section id="stadion" class="s-stadion" aria-labelledby="h-stadion">
    <div class="s-cream"><div class="s-in">
      <h2 id="h-stadion" class="foil">Karađorđe kroz decenije</h2>
      <div class="s-time">
        <div class="s-stage" aria-hidden="true"><div class="s-stage-in">${eraPlan(C.TIMELINE[0])}</div>
          <p class="s-stage-year">${C.TIMELINE[0].year}</p></div>
        <ol class="s-years">${C.TIMELINE.map((t, i) => `<li class="${t.big ? 'is-big' : ''}${i ? '' : ' is-active'}" data-i="${i}">
          <h3><span class="s-year foil">${t.year}</span> <span class="s-ytitle">${t.title}</span></h3>
          <div class="s-mini">${eraPlan(t)}</div>
          <div class="s-ytext"><p>${t.text}</p>${t.figure ? `<p class="s-figure"><span class="foil">${t.figure[0]}</span> ${t.figure[1]}</p>` : ''}</div>
        </li>`).join('')}</ol>
      </div>
    </div></div>
    <div class="s-planband"><div class="s-in s-plangrid">
      <h3 class="s-planhead foil">Četiri tribine</h3>
      <div class="s-planwrap">${bigPlan()}</div>
      <ul class="s-stands">${C.STANDS.map((s) => `<li data-stand="${s.id}">
        <button type="button" class="s-standbtn" data-stand="${s.id}" aria-expanded="false" aria-controls="st-${s.id}"><span class="s-sname">${s.name}</span><span class="s-cap foil">${s.cap}</span></button>
        <div class="s-sdata" id="st-${s.id}"><p>${s.text}</p><button type="button" class="s-btn" data-view="${s.id}">Izaberi mesto: ${s.name}</button></div></li>`).join('')}</ul>
    </div></div>
  </section>`;
}

function klub() {
  return `<section id="klub" class="s-red s-klub" aria-labelledby="h-klub"><div class="s-in">
    <div class="s-found"><h2 id="h-klub" class="foil">Klub od 1914.</h2>
      <p>Vojvodinu su 6. marta 1914. osnovali učenici Velike srpske pravoslavne gimnazije u Novom Sadu, današnje gimnazije „Jovan Jovanović Zmaj“. Prvu utakmicu odigrali su u maju iste godine u Kovilju, protiv Šajkaša, i pobedili 5:0.</p></div>
    <ol class="s-honours">${C.HONOURS.map((h) => `<li class="is-${h.kind}"><span class="s-hyear foil">${h.year}</span><span class="s-hname">${h.name}</span><span class="s-htext">${h.text}</span></li>`).join('')}</ol>
    <div class="s-vosa"><p class="s-vosaword"><span class="s-vh">Vojvodina šampion</span><span aria-hidden="true"><b class="foil">Vo</b>jvodina <b class="foil">ša</b>mpion</span></p>
      <p>Posle prve titule, 1966. godine, od početnih slova ove dve reči nastao je nadimak Voša.</p></div>
  </div></section>`;
}

// Samo ono što već piše u istoriji kluba i stadiona. Ko nema red ovde, ima samo ime.
const LEGEND_NOTES = {
  'Vujadin Boškov': [1966, 'Tehnički direktor u godini prve titule. Po njemu se zove fudbalski centar u Veterniku.'],
  'Branko Stanković': [1966, 'Trener ekipe koja je osvojila prvu titulu.'],
  'Silvester Takač': [1967, 'Od novca za njegov prelazak u Ren podignuta su dva reflektora na Karađorđu.'],
};

function legende() {
  return `<section id="legende" class="s-legends" aria-labelledby="h-legende"><div class="s-in">
    <h2 id="h-legende" class="foil">Legende</h2>
    <ul>${C.LEGENDS.map((l) => {
      const [first, ...last] = l.split(' '), note = LEGEND_NOTES[l];
      return `<li><h3>${first} <b>${last.join(' ')}</b></h3>${note ? `<p><span class="s-lyear">${note[0]}</span>${note[1]}</p>` : ''}</li>`;
    }).join('')}</ul>
  </div></section>`;
}

function zanimljivosti() {
  const facts = C.facts;
  if (!facts?.length) return '';
  return `<section id="zanimljivosti" class="s-cream s-facts" aria-labelledby="h-zanimljivosti"><div class="s-in">
    <h2 id="h-zanimljivosti" class="foil">Zanimljivosti</h2>
    <ul>${facts.map((f) => `<li><p class="s-fbig${String(f.big).length > 6 ? ' is-long' : ''}"><span class="foil">${f.big}</span></p><p class="s-ftext">${f.text}</p></li>`).join('')}</ul>
  </div></section>`;
}

function vesti() {
  return `<section id="vesti" class="s-vesti" aria-labelledby="h-vesti"><div class="s-in">
    <h2 id="h-vesti" class="foil">Vesti</h2>
    <div class="s-news">${C.NEWS.map((n) => `<article><p><time datetime="${n.date}">${fmtDate(n.date)}</time></p><h3>${ext(n.url, n.title)}</h3></article>`).join('')}</div>
    <p>${ext(C.LINKS.news, 'Sve vesti na sajtu kluba', 's-link')}</p>
  </div></section>`;
}

function karte() {
  const rows = [['Zapad, centar', 'center'], ['Zapad', 'west'], ['Istok', 'east']];
  return `<section id="karte" class="s-karte" aria-labelledby="h-karte"><div class="s-in">
    <h2 id="h-karte" class="foil">Karte</h2>
    <div class="s-tickets">
      <table class="s-prices"><caption>Cene za sezonu 2026/27, u dinarima</caption>
        <thead><tr><td></td>${C.CATEGORIES.map((c, i) => `<th scope="col"><span class="s-cat">Kategorija ${roman(i + 1)}</span><span class="s-clubs">${c.clubs}</span></th>`).join('')}</tr></thead>
        <tbody>${rows.map(([n, k], i) => `<tr><th scope="row">${n}</th>${i ? '' : `<td rowspan="${rows.length}" class="s-tba">Cenu određuje uprava kluba pre utakmice</td>`}<td class="foil">${money(PRICES[2][k])}</td><td class="foil">${money(PRICES[3][k])}</td></tr>`).join('')}</tbody></table>
      <div class="s-ticketnote"><p class="s-cat1">Kategorija ${roman(1)} (${C.CATEGORIES[0].clubs}): cenu određuje uprava kluba pre utakmice.</p><p>Tribina Jug je samo za gostujuće navijače. Otvara se kada gostujući klub najavi njihov dolazak i tada se određuje cena.</p>
        <p>Za tribinu Sever cenovnik kluba ne navodi cenu.</p>
        ${ext(OFFICIAL_SALES, 'Zvanična prodaja karata', 's-btn')}</div>
    </div>
    <div class="s-reach"><div><h3 class="s-h3">Kako do stadiona</h3>
      <address>Dimitrija Tucovića 1<br>Novi Sad</address>
      <p>Stadion je 500 metara od centra, između Bulevara oslobođenja, Promenade i Spensa. Od železničke i autobuske stanice ide se Bulevarom oslobođenja, pa kod četvrte raskrsnice levo u ulicu Maksima Gorkog.</p>
      <p>${ext(C.LINKS.map, 'Otvori mapu', 's-link')}</p></div>
      <div class="s-bus"><h4>Autobuske linije do stadiona</h4><ul>${C.BUSES.map((b) => `<li class="foil">${b}</li>`).join('')}</ul></div></div>
  </div></section>`;
}

const foot = () => `<footer id="kontakt" class="s-foot"><div class="s-in">
  <div class="s-footid"><svg viewBox="0 0 139 200" role="img" aria-label="Grb FK Vojvodina"><use href="#crest"/></svg><p class="s-footname foil">FK Vojvodina</p></div>
  <div><h2 class="s-foot-h">Stadion Karađorđe</h2><p>Dimitrija Tucovića 1, 21000 Novi Sad</p><p>Ponedeljak–petak, 8–16 časova</p><p><a class="s-link notranslit" href="mailto:office@fcvojvodina.co.rs">office@fcvojvodina.co.rs</a></p></div>
  <div><h2 class="s-foot-h">FC „Vujadin Boškov“</h2><p>Novosadski put 114, 21203 Veternik</p><p><a class="s-link" href="tel:+381212101885">+381 21 2101 885</a></p></div>
  <nav aria-label="Spoljne veze"><ul><li>${ext(C.LINKS.site, 'Zvanični sajt', 's-link')}</li><li>${ext(C.LINKS.shop, 'Prodavnica', 's-link')}</li>${C.LINKS.social.map(([n, u]) => `<li>${ext(u, n, 's-link notranslit')}</li>`).join('')}</ul></nav>
  <p class="s-legal">Nezvanični predlog redizajna. Ovo nije zvanični sajt FK Vojvodine.</p>
</div></footer>`;

export function mountSections(rootEl, { onBook = () => {}, onView = () => {} } = {}) {
  rootEl.classList.add('sections');
  rootEl.innerHTML = utakmice() + tim() + stadion() + klub() + legende() + zanimljivosti() + vesti() + karte() + foot();
  const all = (q, el = rootEl) => [...el.querySelectorAll(q)];

  all('[data-book]').forEach((b) => b.addEventListener('click', () => onBook(b.dataset.book)));
  all('[data-view]').forEach((b) => b.addEventListener('click', () => onView(b.dataset.view)));

  all('.s-filter button').forEach((b) => b.addEventListener('click', () => {
    all('.s-filter button').forEach((x) => x.setAttribute('aria-pressed', x === b));
    all('.s-line').forEach((l) => { l.hidden = !!b.dataset.line && l.dataset.line !== b.dataset.line; });
  }));

  // Plan tribina: prelaz mišem samo ističe, klik ili fokus bira.
  const select = (id) => {
    all('.p-stand').forEach((g) => { const on = g.dataset.stand === id; g.classList.toggle('is-on', on); g.setAttribute('aria-pressed', on); });
    all('.s-stands li').forEach((li) => {
      const on = li.dataset.stand === id;
      li.classList.toggle('is-on', on);
      li.querySelector('.s-standbtn').setAttribute('aria-expanded', on);
    });
  };
  all('.p-stand').forEach((g) => {
    const go = () => select(g.dataset.stand);
    g.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') go(); });
    g.addEventListener('click', go);
    g.addEventListener('focus', go);
    g.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go(); } });
  });
  all('.s-standbtn').forEach((b) => b.addEventListener('click', () => select(b.dataset.stand)));
  select('west');

  // Crtež pored godina prati ono što se čita. Bez ovoga tekst i mali crteži ostaju potpuni.
  const items = all('.s-years > li');
  const stage = rootEl.querySelector('.s-stage-in'), label = rootEl.querySelector('.s-stage-year');
  let cur = 0;
  const show = (i) => {
    if (i === cur) return;
    cur = i;
    items.forEach((li, k) => li.classList.toggle('is-active', k === i));
    stage.innerHTML = eraPlan(C.TIMELINE[i]);
    label.textContent = C.TIMELINE[i].year;
    window.__script?.(stage);
  };
  if ('IntersectionObserver' in window) {
    const io = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) show(+e.target.dataset.i); }), { rootMargin: '-45% 0px -54% 0px' });
    items.forEach((li) => io.observe(li));
  }
  window.__script?.(rootEl);
}

/* ---------- Latinica i ćirilica ---------- */
const DI = { lj: 'љ', nj: 'њ', dž: 'џ' };
const MAP = Object.fromEntries([...'abvgdđežzijklmnoprstćufhcčš'].map((c, i) => [c, [...'абвгдђежзијклмнопрстћуфхцчш'][i]]));
const KEEP = /(\S+@\S+|https?:\/\/\S+|www\.\S+|\b(?:II|III|IV)\b)/;

function toCyr(text) {
  return text.normalize('NFC').split(KEEP).map((chunk, i) => (i % 2 ? chunk
    : chunk.replace(/lj|nj|dž|[a-zćčđšž]/gi, (m) => {
      const low = m.toLowerCase(), c = DI[low] || MAP[low];
      if (!c) return m;
      return m[0] === low[0] ? c : c.toUpperCase();
    }))).join('');
}

export function initScript() {
  const nodes = new WeakMap(), attrs = new WeakMap();
  const ATTRS = ['aria-label', 'placeholder'];
  const cyr = () => document.documentElement.dataset.script === 'cyr';
  // Ako je vrednost promenjena posle nas, ona je novi latinični izvor.
  const next = (rec, val) => {
    const lat = rec && rec.out === val ? rec.lat : val;
    return { lat, out: cyr() ? toCyr(lat) : lat };
  };
  const skip = (el) => el?.closest?.('.notranslit, script, style, use, textarea');

  window.__script = (node = document.body) => {
    if (!node) return;
    const doText = (t) => {
      if (!t.data.trim() || skip(t.parentElement)) return;
      const r = next(nodes.get(t), t.data);
      nodes.set(t, r);
      if (t.data !== r.out) t.data = r.out;
    };
    const doAttrs = (el) => {
      if (skip(el)) return;
      for (const a of ATTRS) {
        if (!el.hasAttribute(a)) continue;
        const rec = attrs.get(el) || {}, val = el.getAttribute(a);
        rec[a] = next(rec[a], val);
        attrs.set(el, rec);
        if (val !== rec[a].out) el.setAttribute(a, rec[a].out);
      }
    };
    if (node.nodeType === 3) return void doText(node);
    if (node.nodeType === 1) doAttrs(node);
    const w = document.createTreeWalker(node, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT);
    while (w.nextNode()) (w.currentNode.nodeType === 3 ? doText : doAttrs)(w.currentNode);
  };

  window.__setScript = (mode) => {
    const m = mode === 'cyr' ? 'cyr' : 'lat';
    const root = document.documentElement;
    root.dataset.script = m;
    root.lang = m === 'cyr' ? 'sr-Cyrl' : 'sr-Latn';
    try { localStorage.setItem('script', m); } catch { /* privatni režim */ }
    window.__script();
  };

  let saved = null;
  try { saved = localStorage.getItem('script'); } catch { /* privatni režim */ }
  window.__setScript(saved || document.documentElement.dataset.script || 'cyr');
}
