import { STANDS, LEVEL, level, isTaken } from './stands.js';
import { createTickets } from './tickets.js';
import { MATCHES, priceFor, fmtDate } from './matches.js';
import { mountSections, initScript } from '../../v2/src/sections.js';
import './tokens.css'; import '../../v2/src/sections.css'; import '../../v2/src/tickets.css'; import './app.css';

const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)], root = document.documentElement;
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches, clamp = (v, a, b) => Math.min(Math.max(v, a), b), rad = Math.PI / 180;
const say = (el, t) => { el.textContent = t; window.__script?.(el); };
const home = MATCHES.find(m => new Date(m.date + 'T23:59:59') > new Date()) ?? MATCHES[0];
let match = home.id, booking = false, stand = 'W', sector = 0, picked = null, returnY = 0, opener = null;

/* ---------- page ---------- */
$$('[data-lat]').forEach(e => { e.textContent = e.dataset.lat; });
$('#nextMatch').innerHTML = `<b>Vojvodina – ${home.opponent}</b><br>${fmtDate(home.date)} na Karađorđu`;
$('#match').innerHTML = MATCHES.map(m => `<option value="${m.id}">${m.opponent}, ${fmtDate(m.date)}</option>`).join('');
$('#spots').innerHTML = Object.entries(STANDS).map(([k, s]) => `<button class="spot" data-stand="${k}">${s.name}</button>`).join('');
mountSections($('#sadrzaj'), { onBook: id => enter('W', id), onView: n => enter({ west: 'W', east: 'E', north: 'N', south: 'S' }[n] ?? 'W') });
initScript();
const syncScript = () => { $('#script').textContent = root.dataset.script === 'cyr' ? 'Lat' : 'Ћир'; }; syncScript();
$('#script').onclick = () => { window.__setScript(root.dataset.script === 'cyr' ? 'lat' : 'cyr'); syncScript(); };
const menu = on => { $('#nav').classList.toggle('open', on); $('#menu').setAttribute('aria-expanded', on); };
$('#menu').onclick = () => menu(!$('#nav').classList.contains('open')); $('#nav').onclick = () => menu(false);

/* ---------- the photo: a CSS cube, no WebGL ----------
   Each side is cut into 4 x 4 tiles. Browsers drop whole images that reach behind the camera, so tiles back there are hidden here,
   and each tile gets its full transform, because shared 3D sorting also loses pieces. */
