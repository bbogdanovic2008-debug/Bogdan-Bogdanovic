import { STANDS, isTaken, byLetter } from './stands.js';
import { createStage } from './stage.js';
import { createTickets } from './tickets.js';
import { MATCHES, priceFor, fmtDate } from './matches.js';
import { mountSections, initScript } from './sections.js';
import './tokens.css'; import './sections.css'; import './tickets.css'; import './app.css';

const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)], root = document.documentElement;
const say = (el, t) => { el.textContent = t; window.__script?.(el); };
const home = MATCHES.find(m => new Date(m.date + 'T23:59:59') > new Date()) ?? MATCHES[0];
let match = home.id, booking = false, stand = 'W', sector = 0, picked = null, picks = [], qty = 1, returnY = 0, opener = null;

/* ---------- page ---------- */
$$('[data-lat]').forEach(e => { e.textContent = e.dataset.lat; });
$('#nextMatch').innerHTML = `<span>Sledeća kod kuće<br></span><b>Vojvodina – ${home.opponent}</b><br>${fmtDate(home.date)}`;
$('#match').innerHTML = MATCHES.map(m => `<option value="${m.id}">${m.opponent}, ${fmtDate(m.date)}</option>`).join('');
$('#spots').innerHTML = Object.entries(STANDS).map(([k, s]) => `<button class="spot" data-stand="${k}">${s.name}</button>`).join('');
mountSections($('#sadrzaj'), { onBook: id => enter('W', id), onView: n => enter({ west: 'W', east: 'E', north: 'N', south: 'S' }[n] ?? 'W') });
initScript();
const syncScript = () => { $('#script').textContent = root.dataset.script === 'cyr' ? 'Lat' : 'Ћир'; }; syncScript();
$('#script').onclick = () => { window.__setScript(root.dataset.script === 'cyr' ? 'lat' : 'cyr'); syncScript(); };
const menu = on => { $('#nav').classList.toggle('open', on); $('#menu').setAttribute('aria-expanded', on); };
$('#menu').onclick = () => menu(!$('#nav').classList.contains('open')); $('#nav').onclick = () => menu(false);

/* ---------- the stage ---------- */
const view = $('#view'), stage = createStage({ onSector: n => openSector(n), onSeat: (r, c) => choose(r, c), seatState: (r, c) => { const id = idOf(r, c); return mine(id) || picks.includes(id) ? 'on' : isTaken(stand, sector, r, c, mi()) ? 'x' : ''; } });
const docked = () => matchMedia('(max-height:480px) and (orientation:landscape)').matches;
const frameUp = () => stage.set(booking ? { booking, stand, sector, seat: picked && picked.split('-').slice(1).map(Number), ...(docked() ? { side: $('#panel').offsetWidth, panel: 0 } : { panel: $('#panel').offsetHeight }) } : {});
const setMode = m => { stage.mode(m); const air = m === 'air'; say($('#look'), air ? 'Sa terena 360°' : 'Iz vazduha'); if (air) say($('#creditName'), 'Gradske info'); else $('#creditName').textContent = 'New Digital Vision'; $('#credit').href = air ? 'https://www.youtube.com/watch?v=mJNcX10OALw' : 'https://www.newdigitalvision.com/novisad/fcvojvodina01.html'; say($('#note'), air ? 'Koncept, nije zvanični sajt' : 'Snimak pre 2013.'); };
$('#tl').onclick = () => stage.step(-1); $('#tr').onclick = () => stage.step(1);

