import { STANDS as ALL } from './stands.js';
// "Moje karte": basket + confirmed sample tickets in a right-hand drawer.
// Concept only: nothing is charged and no personal data is requested.
import { MATCHES, NO_PRICE, NO_TIME, OFFICIAL_SALES, fmtDate, priceFor } from './matches.js';

const KEY = 'karadjordje.tickets.v4';
const MAX = 8; // per match, basket and confirmed together
const ID_RE = /^([ZISJ])([1-8])-([1-9]\d?)-([1-9]\d?)$/;
const STANDS = Object.fromEntries(Object.values(ALL).map(s => [s.letter, { name: s.name, sectors: s.sectors.length, rows: s.rows, seats: s.cols }]));
const SVG = 'http://www.w3.org/2000/svg';
const money = new Intl.NumberFormat('sr-Latn-RS', { maximumFractionDigits: 0 });

const rsd = (n) => `${money.format(n)} RSD`;

/** Serbian plural: 1 karta, 2–4 karte, 5+ karata, 11–14 karata, 21 karta. */
function plural(n, one, few, many) {
  const d = n % 10;
  const h = n % 100;
  if (d === 1 && h !== 11) return one;
  if (d >= 2 && d <= 4 && (h < 12 || h > 14)) return few;
  return many;
}
const cards = (n) => `${n} ${plural(n, 'karta', 'karte', 'karata')}`;
const matchName = (m) => `Vojvodina – ${m.opponent}`;
const matchOf = (t) => MATCHES.find((m) => m.id === t.match);
const place = (sector) => `${STANDS[sector[0]].name} ${sector.slice(1)}`;
const seatName = (t) => `${place(t.sector)}, red ${t.row}, sedište ${t.seat}`;
const fullName = (t) => `${matchName(matchOf(t))}, ${seatName(t)}`;

/** Only match + id are trusted; sector, row, seat and price are always derived. */
function normalise(raw) {
  const m = ID_RE.exec(typeof raw?.id === 'string' ? raw.id : '');
  if (!m || !MATCHES.some((x) => x.id === raw.match)) return null;
  const max = STANDS[m[1]];
  if (+m[2] > max.sectors || +m[3] > max.rows || +m[4] > max.seats) return null;
  const sector = m[1] + m[2];
  return { match: raw.match, id: m[0], sector, row: +m[3], seat: +m[4], price: priceFor(raw.match, sector) };
}

const countFor = (state, match) => [...state.basket, ...state.confirmed].filter((t) => t.match === match).length;

function parse(text) {
  const out = { basket: [], confirmed: [] };
  try {
    const data = JSON.parse(text);
    const seen = new Set();
    for (const status of ['confirmed', 'basket']) {
      if (!Array.isArray(data?.[status])) continue;
      for (const raw of data[status]) {
        const t = normalise(raw);
        const key = t && `${t.match}/${t.id}`;
        if (!t || seen.has(key) || countFor(out, t.match) >= MAX) continue;
        seen.add(key);
        out[status].push(t);
      }
    }
  } catch { /* damaged data: start empty */ }
  return out;
}

function load() {
  try { return parse(localStorage.getItem(KEY)); } catch { return parse(null); }
}

function el(tag, cls, text) {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text != null) n.textContent = text;
  return n;
}

function button(cls, text, onClick, label) {
  const b = el('button', cls, text);
  b.type = 'button';
  if (label) b.setAttribute('aria-label', label);
  b.addEventListener('click', onClick);
  return b;
}

function icon(d) {
  const s = document.createElementNS(SVG, 'svg');
  s.setAttribute('viewBox', '0 0 24 24');
  s.setAttribute('aria-hidden', 'true');
  s.setAttribute('class', 'tk-icon');
  const p = document.createElementNS(SVG, 'path');
  p.setAttribute('d', d);
  s.append(p);
  return s;
}

function seatNodes(t, first = '') {
  const f = document.createDocumentFragment();
  f.append(first, place(t.sector), `, red ${t.row}, sedište ${t.seat}`);
  return f;
}

function crest() {
  const s = document.createElementNS(SVG, 'svg');
  s.setAttribute('viewBox', '0 0 139 200');
  s.setAttribute('class', 'tk-crest');
  s.setAttribute('aria-hidden', 'true');
  const u = document.createElementNS(SVG, 'use');
  u.setAttribute('href', '#crest');
  s.append(u);
  return s;
}

