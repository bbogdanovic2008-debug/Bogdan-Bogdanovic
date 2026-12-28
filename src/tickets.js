// "Moje karte": basket + confirmed demo tickets in a right-hand drawer.
// Concept only: nothing is charged and no personal data is requested.

const KEY = 'karadjordje.tickets.v1';
const MAX_BASKET = 8;
const ID_RE = /^(Z[1-8])-([1-9]|1[0-6])-([1-9]|1\d|20)$/;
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
const seatName = (t) => `${t.sector}, red ${t.row}, sedište ${t.seat}`;

/** The id is the source of truth, so sector/row/seat can never disagree with it. */
function normalise(raw) {
  const m = ID_RE.exec(typeof raw?.id === 'string' ? raw.id : '');
  const price = raw?.price;
  if (!m || !Number.isFinite(price) || price < 0 || price > 1e6) return null;
  return { id: m[0], sector: m[1], row: +m[2], seat: +m[3], price };
}

function parse(text) {
  const out = { basket: [], confirmed: [] };
  try {
    const data = JSON.parse(text);
    const seen = new Set();
    for (const status of ['confirmed', 'basket']) {
      if (!Array.isArray(data?.[status])) continue;
      for (const raw of data[status]) {
        const t = normalise(raw);
        if (!t || seen.has(t.id)) continue;
        if (status === 'basket' && out.basket.length >= MAX_BASKET) break;
        seen.add(t.id);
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

/** Decorative QR-like pattern, always the same for the same id. It encodes nothing. */
function pattern(id) {
  const N = 21;
  let h = 2166136261;
  for (const c of id) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  const rand = () => {
    h = (h + 0x6d2b79f5) | 0;
    let t = Math.imul(h ^ (h >>> 15), 1 | h);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const corner = (x, y) => (x < 8 && y < 8) || (x > 12 && y < 8) || (x < 8 && y > 12);
  let d = '';
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) if (!corner(x, y) && rand() < 0.48) d += `M${x} ${y}h1v1h-1z`;
  }
  for (const [x, y] of [[0, 0], [14, 0], [0, 14]]) {
    d += `M${x} ${y}h7v7h-7zM${x + 1} ${y + 1}v5h5v-5zM${x + 2} ${y + 2}h3v3h-3z`;
  }
  const s = icon(d);
  s.setAttribute('viewBox', `-1 -1 ${N + 2} ${N + 2}`);
  s.setAttribute('class', 'tk-code');
  s.setAttribute('shape-rendering', 'crispEdges');
  return s;
}

export function createTickets({ onChange, onLocate } = {}) {
  let state = load();
  let undo = null; // { ticket, status, index }

  const dialog = el('dialog', 'tk-drawer');
  dialog.setAttribute('aria-labelledby', 'tk-title');
  const panel = el('div', 'tk-panel');
  const head = el('header', 'tk-head');
  const title = el('h2', 'tk-title', 'Moje karte');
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

  const say = (text) => {
    liveIn.textContent = liveOut.textContent = '';
    const target = dialog.open ? liveIn : liveOut;
    setTimeout(() => { target.textContent = text; }, 60);
  };

  const find = (id) => {
    for (const status of ['basket', 'confirmed']) {
      const index = state[status].findIndex((t) => t.id === id);
      if (index >= 0) return { status, index, ticket: state[status][index] };
    }
    return null;
  };
  const list = () => ['basket', 'confirmed'].flatMap((status) => state[status].map((t) => ({ ...t, status })));

  function commit() {
    try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { /* private mode or full: keep in memory */ }
    render();
    onChange?.(list());
  }

  function add(ticket) {
    const t = normalise(ticket);
    if (!t) return false;
    if (find(t.id)) return true;
    if (state.basket.length >= MAX_BASKET) {
      say(`Možeš izabrati najviše ${cards(MAX_BASKET)} odjednom.`);
      return false;
    }
    state.basket.push(t);
    undo = null;
    commit();
    say(`Dodato: ${seatName(t)}. U izboru: ${cards(state.basket.length)}.`);
    return true;
  }

  function remove(id) {
    const hit = find(id);
    if (!hit) return false;
    state[hit.status].splice(hit.index, 1);
    undo = dialog.open ? hit : null;
    commit();
    say(`${hit.status === 'basket' ? 'Uklonjeno' : 'Otkazano'}: ${seatName(hit.ticket)}.`);
    if (undo) undoSlot.querySelector('button')?.focus();
    return true;
  }

  function restore() {
    if (!undo) return;
    const { ticket, status, index } = undo;
    if (find(ticket.id)) undo = null;
    else if (status === 'basket' && state.basket.length >= MAX_BASKET) {
      say(`Možeš izabrati najviše ${cards(MAX_BASKET)} odjednom.`);
      return;
    } else {
      state[status].splice(index, 0, ticket);
      undo = null;
    }
    commit();
    say(`Vraćeno: ${seatName(ticket)}.`);
    body.querySelector(`[data-id="${ticket.id}"] button`)?.focus();
  }

  function confirmAll() {
    const n = state.basket.length;
    if (!n) return;
    state.confirmed.unshift(...state.basket);
    state.basket = [];
    undo = null;
    commit();
    say(`${plural(n, 'Potvrđena je', 'Potvrđene su', 'Potvrđeno je')} ${cards(n)}. Ovo su demo karte i ne važe za ulaz.`);
    body.scrollTop = 0;
    body.querySelector('.tk-h3')?.focus();
  }

  function locate(ticket) {
    close();
    onLocate?.({ ...ticket });
  }

  const locateBtn = (t) => button('tk-link', 'Prikaži mesto', () => locate(t), `Prikaži mesto: ${seatName(t)}`);

  function heading(text, n) {
    const h = el('h3', 'tk-h3', text);
    h.tabIndex = -1;
    h.append(' ', el('span', 'tk-count', cards(n)));
    return h;
  }

  function basketView() {
    const wrap = el('section', 'tk-section');
    wrap.append(heading('Tvoj izbor', state.basket.length));
    for (const sector of [...new Set(state.basket.map((t) => t.sector))].sort()) {
      const group = el('div', 'tk-group');
      group.append(el('h4', 'tk-sector', `Sektor ${sector}`));
      const ul = el('ul', 'tk-list');
      for (const t of state.basket.filter((x) => x.sector === sector)) {
        const li = el('li', 'tk-row');
        li.dataset.id = t.id;
        const acts = el('div', 'tk-acts');
        acts.append(
          locateBtn(t),
          button('tk-link tk-quiet', 'Ukloni', () => remove(t.id), `Ukloni: ${seatName(t)}`),
        );
        li.append(el('span', 'tk-seat', `Red ${t.row} · Sedište ${t.seat}`), el('span', 'tk-price', rsd(t.price)), acts);
        ul.append(li);
      }
      group.append(ul);
      wrap.append(group);
    }
    return wrap;
  }

  function ticketCard(t) {
    const li = el('li', 'tk-item');
    li.dataset.id = t.id;
    const card = el('article', 'tk-ticket');
    card.setAttribute('aria-label', `Demo karta: ${seatName(t)}`);
    const main = el('div', 'tk-main');
    const dl = el('dl', 'tk-facts');
    for (const [k, v] of [['Sektor', t.sector], ['Red', t.row], ['Sedište', t.seat]]) {
      const d = el('div');
      d.append(el('dt', null, k), el('dd', null, v));
      dl.append(d);
    }
    main.append(el('p', 'tk-match', 'Vojvodina – primer utakmice'), el('p', 'tk-place', 'Stadion Karađorđe, Novi Sad'), dl);
    const stub = el('div', 'tk-stub');
    const info = el('div', 'tk-info');
    info.append(el('p', 'tk-demo', 'DEMO – ne važi za ulaz'), el('p', 'tk-meta', `${t.id} · ${rsd(t.price)}`));
    stub.append(info, pattern(t.id));
    card.append(main, stub);
    const acts = el('div', 'tk-acts');
    acts.append(
      locateBtn(t),
      button('tk-link tk-quiet', 'Otkaži kartu', () => remove(t.id), `Otkaži kartu: ${seatName(t)}`),
    );
    li.append(card, acts);
    return li;
  }

  function render() {
    const { basket, confirmed } = state;
    const scroll = body.scrollTop;
    body.replaceChildren();
    undoSlot.replaceChildren();
    foot.replaceChildren();

    if (undo) {
      const line = el('div', 'tk-undo');
      line.append(
        el('span', null, `${undo.status === 'basket' ? 'Uklonjeno' : 'Otkazano'}: ${seatName(undo.ticket)}`),
        button('tk-undo-btn', 'Vrati', restore, `Vrati: ${seatName(undo.ticket)}`),
      );
      undoSlot.append(line);
    }
    if (basket.length) body.append(basketView());
    if (confirmed.length) {
      const s = el('section', 'tk-section');
      const ul = el('ul', 'tk-list');
      ul.append(...confirmed.map(ticketCard));
      s.append(heading('Potvrđene karte', confirmed.length), ul);
      body.append(s);
    }
    if (!basket.length && !confirmed.length) {
      const e = el('div', 'tk-empty');
      e.append(
        el('p', 'tk-empty-title', 'Još nema karata'),
        el('p', null, `Klikni na slobodno sedište na zapadnoj tribini i ono će se pojaviti ovde. Možeš izabrati do ${cards(MAX_BASKET)} odjednom.`),
        button('tk-secondary', 'Nazad na stadion', () => close()),
      );
      body.append(e);
    }
    if (basket.length) {
      const total = el('p', 'tk-total');
      total.append(
        el('span', null, `Ukupno, ${cards(basket.length)}`),
        el('strong', null, rsd(basket.reduce((a, t) => a + t.price, 0))),
      );
      foot.append(
        el('p', 'tk-event', 'Vojvodina – primer utakmice'),
        total,
        button('tk-primary', 'Potvrdi karte', confirmAll),
      );
    }
    foot.append(el('p', 'tk-note', 'Konceptni projekat. Nije zvanični sajt FK Vojvodina, cene su primer i ništa se ne naplaćuje.'));
    body.scrollTop = scroll;
  }

  function open() {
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
  dialog.addEventListener('click', (e) => { if (pressed && e.target === dialog) close(); });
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

  return { add, remove, has: (id) => !!find(id), list, open, close, isOpen: () => dialog.open };
}