const N = 4, SIZE = 1400 / N, tiles = [];
const FACES = [['front', '', (a, b) => [a, b, -1]], ['right', 'rotateY(-90deg)', (a, b) => [1, b, a]], ['back', 'rotateY(180deg)', (a, b) => [-a, b, 1]], ['left', 'rotateY(90deg)', (a, b) => [-1, b, -a]], ['up', 'rotateX(-90deg)', (a, b) => [a, 1, b]], ['down', 'rotateX(90deg)', (a, b) => [a, -1, -b]]];
for (const [name, turned, to] of FACES) for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
  const el = document.createElement('i'); el.className = name;
  el.style.backgroundPosition = `${-x * SIZE}px ${-y * SIZE}px`;
  $('#cube').append(el);
  tiles.push({ el, on: true, own: `rotateZ(${-LEVEL}deg) ${turned} translate3d(${(x - N / 2) * SIZE}px,${(y - N / 2) * SIZE}px,-698px)`, c: [[x, y], [x + 1, y], [x, y + 1], [x + 1, y + 1]].map(([p, q]) => level(to(p / N * 2 - 1, 1 - q / N * 2))) });
}
const cam = { yaw: innerWidth < 701 ? -9 : -24, pitch: 9, fov: 60 }, goal = { ...cam };
let w = 1, h = 1, f = 1, drift = !calm, visible = true, dirty = true, last = performance.now();
const project = v => {
  const a = cam.yaw * rad, p = cam.pitch * rad, x = v[0] * Math.cos(a) + v[2] * Math.sin(a), z = -v[0] * Math.sin(a) + v[2] * Math.cos(a);
  const y2 = v[1] * Math.cos(p) + z * Math.sin(p), z2 = -v[1] * Math.sin(p) + z * Math.cos(p);
  return z2 > -.06 ? null : [w / 2 - f * x / z2, h / 2 + f * y2 / z2];
};
const at = (yaw, pitch) => [Math.sin(yaw * rad) * Math.cos(pitch * rad), Math.sin(pitch * rad), -Math.cos(yaw * rad) * Math.cos(pitch * rad)];
/** Vertical field of view that shows `deg` degrees across, within limits. */
const across = (deg, lo, hi) => clamp(2 * Math.atan(Math.tan(deg * rad / 2) * h / w) / rad, lo, hi);
/** Pitch that puts a point of elevation `el` at height `k` (0 top, 1 bottom) of the screen. */
const pitchFor = (el, k, fov) => el + Math.atan((k - .5) * 2 * Math.tan(fov * rad / 2)) / rad;
const look = (yaw, pitch, fov, now) => { goal.yaw = cam.yaw + ((yaw - cam.yaw + 540) % 360 + 360) % 360 - 180; goal.pitch = pitch; goal.fov = fov; if (now || calm) Object.assign(cam, goal); dirty = true; };
function rest(now) {
  const panel = booking ? $('#panel').offsetHeight : 0, k = booking ? (h - panel) / h * .62 : .66;
  if (!booking) { const v = across(92, 42, 66); return look(goal.yaw, pitchFor(1, k, v), v, now); }
  const s = STANDS[stand].sectors?.[sector - 1];
  if (s) { const v = across(42, 24, 46); return look(s.yaw, pitchFor(1.5, k, v), v, now); }
  const v = across(stand === 'W' || stand === 'E' ? 104 : 84, 34, 58); look(STANDS[stand].yaw, pitchFor(1.5, k, v), v, now);
}
function draw() {
  f = h / 2 / Math.tan(cam.fov * rad / 2);
  const turned = `perspective(${f}px) translateZ(${f}px) rotateX(${cam.pitch}deg) rotateY(${cam.yaw}deg) `;
  const sy = Math.sin(cam.yaw * rad), cy = Math.cos(cam.yaw * rad), sp = Math.sin(cam.pitch * rad), cp = Math.cos(cam.pitch * rad);
  for (const t of tiles) { const on = t.c.every(v => v[1] * sp + (v[0] * sy - v[2] * cy) * cp > .04); if (on !== t.on) { t.on = on; t.el.style.display = on ? '' : 'none'; } if (on) t.el.style.transform = turned + t.own; }
  $$('.spot').forEach(b => { const p = project(at(STANDS[b.dataset.stand].yaw, -3.4)); b.hidden = !p || p[0] < 60 || p[0] > w - 60; if (p) b.style.transform = `translate(${p[0].toFixed(1)}px,${p[1].toFixed(1)}px)`; });
  const list = booking ? STANDS[stand].sectors ?? [] : [];
  list.forEach((s, i) => {
    const g = $('#map').children[i]; if (!g) return; const c = s.corners.map(project), m = project(s.mid), ok = c.every(Boolean) && m; g.style.display = ok ? '' : 'none'; if (!ok) return;
    g.children[0].setAttribute('points', c.map(p => p.map(n => n.toFixed(1)).join()).join(' ')); g.children[1].setAttribute('x', m[0]); g.children[1].setAttribute('y', m[1]);
  });
}
function frame(now) {
  requestAnimationFrame(frame); const dt = Math.min((now - last) / 1000, .1); last = now;
  if (!visible || document.hidden) return;
  if (drift && !booking && !drag) { goal.yaw += dt * 2.2; dirty = true; }
  if (!dirty) return; dirty = false; const k = calm ? 1 : 1 - Math.exp(-dt * (drag ? 18 : 5));
  for (const n in cam) { const d = goal[n] - cam[n]; if (Math.abs(d) > .004) { cam[n] += d * k; dirty = true; } else cam[n] = goal[n]; }
  draw();
}
function resize() { w = $('#view').clientWidth; h = $('#view').clientHeight; rest(true); }

let drag = null, moved = 0; const pano = $('#pano'), view = $('#view');
view.addEventListener('pointerdown', e => { if (e.target.closest('button,a,select,label,.panel,.b-top') || e.button) return; drag = [e.clientX, e.clientY, goal.yaw, goal.pitch]; moved = 0; });
addEventListener('pointermove', e => {
  if (!drag) return; const dx = e.clientX - drag[0], dy = e.clientY - drag[1]; moved = Math.max(moved, Math.hypot(dx, dy)); if (moved < 5) return;
  drift = false; root.classList.add('looked'); const k = cam.fov / h; goal.yaw = drag[2] - dx * k; if (booking || e.pointerType === 'mouse') goal.pitch = clamp(drag[3] + dy * k, -50, 70); dirty = true; view.classList.add('drag');
});
const drop = () => { drag = null; view.classList.remove('drag'); }; addEventListener('pointerup', drop); addEventListener('pointercancel', drop);
view.addEventListener('wheel', e => { if (!booking || e.target.closest('.panel')) return; e.preventDefault(); goal.fov = clamp(goal.fov * Math.exp(clamp(e.deltaY, -120, 120) * .0012), 22, 75); dirty = true; }, { passive: false });
const turn = d => { drift = false; root.classList.add('looked'); goal.yaw += d; dirty = true; };
$('#tl').onclick = () => turn(-45); $('#tr').onclick = () => turn(45);
new IntersectionObserver(([e]) => { visible = e.isIntersecting; }).observe(view);