const byDate = (list) => MATCHES.map((m) => [m, list.filter((t) => t.match === m.id)]).filter(([, l]) => l.length);

export function createTickets({ onChange, onLocate } = {}) {
  let state = load();
  let undo = null; // { ticket, status, index }

  const dialog = el('dialog', 'tk-drawer');
  dialog.setAttribute('aria-labelledby', 'tk-title');
  const panel = el('div', 'tk-panel');
  const head = el('header', 'tk-head');
  const title = el('h2', 'tk-title foil', 'Moje karte');
  title.id = 'tk-title';
  title.tabIndex = -1;
  title.autofocus = true;
  const closeBtn = button('tk-close', null, () => close(), 'Zatvori Moje karte');
  closeBtn.append(icon('M6 6l12 12M18 6L6 18'));
  head.append(title, closeBtn);

  const body = el('div', 'tk-body');
  const undoSlot = el('div', 'tk-undo-slot');
  const foot = el('footer', 'tk-foot');
  // One live region inside the modal, one outside: a modal makes the rest of the page inert.
  const makeLive = () => {
    const n = el('p', 'tk-sr');
    n.setAttribute('aria-live', 'polite');
    return n;
  };
  const liveIn = makeLive();
  const liveOut = makeLive();
  panel.append(head, undoSlot, body, foot, liveIn);
  dialog.append(panel);
  document.body.append(dialog, liveOut);

  const translit = (node) => window.__script?.(node);
  const say = (text) => {
    liveIn.textContent = liveOut.textContent = '';
    const target = dialog.open ? liveIn : liveOut;
    setTimeout(() => {
      target.textContent = text;
      translit(target);
    }, 60);
  };
  const sayFull = (t) => say(`Za utakmicu ${matchName(matchOf(t))} možeš imati najviše ${cards(MAX)}.`);

  /** Without a match id the first ticket with that seat id is used. */
  const find = (id, match) => {
    for (const status of ['basket', 'confirmed']) {
      const index = state[status].findIndex((t) => t.id === id && (match == null || t.match === match));
      if (index >= 0) return { status, index, ticket: state[status][index] };
    }
    return null;
  };
  const rowOf = (t) => body.querySelector(`[data-key="${t.match}/${t.id}"] button`);
  const list = () => ['basket', 'confirmed'].flatMap((status) => state[status].map((t) => ({ ...t, status })));

  function commit() {
    try { localStorage.setItem(KEY, JSON.stringify(state, ['basket', 'confirmed', 'match', 'id'])); } catch { /* private mode or full: keep in memory */ }
    render();
    onChange?.(list());
  }

  function add(ticket) {
    const t = normalise(ticket);
    if (!t) return false;
    if (find(t.id, t.match)) return true;
    if (countFor(state, t.match) >= MAX) {
      sayFull(t);
      return false;
    }
    state.basket.push(t);
    undo = null;
    commit();
    say(`Dodato: ${fullName(t)}. U izboru: ${cards(state.basket.length)}.`);
    return true;
  }

  function remove(id, match) {
    const hit = find(id, match);
    if (!hit) return false;
    state[hit.status].splice(hit.index, 1);
    undo = dialog.open ? hit : null;
    commit();
    say(`${hit.status === 'basket' ? 'Uklonjeno' : 'Otkazano'}: ${fullName(hit.ticket)}.`);
    if (undo) undoSlot.querySelector('button')?.focus();
    return true;
  }

  function restore() {
    if (!undo) return;
    const { ticket, status, index } = undo;
    if (find(ticket.id, ticket.match)) undo = null;
    else if (countFor(state, ticket.match) >= MAX) {
      sayFull(ticket);
      return;
    } else {
      state[status].splice(index, 0, ticket);
      undo = null;
    }
    commit();
    say(`Vraćeno: ${seatName(ticket)}.`);
    rowOf(ticket)?.focus();
  }

  function confirmAll() {
    const n = state.basket.length;
    if (!n) return;
    state.confirmed.unshift(...state.basket);
    state.basket = [];
    undo = null;
    commit();
    say(`${plural(n, 'Potvrđena je', 'Potvrđene su', 'Potvrđeno je')} ${cards(n)}. Primerci ne važe za ulaz. Prave karte kupi na zvaničnoj prodaji.`);
    body.scrollTop = 0;
    body.querySelector('.tk-h3')?.focus();
  }

  function locate(ticket) {
    close();
    onLocate?.({ ...ticket });
  }

  const locateBtn = (t) => button('tk-link', 'Prikaži mesto', () => locate(t), `Prikaži mesto: ${fullName(t)}`);

  function heading(text, n) {
    const h = el('h3', 'tk-h3', text);
    h.tabIndex = -1;
    h.append(' ', el('span', 'tk-count', cards(n)));
    return h;
  }

  /** The real purchase happens on the club's own sales site. */
  function officialLink() {
    const a = el('a', 'tk-official', 'Kupi na zvaničnoj prodaji');
    a.href = OFFICIAL_SALES;
    a.target = '_blank';
    a.rel = 'noopener';
    a.append(icon('M8 16L17 7M9 7h8v8'), el('span', 'tk-sr', ' (otvara se u novom prozoru)'));
    return a;
  }

  function basketView() {
    const wrap = el('section', 'tk-section');
    wrap.append(heading('Tvoj izbor', state.basket.length));
    for (const [m, tickets] of byDate(state.basket)) {
      const group = el('div', 'tk-group');
      group.append(el('h4', 'tk-game', matchName(m)), el('p', 'tk-when', `${fmtDate(m.date)} ${NO_TIME}.`));
      if (tickets[0].price == null) group.append(el('p', 'tk-when tk-gold', NO_PRICE));
      const ul = el('ul', 'tk-list');
      for (const t of tickets) {
        const li = el('li', 'tk-row');
        li.dataset.key = `${t.match}/${t.id}`;
        const seat = el('span', 'tk-seat');
        seat.append(seatNodes(t));
        const acts = el('div', 'tk-acts');
        acts.append(
          locateBtn(t),
          button('tk-link tk-quiet', 'Ukloni', () => remove(t.id, t.match), `Ukloni: ${fullName(t)}`),
        );
        li.append(seat);
        if (t.price != null) li.append(el('span', 'tk-price', rsd(t.price)));
        li.append(acts);
        ul.append(li);
      }
      group.append(ul);
      wrap.append(group);
    }
    return wrap;
  }

  function ticketCard(t) {
    const m = matchOf(t);
    const li = el('li', 'tk-item');
    li.dataset.key = `${t.match}/${t.id}`;
    const card = el('article', 'tk-ticket');
    card.setAttribute('aria-label', `Primerak karte: ${fullName(t)}`);
    const face = el('div', 'tk-face');
    const dl = el('dl', 'tk-facts');
    for (const [k, v] of [[STANDS[t.sector[0]].name, t.sector.slice(1)], ['Red', t.row], ['Sedište', t.seat]]) {
      const d = el('div', 'tk-fact');
      const dd = el('dd', 'tk-num');
      dd.append(v);
      d.append(el('dt', 'tk-key', k), dd);
      dl.append(d);
    }
    const mid = el('div', 'tk-mid');
    mid.append(crest(), dl);
    const top = el('div', 'tk-top');
    top.append(el('p', 'tk-match', matchName(m)), el('p', 'tk-date', fmtDate(m.date)));
    face.append(top, mid, el('p', 'tk-date', t.price == null ? NO_PRICE : rsd(t.price)));
    card.append(face, el('p', 'tk-sample', 'PRIMERAK – ne važi za ulaz'));
    const acts = el('div', 'tk-acts');
    acts.append(
      locateBtn(t),
      button('tk-link tk-quiet', 'Otkaži kartu', () => remove(t.id, t.match), `Otkaži kartu: ${fullName(t)}`),
    );
    li.append(card, acts);
    return li;
  }

  function totalView() {
    const { basket } = state;
    const free = basket.filter((t) => t.price == null).length;
    const f = document.createDocumentFragment();
    const total = el('p', 'tk-total');
    total.append(
      el('span', null, `Ukupno, ${cards(basket.length - free || basket.length)}`),
      el('strong', free === basket.length ? 'tk-later' : 'tk-sum', free === basket.length
        ? NO_PRICE : rsd(basket.reduce((a, t) => a + (t.price ?? 0), 0))),
    );
    f.append(total);
    if (free && free < basket.length) {
      f.append(el('p', 'tk-note', `U zbir ne ${plural(free, 'ulazi', 'ulaze', 'ulazi')} ${cards(free)} čija se cena objavljuje pre utakmice.`));
    }
    return f;
  }

  function render() {
    const { basket, confirmed } = state;
    const scroll = body.scrollTop;
    body.replaceChildren();
    undoSlot.replaceChildren();
    foot.replaceChildren();

    if (undo) {
      const line = el('div', 'tk-undo');
      const text = el('span');
      text.append(seatNodes(undo.ticket, undo.status === 'basket' ? 'Uklonjeno: ' : 'Otkazano: '));
      line.append(
        text,
        button('tk-undo-btn', 'Vrati', restore, `Vrati: ${fullName(undo.ticket)}`),
      );
      undoSlot.append(line);
    }
    if (basket.length) body.append(basketView());
    if (confirmed.length) {
      const s = el('section', 'tk-section');
      const ul = el('ul', 'tk-list');
      ul.append(...byDate(confirmed).flatMap(([, l]) => l.map(ticketCard)));
      s.append(heading('Potvrđene karte', confirmed.length));
      s.append(el('p', 'tk-lead', 'Ovo su primerci za uspomenu. Prave karte potraži na zvaničnoj prodaji kluba.'));
      if (basket.length) s.append(officialLink()); // otherwise it is pinned in the footer
      s.append(ul);
      body.append(s);
    }
    if (!basket.length && !confirmed.length) {
      const e = el('div', 'tk-empty');
      e.append(
        el('p', 'tk-empty-title', 'Još nema karata'),
        el('p', 'tk-lead', `Izaberi utakmicu, pa klikni na sedište. Mesto će te čekati ovde. Možeš uzeti do ${cards(MAX)} po utakmici.`),
        button('tk-secondary', 'Nazad na stadion', () => close()),
      );
      body.append(e);
    }
    if (basket.length) {
      foot.append(totalView(), button('tk-primary', 'Potvrdi karte', confirmAll));
    } else if (confirmed.length) {
      foot.append(officialLink());
    }
    foot.append(el('p', 'tk-note', 'Primeri karata, ne važe za ulaz. Ovo nije zvanični sajt kluba i ništa se ne naplaćuje.'));
    translit(dialog);
    body.scrollTop = scroll;
  }

  let openedAt = 0; // a fast double click on "Dodaj kartu" must not close what the first click opened
  function open() {
    openedAt = performance.now();
    if (dialog.open) return;
    render();
    dialog.showModal();
    body.scrollTop = 0;
    document.documentElement.classList.add('tk-lock');
  }
  function close() {
    if (dialog.open) dialog.close();
    // Also here, not only on 'close': that event is async and onLocate runs right after.
    document.documentElement.classList.remove('tk-lock');
  }

  dialog.addEventListener('close', () => {
    if (dialog.open) return; // reopened before the event arrived
    document.documentElement.classList.remove('tk-lock');
    undo = null;
  });
  // Only a press that starts AND ends on the backdrop closes the drawer.
  let pressed = false;
  dialog.addEventListener('pointerdown', (e) => { pressed = e.target === dialog; });
  dialog.addEventListener('click', (e) => { if (pressed && e.target === dialog && performance.now() - openedAt > 500) close(); });
  // Card tilt and foil sheen follow a mouse; CSS ignores the values under reduced motion.
  let tilted = null;
  const untilt = () => {
    tilted?.classList.remove('tk-tilt');
    tilted = null;
  };
  body.addEventListener('pointermove', (e) => {
    const card = e.pointerType === 'mouse' ? e.target.closest('.tk-ticket') : null;
    if (card !== tilted) untilt();
    if (!card) return;
    tilted = card;
    // Measured on the untransformed parent, so the tilt does not feed back into itself.
    const box = card.parentElement.getBoundingClientRect();
    const x = (e.clientX - box.left) / box.width;
    const y = Math.min(1, (e.clientY - box.top) / card.offsetHeight);
    card.style.setProperty('--tk-x', x.toFixed(3));
    card.style.setProperty('--tk-y', y.toFixed(3));
    card.classList.add('tk-tilt');
  });
  body.addEventListener('pointerleave', untilt);
  // Keep two open tabs in step.
  addEventListener('storage', (e) => {
    if (e.key !== KEY && e.key !== null) return;
    state = parse(e.newValue);
    undo = null;
    render();
    onChange?.(list());
  });

  render();
  queueMicrotask(() => onChange?.(list()));

  return { add, remove, has: (id, match) => !!find(id, match), list, open, close, isOpen: () => dialog.open };
}
