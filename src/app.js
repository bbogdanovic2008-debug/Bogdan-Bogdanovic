import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { createStadium } from './stadium.js';
import { createSurroundings } from './surroundings.js';
import { createTickets } from './tickets.js';
import { seats, seatIndex, seatId, sectorX, rowY, rowZ, price, label, SECTORS, ROWS, COLS } from './seats.js';
import './app.css';
import './tickets.css';

const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
const { clamp, lerp } = THREE.MathUtils;
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const lowPower = matchMedia('(pointer: coarse)').matches && Math.min(screen.width, screen.height) < 900;
const canvas = $('#gl');

boot().catch(e => { console.error(e); $('#load span').textContent = 'Ovaj pregledač ne može da prikaže 3D. Uključi hardversko ubrzanje (WebGL 2) ili probaj drugi pregledač.'; });

async function boot() {
  await Promise.all(['900 italic 40px "Sofia Sans Extra Condensed"', '700 40px "Inter Variable"'].map(f => document.fonts.load(f, 'ФК ВОЈВОДИНА Karađorđe 0123'))).catch(() => {});
  await new Promise(r => setTimeout(r, 30));

  const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'high-performance' });
  renderer.toneMapping = THREE.NeutralToneMapping; renderer.toneMappingExposure = .95;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; renderer.shadowMap.autoUpdate = false;
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(30, 1, 1, 3000);
  const pm = new THREE.PMREMGenerator(renderer); scene.environment = pm.fromScene(new RoomEnvironment(), .04).texture; scene.environmentIntensity = .38;
  scene.add(new THREE.HemisphereLight(0xeaf3ff, 0x8d7f70, 1.0));
  const sun = new THREE.DirectionalLight(0xfff4e2, 2.3); sun.position.set(-75, 120, 95); sun.castShadow = true;
  sun.shadow.mapSize.setScalar(lowPower ? 2048 : 4096); sun.shadow.bias = -.0004; sun.shadow.normalBias = .05; sun.shadow.radius = 2;
  Object.assign(sun.shadow.camera, { left: -118, right: 118, top: 92, bottom: -92, near: 20, far: 320 }); scene.add(sun);

  const stadium = createStadium({ lowPower }), around = createSurroundings();
  around.seatOnly.visible = false; scene.add(stadium.root, around.always, around.seatOnly);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(700, 700).rotateX(-Math.PI / 2).translate(0, -.12, 0), new THREE.ShadowMaterial({ opacity: .2 })); floor.receiveShadow = true; scene.add(floor);

  /* ---- state ---- */
  let view = 'stadium', sector = 5, picked = -1, hover = -1, dirty = true, W = 1, H = 1, tween = null, owned = new Set();
  const rig = { x: 0, y: 0, z: 0, d: 400, yaw: -.3, pitch: .5, fov: 30, sx: 0, sy: 0 }, goal = { ...rig };
  const wake = () => { dirty = true; };

  const paint = i => {
    const q = seats[i], up = view === 'sector' || view === 'seat';
    stadium.setSeatColor(i, owned.has(q.id) || i === picked ? 0xf0a80c : i === hover ? 0xf06a1c : up && q.taken ? 0x43464c : q.white ? 0xdcdcda : 0xc40d22);
  };
  const paintAll = () => { seats.forEach((_, i) => paint(i)); wake(); };

  /* ---- camera poses: target, distance and angles ---- */
  const aspect = () => W / H, tan15 = Math.tan(Math.PI / 12), narrow = () => W <= 820;
  const pose = {
    stadium: () => narrow()
      ? { x: 0, y: 2, z: 0, d: 108 / (.94 * tan15 * aspect()), yaw: -.3, pitch: .55, fov: 30, sx: 0, sy: .27 }
      : { x: 0, y: 2, z: 0, d: Math.max(108 / (.56 * tan15 * aspect()), 330), yaw: -.3, pitch: .5, fov: 30, sx: .2, sy: .05 },
    west: () => narrow() ? { x: 0, y: 2, z: -32, d: 52 / (.96 * tan15 * aspect()), yaw: 0, pitch: .62, fov: 30, sx: 0, sy: .02 } : ({ x: 0, y: 6, z: -58, d: Math.max(51 / (.9 * tan15 * aspect()), 105), yaw: 0, pitch: .17, fov: 30, sx: 0, sy: .03 }),
    sector: () => ({ x: sectorX(sector), y: 5.4, z: -60, d: clamp(9 / (tan15 * aspect()), 19, 40), yaw: 0, pitch: .43, fov: 30, sx: 0, sy: 0 }),
    close: q => ({ x: q.x, y: q.y + .5, z: q.z, d: clamp(1.9 / (tan15 * aspect()), 4.6, 8), yaw: 0, pitch: .42, fov: 30, sx: 0, sy: narrow() ? -.06 : -.02 }),
    seat: q => ({ x: q.x, y: q.y + 1.22, z: q.z + .12, d: .01, yaw: Math.PI, pitch: .07, fov: narrow() ? 72 : 58, sx: 0, sy: 0 }),
  };
  const jump = p => { Object.assign(rig, p); Object.assign(goal, p); tween = null; wake(); };
  function fly(p, ms = 1500) {
    p = { ...p }; p.yaw = rig.yaw + Math.atan2(Math.sin(p.yaw - rig.yaw), Math.cos(p.yaw - rig.yaw));
    Object.assign(goal, p);
    if (calm) return jump(p);
    tween = { from: { ...rig }, to: p, t0: performance.now(), ms }; wake();
  }

  /* ---- views ---- */
  const setView = v => {
    const wasUp = view === 'sector' || view === 'seat'; view = v; document.body.dataset.view = v; hover = -1; $('#tip').hidden = true;
    const tab = v === 'stadium' ? 'stadium' : 'west';
    $$('nav [data-go]').forEach(b => b.dataset.go === tab ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current'));
    around.seatOnly.visible = v === 'seat'; around.always.visible = true; floor.visible = v !== 'seat';
    if (wasUp !== (v === 'sector' || v === 'seat')) paintAll();
    $('#sec').textContent = 'Z' + sector; bar(); wake();
  };
  const go = {
    stadium() { picked = -1; setView('stadium'); paintAll(); fly(pose.stadium(), 1700); },
    west() { picked = -1; setView('west'); paintAll(); fly(pose.west(), 1500); },
    about() { $('#about').showModal(); },
    sector(s) { sector = clamp(s, 1, SECTORS); if (picked >= 0 && seats[picked].s !== sector) unpick(); setView('sector'); fly(pose.sector(), 1100); },
  };
  const through = f => { if (calm) return f(); $('#fade').classList.add('on'); setTimeout(() => { f(); setTimeout(() => $('#fade').classList.remove('on'), 90); }, 270); };
  const openSeat = () => through(() => { setView('seat'); $('#seatName').textContent = label(seats[picked]); jump(pose.seat(seats[picked])); });
  const closeSeat = () => through(() => { setView('sector'); jump(pose.close(seats[picked])); });

  function pick(i, move = true) {
    const q = seats[i];
    if (q.taken && !owned.has(q.id)) return toast('To sedište je zauzeto.');
    const old = picked; picked = i; hover = -1; if (old >= 0) paint(old); paint(i);
    if (sector !== q.s || view !== 'sector') { sector = q.s; setView('sector'); }
    $('#tip').hidden = $('#toast').hidden = true; bar(); if (move) fly(pose.close(q), 900); wake();
  }
  function unpick() { const o = picked; picked = -1; if (o >= 0) paint(o); bar(); wake(); }
  function bar() {
    const on = picked >= 0 && view === 'sector'; $('#pick').hidden = !on; $('#legend').hidden = on;
    if (picked < 0) return;
    const q = seats[picked], mine = owned.has(q.id);
    $('#pickName').textContent = label(q); $('#pickPrice').textContent = mine ? 'Već u tvojim kartama' : `Primer cene: ${price(q.s)} RSD`;
    $$('[data-confirm]').forEach(b => { b.lastChild.textContent = mine ? 'Moje karte' : 'Potvrdi izbor'; });
  }
  let toastT; function toast(m) { const t = $('#toast'); t.textContent = m; t.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => { t.hidden = true; }, 3200); }

  /* ---- tickets ---- */
  const tickets = createTickets({
    onChange(list) { owned = new Set(list.map(t => t.id)); $('#count').textContent = list.length; $('#count').hidden = !list.length; paintAll(); bar(); },
    onLocate(t) { const i = seatIndex.get(t.id); if (i !== undefined) pick(i); },
  });
  function confirm() {
    if (picked < 0) return; const q = seats[picked];
    if (!owned.has(q.id) && !tickets.add({ id: q.id, sector: 'Z' + q.s, row: q.r, seat: q.c, price: price(q.s) })) return toast('Možeš izabrati najviše 8 karata odjednom.');
    if (view === 'seat') { setView('sector'); jump(pose.close(q)); }
    tickets.open();
  }

  /* ---- labels ---- */
  $('#chips').innerHTML = Array.from({ length: SECTORS }, (_, i) => `<button class="chip" data-s="${i + 1}" aria-label="Sektor Z${i + 1}, primer cene ${price(i + 1)} RSD">Z${i + 1}<small>${price(i + 1)}</small></button>`).join('');
  const chips = $$('.chip'), v3 = new THREE.Vector3();
  const pin = (el, x, y, z) => { v3.set(x, y, z).project(camera); el.style.transform = `translate(${((v3.x + 1) / 2 * W).toFixed(1)}px,${((1 - v3.y) / 2 * H).toFixed(1)}px)`; };

  /* ---- input ---- */
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
  const hit = (x, y) => { ndc.set(x / W * 2 - 1, 1 - y / H * 2); ray.setFromCamera(ndc, camera); return ray.intersectObject(stadium.proxy)[0]?.instanceId ?? -1; };
  const setHover = (i, x, y) => {
    if (i !== hover) { const o = hover; hover = i; if (o >= 0) paint(o); if (i >= 0 && !(seats[i].taken && !owned.has(seats[i].id))) paint(i); wake(); }
    const t = $('#tip'); t.hidden = i < 0 || i === picked; canvas.classList.toggle('hit', i >= 0);
    if (i >= 0) { const q = seats[i]; t.textContent = label(q) + (owned.has(q.id) ? ' · tvoje' : q.taken ? ' · zauzeto' : ''); t.style.transform = `translate(${clamp(x, 110, W - 110)}px,${y}px)`; }
  };
  function zoom(f, x = W / 2, y = H / 2) {
    if (view === 'seat') { goal.fov = clamp(goal.fov * f, 28, 75); tween = null; return wake(); }
    if (view === 'stadium') return f < 1 ? go.west() : undefined;
    if (view === 'west') { if (f > 1) return go.stadium(); const i = hit(x, y); return go.sector(i >= 0 ? seats[i].s : clamp(Math.round((x / W - .5) * 8 + 4.5), 1, 8)); }
    const far = pose.sector().d * 1.25;
    if (tween) { Object.assign(rig, goal); tween = null; }
    if (goal.d * f > far) return go.west();
    goal.d = Math.max(goal.d * f, 3.2); wake();
  }
  const ptr = new Map(); let moved = 0, pinch = 0;
  canvas.addEventListener('pointerdown', e => { ptr.set(e.pointerId, [e.clientX, e.clientY]); canvas.setPointerCapture(e.pointerId); if (ptr.size === 1) moved = 0; pinch = 0; });
  canvas.addEventListener('pointermove', e => {
    const p = ptr.get(e.pointerId);
    if (!p) { if (e.pointerType === 'mouse') queued = [e.clientX, e.clientY]; return; }
    const dx = e.clientX - p[0], dy = e.clientY - p[1]; ptr.set(e.pointerId, [e.clientX, e.clientY]); moved += Math.abs(dx) + Math.abs(dy);
    if (ptr.size === 2) {
      const [a, b] = [...ptr.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); moved = 99;
      if (!pinch) pinch = d; else if (view === 'sector' || view === 'seat') { zoom(pinch / d); pinch = d; } else if (Math.abs(d / pinch - 1) > .18) { zoom(pinch / d, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2); ptr.clear(); }
      return;
    }
    if (moved < 6) return;
    canvas.classList.add('drag'); setHover(-1);
    if (view === 'west') return;
    tween = null;
    if (view === 'stadium') { goal.yaw -= dx * .005; goal.pitch = clamp(goal.pitch + dy * .004, .16, 1.35); }
    else if (view === 'seat') { const k = goal.fov / H * Math.PI / 180; goal.yaw = clamp(goal.yaw + dx * k, Math.PI - 1.75, Math.PI + 1.75); goal.pitch = clamp(goal.pitch - dy * k, -.45, .75); }
    else {
      const k = 2 * goal.d * tan15 / H; goal.x = clamp(goal.x - dx * k, sectorX(1) - 5, sectorX(SECTORS) + 5);
      const row = clamp((goal.y - .4 - rowY(1)) / (rowY(ROWS) - rowY(1)) + dy * k / 13, 0, 1); goal.y = lerp(rowY(1), rowY(ROWS), row) + .4; goal.z = lerp(rowZ(1), rowZ(ROWS), row);
      const s = clamp(Math.round(goal.x / 12.2 + 4.5), 1, SECTORS); if (s !== sector) { sector = s; $('#sec').textContent = 'Z' + s; }
    }
    wake();
  });
  const up = e => {
    if (!ptr.delete(e.pointerId)) return; canvas.classList.remove('drag');
    if (e.type === 'pointerup' && moved < 6 && ptr.size === 0) { const i = hit(e.clientX, e.clientY); if (view === 'west' && i >= 0) go.sector(seats[i].s); else if (view === 'sector' && i >= 0) pick(i); else if (view === 'stadium' && i >= 0) go.west(); }
  };
  canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up); canvas.addEventListener('pointerleave', () => { queued = null; setHover(-1); });
  let queued = null, wheelAt = 0;
  addEventListener('wheel', e => {
    if ($('dialog[open]')) return;
    e.preventDefault(); const f = Math.exp(clamp(e.deltaY, -120, 120) * .0016), now = performance.now(), quiet = now - wheelAt > 450;
    if (view === 'sector' || view === 'seat') { if (tween || now < hold) return; wheelAt = now; const v = view; zoom(f, e.clientX, e.clientY); if (v !== view) hold = now + 900; }
    else { wheelAt = now; if (!tween && quiet && now > hold && Math.abs(e.deltaY) > 3) { hold = now + 900; zoom(f, e.clientX, e.clientY); } }
  }, { passive: false });
  let hold = 0;
  addEventListener('keydown', e => {
    if ($('dialog[open]') || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key === 'Escape') { if (view === 'seat') closeSeat(); else if (picked >= 0) { unpick(); fly(pose.sector(), 700); } else if (view === 'sector') go.west(); else if (view === 'west') go.stadium(); return; }
    const d = { ArrowLeft: [0, -1], ArrowRight: [0, 1], ArrowUp: [1, 0], ArrowDown: [-1, 0] }[e.key];
    if (e.target !== canvas && e.target !== document.body) return;
    if (d) {
      e.preventDefault();
      if (view === 'seat') { goal.yaw = clamp(goal.yaw - d[1] * .15, Math.PI - 1.75, Math.PI + 1.75); goal.pitch = clamp(goal.pitch - d[0] * .08, -.45, .75); return wake(); }
      if (view === 'stadium') { goal.yaw += d[1] * .15; tween = null; return wake(); }
      let { s, r, c } = picked >= 0 ? seats[picked] : { s: sector, r: 8, c: 10 };
      for (let n = 0; n < 200; n++) {                 // skip sold seats and the exits
        r += d[0]; c += d[1]; if (c > COLS) { c = 1; s++; } if (c < 1) { c = COLS; s--; }
        if (r < 1 || r > ROWS || s < 1 || s > SECTORS) return;
        const i = seatIndex.get(seatId(s, r, c)); if (i !== undefined && (!seats[i].taken || owned.has(seats[i].id))) return pick(i);
      }
    }
    if (e.key === 'Enter') { e.preventDefault(); if (view === 'stadium') go.west(); else if (view === 'west') go.sector(5); else confirm(); }
  });
  document.addEventListener('click', e => {
    const b = e.target.closest('button,a'); if (!b) { if (e.target.id === 'about') e.target.close(); return; }
    if (b.dataset.go) go[b.dataset.go](); else if (b.dataset.s) go.sector(+b.dataset.s); else if ('confirm' in b.dataset) confirm();
    else ({ home: () => { e.preventDefault(); go.stadium(); }, cart: () => tickets.open(), prev: () => go.sector(sector - 1), next: () => go.sector(sector + 1), in: () => zoom(.72), out: () => zoom(1.38), clear: () => { unpick(); fly(pose.sector(), 700); }, look: openSeat, closeSeat, aboutX: () => $('#about').close() })[b.id]?.();
  });

  /* ---- loop: draws only when something changed ---- */
  function resize() {
    W = innerWidth; H = innerHeight; renderer.setPixelRatio(Math.min(devicePixelRatio, lowPower ? 1.75 : 2)); renderer.setSize(W, H, false); camera.aspect = W / H;
    if (view === 'stadium' || view === 'west') { const p = pose[view](); if (view === 'stadium') { p.yaw = goal.yaw; p.pitch = goal.pitch; } jump(p); } else if (view === 'sector') jump(picked >= 0 ? pose.close(seats[picked]) : pose.sector()); else goal.fov = pose.seat(seats[picked]).fov;
    wake();
  }
  let last = performance.now();
  function frame(now) {
    requestAnimationFrame(frame);
    const dt = Math.min((now - last) / 1000, .1); last = now;
    if (queued && !tween) { const [x, y] = queued; queued = null; if (view === 'sector') setHover(hit(x, y), x, y); else if (view !== 'seat') canvas.classList.toggle('hit', hit(x, y) >= 0); }
    if (!dirty) return;
    dirty = false;
    if (tween) {
      const t = clamp((now - tween.t0) / tween.ms, 0, 1), k = t < .5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2;
      for (const n in rig) rig[n] = n === 'd' ? Math.exp(lerp(Math.log(tween.from.d), Math.log(tween.to.d), k)) : lerp(tween.from[n], tween.to[n], k);
      if (t < 1) dirty = true; else tween = null;
    } else {
      const k = calm ? 1 : 1 - Math.exp(-dt * 13);
      for (const n in rig) { const g = goal[n] - rig[n]; if (Math.abs(g) > 1e-4) { rig[n] += g * k; dirty = true; } else rig[n] = goal[n]; }
    }
    const c = Math.cos(rig.pitch), dir = v3.set(Math.sin(rig.yaw) * c, Math.sin(rig.pitch), Math.cos(rig.yaw) * c);
    camera.position.set(rig.x, rig.y, rig.z).addScaledVector(dir, rig.d);
    camera.lookAt(camera.position.x - dir.x, camera.position.y - dir.y, camera.position.z - dir.z);
    camera.fov = rig.fov; camera.near = clamp(rig.d * .25, .12, 60); camera.setViewOffset(W, H, -rig.sx * W, -rig.sy * H, W, H); camera.updateMatrixWorld();
    if (view === 'stadium') pin($('#westTag'), 0, 14.5, -62);
    if (view === 'west') chips.forEach((el, i) => pin(el, sectorX(i + 1), .9, -52.6));
    renderer.render(scene, camera);
  }
  addEventListener('resize', resize);
  canvas.addEventListener('webglcontextrestored', () => { renderer.shadowMap.needsUpdate = true; wake(); });
  resize(); jump(pose.stadium()); setView('stadium'); paintAll(); renderer.shadowMap.needsUpdate = true;
  requestAnimationFrame(t => { last = t; frame(t); $('#load').classList.add('done'); });
  window.__k3d = { get state() { return { view, sector, picked: picked >= 0 ? seats[picked].id : null, moving: !!tween || dirty, ...renderer.info.render }; } };
}