/* ---------- booking ---------- */
const L = () => STANDS[stand], idOf = (r, c) => `${L().letter}${sector}-${r}-${c}`, mine = id => tickets.has(id, match), mi = () => MATCHES.findIndex(m => m.id === match);
const money = p => p === null ? 'Cena se objavljuje pre utakmice' : p.toLocaleString('sr-Latn-RS') + ' RSD';
function enter(st = 'W', id) {
  if (id) { match = id; $('#match').value = id; }
  if (!booking) { opener = document.activeElement; returnY = scrollY; booking = true; drift = false; menu(false); root.classList.add('booking'); $$('.top, #sadrzaj').forEach(e => { e.inert = true; }); w = view.clientWidth; h = view.clientHeight; visible = true; }
  openStand(st);
}
function exit() { booking = false; picked = null; sector = 0; root.classList.remove('booking', 'insector'); $$('.top, #sadrzaj').forEach(e => { e.inert = false; }); $('#map').innerHTML = ''; scrollTo({ top: returnY, behavior: 'instant' }); w = view.clientWidth; h = view.clientHeight; rest(); opener?.focus?.({ preventScroll: true }); }
function openStand(st) {
  stand = st; sector = 0; picked = null; root.classList.remove('insector'); const s = L(), list = s.sectors ?? [];
  $$('.b-tabs button').forEach(b => b.setAttribute('aria-pressed', b.dataset.stand === st));
  $('#seats').hidden = $('#pBack').hidden = $('#pFoot').hidden = true; $('#sectors').hidden = !list.length;
  $('#map').innerHTML = list.map(q => `<g data-s="${q.n}"><polygon/><text dy=".36em">${q.n}</text></g>`).join('');
  $('#sectors').innerHTML = list.map(q => { const p = priceFor(match, s.letter + q.n); return `<button data-s="${q.n}"><b>${q.n}</b>${p ? `<span>${p.toLocaleString('sr-Latn-RS')}</span>` : ''}</button>`; }).join('');
  say($('#pTitle'), s.name); say($('#pInfo'), list.length ? `${s.info} ${priceFor(match, s.letter + 1) === null ? 'Cenu za ovu utakmicu klub objavljuje pre meča.' : 'Izaberi sektor, cene su u dinarima.'}` : s.info); rest(); dirty = true;
}
function openSector(n, focus) {
  sector = n; picked = null; root.classList.add('insector'); const s = L();
  $$('#map g').forEach(g => g.classList.toggle('on', +g.dataset.s === n));
  $('#sectors').hidden = true; $('#seats').hidden = $('#pBack').hidden = $('#pFoot').hidden = false;
  say($('#pTitle'), `${s.name} ${n}`); say($('#pInfo'), money(priceFor(match, s.letter + n))); $('#grid').style.setProperty('--c', s.cols);
  let o = ''; for (let r = s.rows; r > 0; r--) { o += `<div role="row"><b class="row">${r}</b>`; for (let c = 1; c <= s.cols; c++) o += `<button role="gridcell" tabindex="-1" data-r="${r}" data-c="${c}">${c}</button>`; o += '</div>'; }
  $('#grid').innerHTML = o; paint(); const b = $('#seats'); b.scrollTop = b.scrollHeight; b.scrollLeft = (b.scrollWidth - b.clientWidth) / 2; rest(); dirty = true;
  const first = $(`#grid [data-r="1"][data-c="${s.cols >> 1}"]`); first.tabIndex = 0; if (focus) first.focus({ preventScroll: true });
}
function paint() {
  const cyr = root.dataset.script === 'cyr', t = cyr ? ['Ред', 'седиште', 'заузето', 'твоје'] : ['Red', 'sedište', 'zauzeto', 'tvoje'];
  if (sector) $$('#grid button').forEach(b => { const r = +b.dataset.r, c = +b.dataset.c, id = idOf(r, c), m = mine(id), x = !m && isTaken(stand, sector, r, c, mi()), on = m || picked === id; b.className = x ? 'x' : on ? 'on' : ''; b.setAttribute('aria-disabled', x); b.setAttribute('aria-selected', on); b.setAttribute('aria-label', `${t[0]} ${r}, ${t[1]} ${c}${x ? ', ' + t[2] : m ? ', ' + t[3] : ''}`); });
  $('#pick').hidden = !picked; if (!picked) return; const [, r, c] = picked.split('-'), own = mine(picked);
  say($('#pickName'), `Red ${r}, sedište ${c}`); say($('#pickPrice'), own ? 'Već je među tvojim kartama' : money(priceFor(match, picked.split('-')[0]))); say($('[data-act=confirm]'), own ? 'Otvori karte' : 'Dodaj kartu');
}
let tt; const toast = m => { const t = $('#toast'); say(t, m); t.hidden = false; clearTimeout(tt); tt = setTimeout(() => { t.hidden = true; }, 3400); };
const tickets = createTickets({
  onChange(l) { for (const c of [$('#count'), $('#count2')]) { c.textContent = l.length; c.hidden = !l.length; } queueMicrotask(paint); },
  onLocate(t) { const m = /^([ZI])(\d)-(\d+)-(\d+)$/.exec(t.id); if (!m) return; enter(m[1] === 'Z' ? 'W' : 'E', t.match); openSector(+m[2]); picked = t.id; paint(); $$('#grid [tabindex="0"]').forEach(x => { x.tabIndex = -1; }); const b = $(`#grid [data-r="${m[3]}"][data-c="${m[4]}"]`); b.tabIndex = 0; b.scrollIntoView({ block: 'center', inline: 'center' }); },
});
function confirm() { if (!picked) return; if (!mine(picked) && !tickets.add({ match, id: picked })) return toast('Možeš izabrati najviše 8 karata za jednu utakmicu.'); paint(); tickets.open(); }

