import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { createStadium } from './stadium.js';
import { createSurroundings } from './surroundings.js';
import { createTickets } from './tickets.js';
import { mountSections, initScript } from './sections.js';
import { MATCHES, priceFor, fmtDate } from './matches.js';
import { seats, index, plan, letter, code, isTaken, at, sectorU, rowO, rowY } from './seats.js';
import './tokens.css'; import './app.css'; import './sections.css'; import './tickets.css';

const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)], root = document.documentElement;
const { clamp, lerp } = THREE.MathUtils, calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const lowPower = matchMedia('(pointer: coarse)').matches;
const label = q => `${STANDS[q.st].name} ${q.s} · Red ${q.r} · Sedište ${q.c}`, rsd = n => n.toLocaleString('sr-Latn-RS') + ' RSD';
const STANDS = {
  W: { name: 'Zapad', info: '4.302 mesta, jedina natkrivena tribina. Izaberi sektor.' }, E: { name: 'Istok', info: '2.772 mesta naspram zapada. Izaberi sektor.' },
  N: { name: 'Sever', info: '3.994 mesta, završena 1991. Cena za sever nije u zvaničnom cenovniku.' }, S: { name: 'Jug', info: '3.480 mesta, obnovljena 2013. Namenjena isključivo gostujućim navijačima.' },
};

/* ---------- the site works even without 3D ---------- */
const home = MATCHES.find(m => new Date(m.date + 'T23:59:59') > new Date()) ?? MATCHES[0];
let api = null, match = home.id;
$('#nextMatch').innerHTML = `<b>Vojvodina – ${home.opponent}</b><br>${fmtDate(home.date)} na Karađorđu`;
$('#match').innerHTML = MATCHES.map(m => `<option value="${m.id}">${m.opponent}, ${fmtDate(m.date)}</option>`).join('');
$$('[data-lat]').forEach(e => { e.textContent = e.dataset.lat; }); // written in Cyrillic for viewers without scripts
initScript();
let early = null; // a booking tap made before the 3D is ready
const when = f => { if (api) return f(); early = f; scrollTo({ top: 0 }); if (!root.classList.contains('no3d')) say($('#status'), '3D stadion se učitava, odmah otvaram izbor sedišta…'); };
document.addEventListener('click', e => { if (!api && e.target.closest('[data-act=book]')) when(() => api.book()); });
mountSections($('#sadrzaj'), { onBook: id => when(() => api.book(id)), onView: n => when(() => api.show({ west: 'W', east: 'E', north: 'N', south: 'S' }[n] ?? 'W')) });
const syncScript = () => { $('#script').textContent = root.dataset.script === 'cyr' ? 'Lat' : 'Ћир'; };
syncScript(); window.__script?.();
$('#script').onclick = () => { const v = root.dataset.script === 'cyr' ? 'lat' : 'cyr'; window.__setScript(v); syncScript(); };
const menu = on => { $('#nav').classList.toggle('open', on); $('#menu').setAttribute('aria-expanded', on); };
$('#menu').onclick = () => menu(!$('#nav').classList.contains('open')); $('#nav').onclick = () => menu(false);
const say = (el, t) => { el.textContent = t; window.__script?.(el); };

// If an earlier try never finished (a phone ran out of memory and reloaded), start lighter; after two, skip 3D.
const KEY = 'karadjordje.boot', tries = { get n() { try { return +sessionStorage.getItem(KEY) || 0; } catch { return 0; } }, set n(v) { try { sessionStorage.setItem(KEY, v); } catch {} } };
const pastTries = tries.n, wait = ms => new Promise(r => setTimeout(r, ms));
if (pastTries > 1) { tries.n = 0; window.__fail('3D је искључен после два неуспела покушаја. Освежи страницу за нови покушај.'); }
else { tries.n = pastTries + 1; boot().catch(e => { console.error(e); tries.n = 0; window.__fail(e?.message ?? e); }); }