/* ---------- booking ---------- */
const L = () => STANDS[stand], idOf = (r, c) => `${L().letter}${sector}-${r}-${c}`, mine = id => tickets.has(id, match), mi = () => MATCHES.findIndex(m => m.id === match);
/** The club has no prices for these stands, so the ones here are examples. */
const sample = () => stand === 'N' || stand === 'S';
const money = p => p === null ? 'Cena se objavljuje pre utakmice' : p.toLocaleString('sr-Latn-RS') + (sample() ? ' RSD (primer)' : ' RSD');
function enter(st = 'W', id) {
  if (id) { match = id; $('#match').value = id; }
  if (!booking) { opener = document.activeElement; returnY = scrollY; booking = true; if (stage.isPitch) setMode('air'); menu(false); root.classList.add('booking'); $$('.top, #sadrzaj').forEach(e => { e.inert = true; }); }
  openStand(st);
}
function exit() { booking = false; pick([]); sector = 0; root.classList.remove('booking', 'insector'); $$('.top, #sadrzaj').forEach(e => { e.inert = false; }); $('#map').innerHTML = ''; scrollTo({ top: returnY, behavior: 'instant' }); frameUp(); opener?.focus?.({ preventScroll: true }); }
function openStand(st) {
  stand = st; sector = 0; pick([]); root.classList.remove('insector'); const s = L(), list = s.sectors ?? [];
  $$('.b-tabs button').forEach(b => b.setAttribute('aria-pressed', b.dataset.stand === st));
  $('#seats').hidden = $('#pBack').hidden = $('#pFoot').hidden = $('#tools').hidden = true; $('#sectors').hidden = !list.length;
  $('#map').innerHTML = list.map(q => `<g data-s="${q.n}"><polygon/><text dy=".36em">${q.n}</text></g>`).join('');
  $('#sectors').innerHTML = (st === 'E' ? [...list].reverse() : list).map(q => { const p = priceFor(match, s.letter + q.n); return `<button data-s="${q.n}"><b>${q.n}</b>${p ? `<span>${p.toLocaleString('sr-Latn-RS')} RSD</span>` : ''}</button>`; }).join('');
  say($('#pTitle'), s.name); say($('#pInfo'), list.length ? `${s.info} ${priceFor(match, s.letter + 1) === null ? sample() ? 'Za ovu utakmicu nema cene.' : 'Cenu za ovu utakmicu klub objavljuje pre meča.' : 'Izaberi sektor, cene su u dinarima.'}` : s.info); frameUp();
  const a = document.activeElement; if (a === document.body || !a.offsetParent) $('.b-tabs [aria-pressed=true]').focus({ preventScroll: true });
}
function openSector(n, focus) {
  sector = n; pick([]); root.classList.add('insector'); const s = L();
  $$('#map g').forEach(g => g.classList.toggle('on', +g.dataset.s === n));
  $('#sectors').hidden = true; $('#seats').hidden = $('#pBack').hidden = $('#pFoot').hidden = $('#tools').hidden = false;
  say($('#pTitle'), `${s.name} ${n}`); say($('#pInfo'), money(priceFor(match, s.letter + n))); $('#grid').style.setProperty('--c', s.cols);
  // Istok is photographed from behind, so its grid is turned the same way: pitch on top, seat 1 on the right.
  const E = stand === 'E'; let o = ''; for (let i = 1; i <= s.rows; i++) { const r = E ? i : s.rows + 1 - i; o += `<div role="row"><b class="row">${r}</b>`; for (let j = 1; j <= s.cols; j++) { const c = E ? s.cols + 1 - j : j; o += `<button role="gridcell" tabindex="-1" data-r="${r}" data-c="${c}">${c}</button>`; } o += '</div>'; }
  $('#grid').innerHTML = o; paint(); const b = $('#seats'), p = $('.pitch'); E ? b.prepend(p) : b.append(p); b.scrollTop = E ? 0 : b.scrollHeight; b.scrollLeft = (b.scrollWidth - b.clientWidth) / 2; frameUp();
  const first = $(`#grid [data-r="1"][data-c="${s.cols >> 1}"]`); first.tabIndex = 0; if (focus) first.focus({ preventScroll: true });
}
function paint() {
  const cyr = root.dataset.script === 'cyr', t = cyr ? ['Ред', 'седиште', 'заузето', 'твоје'] : ['Red', 'sedište', 'zauzeto', 'tvoje'];
  if (sector) $$('#grid button').forEach(b => { const r = +b.dataset.r, c = +b.dataset.c, id = idOf(r, c), m = mine(id), x = !m && isTaken(stand, sector, r, c, mi()), on = m || picks.includes(id); b.className = x ? 'x' : on ? 'on' : ''; b.setAttribute('aria-disabled', x); b.setAttribute('aria-selected', on); b.setAttribute('aria-label', `${t[0]} ${r}, ${t[1]} ${c}${x ? ', ' + t[2] : m ? ', ' + t[3] : ''}`); });
  stage.paint(); $('#pick').hidden = !picked; if (!picked) return; const [sec, r, c] = picked.split('-'), n = picks.length, own = picks.every(mine), p = priceFor(match, sec);
  say($('#pickName'), n > 1 ? `Red ${r}, sedišta ${c}–${+c + n - 1}` : `Red ${r}, sedište ${c}`); say($('#pickPrice'), own ? 'Već je među tvojim kartama' : n > 1 && p !== null ? `${n} × ${p.toLocaleString('sr-Latn-RS')} = ${money(p * n)}` : money(p)); say($('[data-act=confirm]'), own ? 'Otvori karte' : n > 1 ? 'Dodaj karte' : 'Dodaj kartu');
}
let tt; const toast = m => { const t = $('#toast'); say(t, m); t.hidden = false; clearTimeout(tt); tt = setTimeout(() => { t.hidden = true; }, 3400); };
const tickets = createTickets({
  onChange(l) { for (const c of [$('#count'), $('#count2')]) { c.textContent = l.length; c.hidden = !l.length; } queueMicrotask(paint); },
  onLocate(t) { const m = /^([ZISJ])(\d)-(\d+)-(\d+)$/.exec(t.id); if (!m) return; enter(byLetter(m[1]), t.match); openSector(+m[2]); pick([t.id]); paint(); frameUp(); $$('#grid [tabindex="0"]').forEach(x => { x.tabIndex = -1; }); const b = $(`#grid [data-r="${m[3]}"][data-c="${m[4]}"]`); b.tabIndex = 0; b.scrollIntoView({ block: 'center', inline: 'center' }); },
});
function confirm() {
  if (!picked) return; const add = picks.filter(id => !mine(id)), have = tickets.list().filter(t => t.match === match).length;
  if (have + add.length > 8) return toast(have ? `Najviše 8 karata po utakmici. Već imaš ${have}.` : 'Najviše 8 karata po utakmici.');
  add.forEach(id => tickets.add({ match, id })); paint(); tickets.open(); }