$('#grid').onclick = e => { const b = e.target.closest('button'); if (!b) return; if (b.className === 'x') return toast('To sedište je zauzeto.'); picked = idOf(b.dataset.r, b.dataset.c); $$('#grid [tabindex="0"]').forEach(x => { x.tabIndex = -1; }); b.tabIndex = 0; $('#toast').hidden = true; paint(); };
$('#grid').onkeydown = e => { const d = { ArrowUp: [1, 0], ArrowDown: [-1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] }[e.key], b = e.target.closest('button'); if (!d || !b) return; e.preventDefault(); const n = $(`#grid [data-r="${+b.dataset.r + d[0]}"][data-c="${+b.dataset.c + d[1]}"]`); if (n) { b.tabIndex = -1; n.tabIndex = 0; n.focus(); n.scrollIntoView({ block: 'nearest', inline: 'nearest' }); } };
$('#sectors').onclick = e => { const b = e.target.closest('button'); if (b) openSector(+b.dataset.s, true); };
$('#sectors').onpointerover = e => { const b = e.target.closest('button'); $$('#map g').forEach(g => g.classList.toggle('hot', g.dataset.s === b?.dataset.s)); }; $('#sectors').onpointerleave = () => $$('#map g').forEach(g => g.classList.remove('hot'));
$('#map').onclick = e => { const g = e.target.closest('g'); if (g && moved < 5) openSector(+g.dataset.s); };
$('#pBack').onclick = () => openStand(stand); $('#match').onchange = e => { match = e.target.value; const s = sector; openStand(stand); if (s) openSector(s); };
const acts = { book: () => enter('W'), look: () => { root.classList.add('looked'); turn(90); }, tickets: () => tickets.open(), exit, confirm };
document.addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; if (b.dataset.act) acts[b.dataset.act]?.(); else if (b.dataset.stand && (!b.classList.contains('spot') || moved < 5)) enter(b.dataset.stand); });
addEventListener('keydown', e => { if (!booking || $('dialog[open]')) return; if (e.key === 'Escape') sector ? openStand(stand) : exit(); });
$('#script').addEventListener('click', paint);

const onScroll = () => $('.top').classList.toggle('solid', scrollY > view.clientHeight - 90);
addEventListener('scroll', onScroll, { passive: true }); addEventListener('resize', resize); onScroll(); resize(); requestAnimationFrame(frame);
window.__k = { get state() { return { booking, stand, sector, picked, match, cam: { ...cam }, moving: dirty }; }, look };