async function boot() {
  await wait(60); // let the page paint first
  await Promise.race([wait(2500), Promise.all(['600 40px Naslov', '800 40px Onest'].map(f => document.fonts.load(f, 'ФК ВОЈВОДИНА КАРАЂОРЂЕ Đ 0123')))]).catch(() => {});
  const lite = pastTries > 0, canvas = $('#gl'), renderer = new THREE.WebGLRenderer({ canvas, antialias: !lite, powerPreference: lowPower ? 'default' : 'high-performance' });
  renderer.toneMapping = THREE.NeutralToneMapping; renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; renderer.shadowMap.autoUpdate = false;
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(30, 1, 1, 4000);
  const pm = new THREE.PMREMGenerator(renderer); scene.environment = pm.fromScene(new RoomEnvironment(), .04).texture;
  const hemi = new THREE.HemisphereLight(0xffffff, 0x8d7f70, 1), sun = new THREE.DirectionalLight(0xffffff, 1); sun.castShadow = true;
  sun.shadow.mapSize.setScalar(lite ? 1024 : lowPower ? 2048 : 4096); sun.shadow.bias = -.0004; sun.shadow.normalBias = .05;
  Object.assign(sun.shadow.camera, { left: -128, right: 128, top: 104, bottom: -104, near: 20, far: 420 }); scene.add(hemi, sun);
  const spots = [[70, 70], [-70, 70], [70, -70], [-70, -70]].map(([x, z]) => { const s = new THREE.SpotLight(0xfff6e6, 0, 0, .62, .75, 0); s.position.set(x, 46, z); s.target.position.set(-x * .12, 2, -z * .3); scene.add(s, s.target); return s; });
  const stadium = createStadium({ lowPower }); await wait(0); const city = createSurroundings(); scene.add(stadium.root, city.root);

  /* ---- state ---- */
  let booking = false, view = 'site', stand = 'W', sector = 5, picked = -1, hover = -1, dirty = true, w = 1, h = 1, tween = null, prog = -1, mode = 'dusk', returnY = 0, opener = null, onscreen = true;
  const wake = () => { dirty = true; }, mi = () => MATCHES.findIndex(m => m.id === match);
  const mine = q => tickets.has(q.id, match), taken = q => isTaken(q, mi()) && !mine(q);
  const paint = i => { const q = seats[i], close = view === 'sector' || view === 'seat'; stadium.setSeatColor(i, i === picked || mine(q) ? 0xf0a80c : i === hover ? 0xf2701f : close && taken(q) ? 0x4a4c52 : q.white ? 0xe4e2dc : 0xbd1026); };
  const paintAll = () => { seats.forEach((_, i) => paint(i)); wake(); };
  function setMode(m) {
    mode = m; const d = m === 'dusk'; city.setMode(m); stadium.setMode(m);
    hemi.color.set(d ? 0x8f93c9 : 0xeaf3ff); hemi.groundColor.set(d ? 0x4a2b2c : 0x8d7f70); hemi.intensity = d ? .75 : 1; scene.environmentIntensity = d ? .2 : .38;
    sun.color.set(d ? 0xffa873 : 0xfff3de); sun.intensity = d ? .8 : 2.4; sun.position.set(...(d ? [-120, 95, -40] : [-85, 135, 105])); spots.forEach(s => { s.intensity = d ? .95 : 0; });
    renderer.toneMappingExposure = d ? 1.05 : .95; renderer.shadowMap.needsUpdate = true; root.dataset.mode = m;
    $('#mode').setAttribute('aria-pressed', d); say($('#mode span'), d ? 'Veče' : 'Dan'); wake();
  }

  /* ---- camera: target, distance, angles ---- */
  const rig = { x: 0, y: 0, z: 0, d: 300, yaw: 0, pitch: .3, fov: 36, sx: 0, sy: 0 }, goal = { ...rig }, asp = () => w / h, T = Math.tan(Math.PI / 12), narrow = () => w <= 700;
  const near = (a, b) => b + Math.atan2(Math.sin(a - b), Math.cos(a - b));
  const seatPose = q => ({ x: q.x, y: q.y + 1.22, z: q.z, d: .01, yaw: q.ry + Math.PI, pitch: .06, fov: narrow() ? 74 : 60, sx: 0, sy: 0 });
  const pose = {
    stand() {
      const f = narrow(), fit = (half, min) => Math.max(half / (.92 * T * asp()), min);
      if (stand === 'W') return { x: 0, y: f ? 2 : 5, z: f ? -34 : -60, d: fit(56, 108), yaw: 0, pitch: f ? .6 : .15, fov: 30, sx: 0, sy: .05 };
      if (stand === 'E') return { x: 0, y: 2, z: f ? 34 : 56, d: fit(66, 130), yaw: Math.PI, pitch: f ? .6 : .26, fov: 30, sx: 0, sy: .05 };
      const s = stand === 'N' ? 1 : -1; return { x: s * (f ? 60 : 90), y: 3, z: 0, d: fit(70, 140), yaw: -s * Math.PI / 2, pitch: f ? .6 : .24, fov: 30, sx: 0, sy: .05 };
    },
    sector() { const P = plan(stand), m = (P.rows + 1) / 2, p = at(stand, sectorU(stand, sector), rowO(stand, m), rowY(stand, m)); return { x: p.x, y: p.y + .3, z: p.z, d: clamp(P.width * .62 / (T * asp()), stand === 'W' ? 25 : 18, 46), yaw: p.ry, pitch: .42, fov: 30, sx: 0, sy: 0 }; },
    close: q => ({ x: q.x, y: q.y + .5, z: q.z, d: clamp(1.9 / (T * asp()), 4.8, 8), yaw: q.ry, pitch: .4, fov: 30, sx: 0, sy: narrow() ? -.1 : -.05 }),
    seat: seatPose,
  };
  // Scroll story: four shots, blended by scroll progress.
  const story = () => {
    const n = narrow(), q = seats[index.get('Z5-14-12')], wide = clamp(118 / (.325 * asp()), 230, 420), s = seatPose(q);
    return [
      [0, { x: 0, y: 0, z: 0, d: wide, yaw: .25, pitch: n ? .3 : .2, fov: 36, sx: 0, sy: n ? .15 : .17 }],
      [.16, { x: 0, y: 0, z: 0, d: wide * .93, yaw: .17, pitch: n ? .3 : .2, fov: 36, sx: 0, sy: n ? .15 : .17 }],
      [.4, { x: n ? 0 : -6, y: 7, z: -60, d: n ? 120 : 98, yaw: .48, pitch: .13, fov: 34, sx: n ? 0 : .06, sy: -.06 }],
      [.7, { x: n ? 4 : 2, y: 6.5, z: -60, d: n ? 88 : 60, yaw: -.12, pitch: .2, fov: 34, sx: n ? 0 : -.08, sy: -.04 }],
      [.84, { x: q.x, y: q.y + 1.5, z: q.z - .5, d: 7, yaw: -.03, pitch: .3, fov: 40, sx: 0, sy: 0 }],
      [.93, { ...s, yaw: Math.PI + .35 }], [1.01, { ...s, yaw: Math.PI - .12 }],
    ];
  };
  let shots = [];
  function storyPose(p) {
    let i = 0; while (i < shots.length - 2 && p > shots[i + 1][0]) i++;
    const [a, A] = shots[i], [b, B] = shots[i + 1]; let t = clamp((p - a) / (b - a), 0, 1); t = t * t * (3 - 2 * t);
    const o = {}; for (const k in rig) o[k] = k === 'd' ? Math.exp(lerp(Math.log(A.d), Math.log(B.d), t)) : lerp(A[k], B[k], t); return o;
  }
  const jump = p => { p.yaw = near(p.yaw, 0); Object.assign(rig, p); Object.assign(goal, p); tween = null; wake(); };
  function fly(p, ms = 1500) { p = { ...p, yaw: near(p.yaw, rig.yaw) }; Object.assign(goal, p); if (calm) return jump(p); tween = { from: { ...rig }, to: p, t0: performance.now(), ms }; wake(); }
  const through = f => { if (calm) return f(); $('#fade').classList.add('on'); setTimeout(() => { f(); setTimeout(() => $('#fade').classList.remove('on'), 110); }, 280); };

  /* ---- views ---- */
  const selectable = () => stand === 'W' || stand === 'E';
  function setView(v) {
    const was = view; view = v; root.dataset.view = v; hover = -1; $('#tip').hidden = true;
    const c = v === 'sector' || v === 'seat'; stadium.detail(c ? stand : null, sector);
    if (c !== (was === 'sector' || was === 'seat')) paintAll();
    say($('#sec'), `${STANDS[stand].name} ${sector}`); bar(); wake();
  }
  function chips() {
    say($('#standName'), STANDS[stand].name); const pr = selectable() && priceFor(match, letter[stand] + '1') === null;
    say($('#standInfo'), pr ? 'Cenu za ovu utakmicu klub objavljuje pre meča. Izaberi sektor.' : STANDS[stand].info);
    $$('.b-tabs button').forEach(b => b.setAttribute('aria-pressed', b.dataset.stand === stand));
    $('#chips').innerHTML = !selectable() ? '' : Array.from({ length: plan(stand).sectors }, (_, i) => { const n = letter[stand] + (i + 1), p = priceFor(match, n); return `<button class="chip" data-s="${i + 1}" aria-label="${STANDS[stand].name} ${i + 1}${p ? ', ' + p + ' dinara' : ''}">${i + 1}${p ? `<small>${p.toLocaleString('sr-Latn-RS')}</small>` : ''}</button>`; }).join('');
    window.__script?.($('#chips')); wake();
  }
  function goStand(s = stand, quick) { stand = s; picked = -1; setView('stand'); paintAll(); chips(); quick ? jump(pose.stand()) : fly(pose.stand(), 1500); }
  function goSector(n) { if (!selectable()) return; sector = clamp(n, 1, plan(stand).sectors); if (picked >= 0 && (seats[picked].s !== sector || seats[picked].st !== stand)) unpick(); setView('sector'); fly(pose.sector(), 1100); }
  function enter(s = 'W', from) {
    if (booking) return goStand(s); opener = from ?? document.activeElement; returnY = scrollY; booking = true; menu(false);
    through(() => { root.classList.add('booking'); $$('.top, #sadrzaj').forEach(e => { e.inert = true; }); canvas.tabIndex = 0; resize(); goStand(s, true); canvas.focus({ preventScroll: true }); });
  }
  function exit() { through(() => { booking = false; picked = -1; root.classList.remove('booking'); $$('.top, #sadrzaj').forEach(e => { e.inert = false; }); canvas.tabIndex = -1; setView('site'); scrollTo({ top: returnY, behavior: 'instant' }); resize(); opener?.focus?.({ preventScroll: true }); }); }
  const ready = { book(id, el) { if (id) { match = id; $('#match').value = id; paintAll(); } enter('W', el); }, show: s => enter(s) };

  function pick(i, move = true) {
    const q = seats[i]; if (taken(q)) return toast('To sedište je zauzeto.');
    const o = picked; picked = i; hover = -1; if (o >= 0) paint(o); paint(i);
    if (sector !== q.s || stand !== q.st || view !== 'sector') { stand = q.st; sector = q.s; setView('sector'); }
    $('#tip').hidden = $('#toast').hidden = true; bar(); if (move) fly(pose.close(q), 900); wake();
  }
  function unpick() { const o = picked; picked = -1; if (o >= 0) paint(o); bar(); wake(); }
  function bar() {
    $('#pick').hidden = !(picked >= 0 && view === 'sector'); if (picked < 0) return;
    const q = seats[picked], p = priceFor(match, code(q)), own = mine(q);
    say($('#pickName'), label(q)); say($('#seatName'), label(q)); say($('#pickPrice'), own ? 'Već je među tvojim kartama' : p === null ? 'Cena se objavljuje pre utakmice' : rsd(p));
    $$('[data-act=confirm]').forEach(b => say(b, own ? 'Otvori karte' : 'Dodaj kartu'));
  }
  let tt; function toast(m) { const t = $('#toast'); say(t, m); t.hidden = false; clearTimeout(tt); tt = setTimeout(() => { t.hidden = true; }, 3400); }
  const tickets = createTickets({
    onChange(l) { for (const c of [$('#count'), $('#count2')]) { c.textContent = l.length; c.hidden = !l.length; } queueMicrotask(() => { paintAll(); bar(); }); },
    onLocate(t) { const i = index.get(t.id); if (i === undefined) return; match = t.match; $('#match').value = match; const go = () => { paintAll(); chips(); pick(i); }; if (booking) go(); else { enter(seats[i].st); setTimeout(go, calm ? 0 : 460); } },
  });
  function confirm() {
    if (picked < 0) return; const q = seats[picked];
    if (!mine(q) && !tickets.add({ match, id: q.id })) return toast('Možeš izabrati najviše 8 karata za jednu utakmicu.');
    if (view === 'seat') { setView('sector'); jump(pose.close(q)); } bar(); tickets.open();
  }
  const look = () => through(() => { setView('seat'); jump(pose.seat(seats[picked])); }), unlook = () => through(() => { setView('sector'); jump(pose.close(seats[picked])); });

  /* ---- input ---- */
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), v3 = new THREE.Vector3();
  const hit = (x, y) => { ndc.set(x / w * 2 - 1, 1 - y / h * 2); ray.setFromCamera(ndc, camera); return ray.intersectObject(stadium.proxy)[0]?.instanceId ?? -1; };
  function setHover(i, x, y) {
    if (i !== hover) { const o = hover; hover = i; if (o >= 0) paint(o); if (i >= 0 && !taken(seats[i])) paint(i); wake(); if (i >= 0) say($('#tip'), label(seats[i]) + (mine(seats[i]) ? ' · tvoje' : taken(seats[i]) ? ' · zauzeto' : '')); }
    $('#tip').hidden = i < 0 || i === picked; canvas.classList.toggle('hit', i >= 0); if (i >= 0) $('#tip').style.transform = `translate(${clamp(x, 120, w - 120)}px,${y}px)`;
  }
  function zoom(f, x = w / 2, y = h / 2) {
    if (view === 'seat') { goal.fov = clamp(goal.fov * f, 26, 78); tween = null; return wake(); }
    if (view === 'stand') { if (f > 1 || !selectable()) return; const i = hit(x, y); return goSector(i >= 0 && seats[i].st === stand ? seats[i].s : clamp(Math.round((x / w - .5) * plan(stand).sectors + (plan(stand).sectors + 1) / 2), 1, plan(stand).sectors)); }
    if (tween) { Object.assign(rig, goal); tween = null; } if (goal.d * f > pose.sector().d * 1.3) return goStand(); goal.d = Math.max(goal.d * f, 3.2); wake();
  }
  const pt = new Map(); let moved = 0, pinch = 0, queued = null, wheelAt = 0, hold = 0;
  canvas.addEventListener('pointerdown', e => { if (!booking) return; pt.set(e.pointerId, [e.clientX, e.clientY]); canvas.setPointerCapture(e.pointerId); if (pt.size === 1) moved = 0; pinch = 0; });
  canvas.addEventListener('pointermove', e => {
    if (!booking) return; const p = pt.get(e.pointerId); if (!p) { if (e.pointerType === 'mouse') queued = [e.clientX, e.clientY]; return; }
    const dx = e.clientX - p[0], dy = e.clientY - p[1]; pt.set(e.pointerId, [e.clientX, e.clientY]); moved += Math.abs(dx) + Math.abs(dy);
    if (pt.size === 2) { const [a, b] = [...pt.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); moved = 99; if (!pinch) pinch = d; else if (view !== 'stand') { zoom(pinch / d); pinch = d; } else if (d / pinch > 1.18) { zoom(.8, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2); pt.clear(); } return; }
    if (moved < 6) return; canvas.classList.add('drag'); setHover(-1); tween = null;
    if (view === 'stand') { const b = pose.stand(); goal.yaw = clamp(goal.yaw - dx * .003, near(b.yaw, goal.yaw) - .7, near(b.yaw, goal.yaw) + .7); goal.pitch = clamp(goal.pitch + dy * .003, .1, .9); }
    else if (view === 'seat') { const k = goal.fov / h * Math.PI / 180, b = near(seats[picked].ry + Math.PI, goal.yaw); goal.yaw = clamp(goal.yaw + dx * k, b - 1.8, b + 1.8); goal.pitch = clamp(goal.pitch - dy * k, -.45, .75); }
    else {
      const P = plan(stand), k = 2 * goal.d * T / h, half = P.sectors * P.width / 2, a = pose.sector();
      cur.u = clamp((tween || cur.s !== sector || cur.st !== stand ? sectorU(stand, sector) : cur.u) - dx * k, -half, half); if (cur.s !== sector || cur.st !== stand) cur.r = picked >= 0 ? seats[picked].r : (P.rows + 1) / 2; cur.r = clamp(cur.r + dy * k / .85, 1, P.rows);
      const s = clamp(Math.floor((cur.u + half) / P.width) + 1, 1, P.sectors); if (s !== sector) { sector = s; stadium.detail(stand, s); say($('#sec'), `${STANDS[stand].name} ${s}`); } cur.s = s; cur.st = stand;
      const q = at(stand, cur.u, rowO(stand, cur.r), rowY(stand, cur.r)); goal.x = q.x; goal.y = q.y + .4; goal.z = q.z; goal.yaw = near(q.ry, goal.yaw);
    }
    wake();
  });
  const cur = { u: 0, r: 8, s: 0, st: '' };
  const up = e => { if (!pt.delete(e.pointerId)) return; canvas.classList.remove('drag'); if (e.type !== 'pointerup' || moved >= 6 || pt.size) return; const i = hit(e.clientX, e.clientY); if (i < 0) return; if (view === 'stand') { stand = seats[i].st; chips(); goSector(seats[i].s); } else if (view === 'sector') { cur.st = ''; pick(i); } };
  canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up); canvas.addEventListener('pointerleave', () => { queued = null; if (booking) setHover(-1); });
  addEventListener('wheel', e => {
    if (!booking || $('dialog[open]')) return; e.preventDefault(); const now = performance.now(), quiet = now - wheelAt > 450; wheelAt = now; if (tween || now < hold) return;
    const f = Math.exp(clamp(e.deltaY, -120, 120) * .0016), v = view; if (v === 'stand' && (!quiet || Math.abs(e.deltaY) < 3)) return; zoom(f, e.clientX, e.clientY); if (v !== view) hold = now + 900;
  }, { passive: false });
  addEventListener('keydown', e => {
    if (!booking || $('dialog[open]') || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key === 'Escape') { if (view === 'seat') unlook(); else if (picked >= 0) { unpick(); fly(pose.sector(), 700); } else if (view === 'sector') goStand(); else exit(); return; }
    if (e.target !== canvas && e.target !== document.body) return; const d = { ArrowLeft: [0, -1], ArrowRight: [0, 1], ArrowUp: [1, 0], ArrowDown: [-1, 0] }[e.key];
    if (e.key === 'Enter') { e.preventDefault(); if (view === 'stand') goSector(Math.ceil(plan(stand).sectors / 2)); else confirm(); return; }
    if (!d) return; e.preventDefault(); if (view === 'seat') { goal.yaw -= d[1] * .15; goal.pitch = clamp(goal.pitch - d[0] * .08, -.45, .75); return wake(); } if (!selectable()) return;
    const P = plan(stand); let { s, r, c } = picked >= 0 ? seats[picked] : { s: sector, r: Math.ceil(P.rows / 2), c: P.cols / 2 };
    for (let n = 0; n < 200; n++) { r += d[0]; c += d[1]; if (c > P.cols) { c = 1; s++; } if (c < 1) { c = P.cols; s--; } if (r < 1 || r > P.rows || s < 1 || s > P.sectors) return; const i = index.get(`${letter[stand]}${s}-${r}-${c}`); if (i !== undefined && !taken(seats[i])) return pick(i); }
  });
  const acts = { book: b => enter('W', b), explore: () => scrollTo({ top: innerHeight * 1.32, behavior: calm ? 'instant' : 'smooth' }), tickets: () => tickets.open(), exit, stand: () => goStand(), look, unlook, confirm };
  document.addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; if (b.dataset.act) acts[b.dataset.act]?.(b); else if (b.dataset.stand) goStand(b.dataset.stand); else if (b.classList.contains('chip')) goSector(+b.dataset.s); else ({ mode: () => setMode(mode === 'dusk' ? 'day' : 'dusk'), prev: () => goSector(sector - 1), next: () => goSector(sector + 1), in: () => zoom(.72), out: () => view === 'stand' ? exit() : zoom(1.38), clear: () => { unpick(); fly(pose.sector(), 700); } })[b.id]?.(); });
  $('#match').onchange = e => { match = e.target.value; if (picked >= 0 && taken(seats[picked])) { unpick(); toast('To sedište je zauzeto za ovu utakmicu.'); } paintAll(); chips(); bar(); };

  /* ---- scroll and loop ---- */
  const stage = $('.stage'), chapters = $$('.act').map(el => [el, +el.dataset.from, +el.dataset.to]);
  function onScroll() {
    $('.top').classList.toggle('solid', scrollY > stage.offsetHeight - h - 10); onscreen = booking || scrollY < stage.offsetHeight; if (booking) return;
    const p = clamp(scrollY / (stage.offsetHeight - h), 0, 1); if (p !== prog) { prog = p; Object.assign(goal, storyPose(p)); chapters.forEach(([el, a, b]) => el.classList.toggle('on', p >= a && p <= b)); wake(); }
  }
  function resize() {
    w = $('#view').clientWidth; h = $('#view').clientHeight; renderer.setPixelRatio(Math.min(devicePixelRatio, lite ? 1 : lowPower ? 1.5 : 2)); renderer.setSize(w, h, false); camera.aspect = w / h; shots = story();
    if (!booking) { prog = -1; onScroll(); jump(storyPose(prog)); } else if (view === 'stand') jump(pose.stand()); else if (view === 'sector') jump(picked >= 0 ? pose.close(seats[picked]) : pose.sector()); wake();
  }
  let last = performance.now();
  function frame(now) {
    requestAnimationFrame(frame); const dt = Math.min((now - last) / 1000, .1); last = now;
    if (queued && !tween) { const [x, y] = queued; queued = null; if (view === 'sector') setHover(hit(x, y), x, y); else if (view === 'stand') canvas.classList.toggle('hit', hit(x, y) >= 0); }
    if (!dirty || !onscreen) return; dirty = false;
    if (tween) { const t = clamp((now - tween.t0) / tween.ms, 0, 1), k = t < .5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2; for (const n in rig) rig[n] = n === 'd' ? Math.exp(lerp(Math.log(tween.from.d), Math.log(tween.to.d), k)) : lerp(tween.from[n], tween.to[n], k); if (t < 1) dirty = true; else tween = null; }
    else { const k = calm ? 1 : 1 - Math.exp(-dt * (booking ? 13 : 8)); for (const n in rig) { const g = goal[n] - rig[n]; if (Math.abs(g) > 1e-4) { rig[n] += g * k; dirty = true; } else rig[n] = goal[n]; } }
    const c = Math.cos(rig.pitch), dir = v3.set(Math.sin(rig.yaw) * c, Math.sin(rig.pitch), Math.cos(rig.yaw) * c);
    camera.position.set(rig.x, rig.y, rig.z).addScaledVector(dir, rig.d); camera.lookAt(camera.position.x - dir.x, camera.position.y - dir.y, camera.position.z - dir.z);
    camera.fov = rig.fov; camera.near = clamp(rig.d * .12, .15, 20); camera.setViewOffset(w, h, -rig.sx * w, -rig.sy * h, w, h); camera.updateMatrixWorld();
    if (!booking) { const n = rig.d < 45; if (n !== nearStory) { nearStory = n; stadium.detail(n ? 'W' : null, 5); } }
    if (view === 'stand') $$('.chip').forEach((el, i) => { const p = at(stand, sectorU(stand, i + 1), 52.8, .9); v3.set(p.x, p.y, p.z).project(camera); el.style.transform = `translate(${((v3.x + 1) / 2 * w).toFixed(1)}px,${((1 - v3.y) / 2 * h).toFixed(1)}px)`; });
    renderer.render(scene, camera);
  }
  let nearStory = false;
  addEventListener('resize', resize); addEventListener('scroll', onScroll, { passive: true }); canvas.addEventListener('webglcontextrestored', () => { renderer.shadowMap.needsUpdate = true; wake(); });
  resize(); setMode('dusk'); setView('site'); paintAll();
  if (location.hash && $(location.hash)) $(location.hash).scrollIntoView();
  await Promise.race([wait(12000), renderer.compileAsync(scene, camera)]).catch(() => {}); // shaders without freezing the page
  last = performance.now(); frame(last); tries.n = 0; root.classList.add('ready'); api = ready;
  if (canvas.getContext && renderer.getContext().isContextLost()) throw new Error('WebGL context lost');
  window.__k3d = { get state() { return { view, stand, sector, match, picked: picked >= 0 ? seats[picked].id : null, moving: !!tween || (dirty && onscreen), prog: +prog.toFixed(2), calls: renderer.info.render.calls, tris: renderer.info.render.triangles }; } };
  early?.();
}