const pick = list => { picks = list; picked = list[0] ?? null; };
const open1 = (r, c) => c > 0 && c <= L().cols && !mine(idOf(r, c)) && !isTaken(stand, sector, r, c, mi());
/** `qty` free seats side by side that include seat c, as close to it as possible; null when the row has no such place. */
function around(r, c) {
  for (let i = 0; i < qty; i++) { const s = c - (i % 2 ? qty - 1 - (i >> 1) : i >> 1), run = Array.from({ length: qty }, (_, k) => s + k); if (run.every(k => open1(r, k))) return run; }
  return null;
}
/** The free group nearest to the middle of the sector. */
function best() {
  const s = L(); let win = null, d = 1e9;
  for (let r = 1; r <= s.rows; r++) for (let c = 1; c + qty - 1 <= s.cols; c++) { const e = Math.hypot((r - s.rows * .55) * 1.5, c + (qty - 1) / 2 - (s.cols + 1) / 2); if (e < d && Array.from({ length: qty }, (_, k) => c + k).every(k => open1(r, k))) { d = e; win = [r, c]; } }
  if (win) choose(...win); else toast('U ovom sektoru nema toliko slobodnih mesta zajedno.');
}
function amount(d) {
  qty = Math.min(8, Math.max(1, qty + d)); $('#qty').textContent = qty; $('#less').disabled = qty === 1; $('#more').disabled = qty === 8;
  if (picked && !mine(picked)) { const [, r, c] = picked.split('-').map(Number); if (around(r, c)) choose(r, c); else { pick([]); paint(); frameUp(); toast('Ovde nema toliko slobodnih mesta zajedno. Izaberi drugo.'); } }
}
function choose(r, c) { const b = $(`#grid [data-r="${r}"][data-c="${c}"]`); if (b.className === 'x') return toast('To sedište je zauzeto.');
  const run = mine(idOf(r, c)) ? [c] : around(r, c); if (!run) return toast('Ovde nema toliko slobodnih mesta zajedno. Probaj drugi red.'); pick(run.map(k => idOf(r, k))); $$('#grid [tabindex="0"]').forEach(x => { x.tabIndex = -1; }); b.tabIndex = 0; $('#toast').hidden = true; paint(); frameUp(); b.scrollIntoView({ block: 'nearest', inline: 'nearest' }); }
$('#grid').onclick = e => { const b = e.target.closest('button'); if (b) choose(+b.dataset.r, +b.dataset.c); };
$('#grid').onkeydown = e => { const d = { ArrowUp: [1, 0], ArrowDown: [-1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] }[e.key], b = e.target.closest('button'); if (!d || !b) return; e.preventDefault(); const k = stand === 'E' ? -1 : 1, n = $(`#grid [data-r="${+b.dataset.r + d[0] * k}"][data-c="${+b.dataset.c + d[1] * k}"]`); if (n) { b.tabIndex = -1; n.tabIndex = 0; n.focus(); n.scrollIntoView({ block: 'nearest', inline: 'nearest' }); } };
$('#sectors').onclick = e => { const b = e.target.closest('button'); if (b) openSector(+b.dataset.s, true); };
$('#sectors').onpointerover = e => { const b = e.target.closest('button'); $$('#map g').forEach(g => g.classList.toggle('hot', g.dataset.s === b?.dataset.s)); }; $('#sectors').onpointerleave = () => $$('#map g').forEach(g => g.classList.remove('hot'));
$('#pBack').onclick = () => openStand(stand); $('#match').onchange = e => { match = e.target.value; const s = sector; openStand(stand); if (s) openSector(s); };
const acts = { book: () => enter('W'), less: () => amount(-1), more: () => amount(1), best, look: () => setMode(stage.isPitch ? 'air' : 'pitch'), tickets: () => tickets.open(), exit, confirm };
document.addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; if (b.dataset.act) acts[b.dataset.act]?.(); else if (b.dataset.stand) enter(b.dataset.stand); });
addEventListener('keydown', e => { if (!booking || $('dialog[open]')) return; if (e.key === 'Escape') sector ? openStand(stand) : exit(); });
$('#script').addEventListener('click', paint);

const onScroll = () => $('.top').classList.toggle('solid', scrollY > view.clientHeight - 90);
addEventListener('scroll', onScroll, { passive: true }); addEventListener('resize', () => { if (booking) { frameUp(); $('#grid .on')?.scrollIntoView({ block: 'nearest', inline: 'nearest' }); } }); onScroll(); setMode('air');
window.__k = { get state() { return { booking, stand, sector, picked, picks, qty, match, ...stage.state() }; }, stage };
