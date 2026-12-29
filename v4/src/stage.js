// The stage: today's stadium from the air on one 2D canvas, and the view from the pitch.
import { STANDS, isTaken } from './stands.js';
import { buildPano, drawPano } from './pano.js';
const $ = s => document.querySelector(s), W = 1280, H = 720, clamp = (v, a, b) => Math.min(Math.max(v, a), Math.max(a, b)), HEAD = 76;
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

export function createStage({ onSector, onSeat, seatState }) {
  const arrowEl = document.querySelector('#tl'), $turn = () => arrowEl?.offsetParent ? arrowEl.offsetTop + arrowEl.offsetHeight / 2 : 0;
  const view = $('#view'), cv = $('#air'), g = cv.getContext('2d'), chips = [...document.querySelectorAll('.spot')];
  let odd = false, slack = 0, mode = 'air', w = 1, h = 1, dpr = 1, zone = [0, 1], scene = {}, drift = !calm, visible = true, dirty = true, last = performance.now(), clock = 0, hover = null;
  const cam = { x: 640, y: 360, z: 1 }, goal = { ...cam }, eye = { yaw: -24, pitch: 9, fov: 60 }, look = { ...eye };

  /* ---------- pictures: a small one is inside the page, the sharp ones follow ---------- */
  const pics = {}, get = (k, src) => { if (pics[k]) return pics[k]; const i = new Image(); pics[k] = i; i.decoding = 'async'; i.onload = () => { i.ok = true; dirty = true; }; i.onerror = () => { delete pics[k]; }; i.src = src; return i; };
  const small = getComputedStyle(cv).backgroundImage.slice(5, -2); get('s', small); get('m', 'img/air.webp');

  /* ---------- camera ---------- */
  const top = () => scene.booking ? 0 : mode === 'air' && w < h ? HEAD - 14 : 0;
  /** Width of the photo: all of it, or what the side panel leaves in landscape phones. */
  const wide = () => w - (scene.booking ? scene.side || 0 : 0);
  const floor = () => Math.max(wide() / W, (zone[1] - zone[0]) / H);
  const mid = () => (zone[0] + zone[1]) / 2;
  function hold(c) { c.z = clamp(c.z, floor(), 26); const a = wide() / 2 / c.z, b = (zone[1] - zone[0]) / 2 / c.z; c.x = clamp(c.x, a, W - a); c.y = clamp(c.y, b, H - b); if (a * 2 >= W) c.x = W / 2; if (b * 2 >= H) c.y = H / 2; }
  function rest(now) {
    zone = scene.booking ? [0, h - scene.panel] : w < h ? [top(), top() + h * .56] : [0, h];
    if (scene.booking) {
      const s = STANDS[scene.stand], q = s.sectors[scene.sector - 1], pts = q ? q.outline : null;
      const [x0, y0, x1, y1] = pts ? [Math.min(...pts.map(p => p[0])), Math.min(...pts.map(p => p[1])), Math.max(...pts.map(p => p[0])), Math.max(...pts.map(p => p[1]))] : s.box;
      const bar = 74, room = zone[1] - bar, z = Math.min(wide() * .9 / (x1 - x0), room * (q ? .84 : .74) / (y1 - y0));
      goal.z = Math.max(z, floor()); goal.x = (x0 + x1) / 2; goal.y = (y0 + y1) / 2 - bar / 2 / goal.z;
      if (q && scene.seat) { // come closer to the chosen seat, so its neighbours can be told apart
        const [r, c] = scene.seat, p = q.at((c - .5) / s.cols, (r - .5) / s.rows), t = q.at((c + .5) / s.cols, (r - .5) / s.rows), e = q.at((c - .5) / s.cols, (r + .5) / s.rows), unit = Math.min(Math.hypot(t[0] - p[0], t[1] - p[1]), Math.hypot(e[0] - p[0], e[1] - p[1]));
        goal.z = clamp(Math.max(19 / unit, cam.z), goal.z, 26); goal.x = p[0]; goal.y = p[1] - bar / 2 / goal.z;
      }
    } else if (w < h) { goal.z = floor(); goal.x = 560; goal.y = 360; }
    else { goal.z = floor() * 1.1; goal.x = 640; goal.y = Math.min(720, 150 + (h / 2 - HEAD) / goal.z); }
    hold(goal); if (now || calm) Object.assign(cam, goal); dirty = true;
  }
  const to = p => [(p[0] - cam.x) * cam.z + wide() / 2, (p[1] - cam.y) * cam.z + mid()], from = (x, y) => [(x - wide() / 2) / cam.z + cam.x, (y - mid()) / cam.z + cam.y];

  /* ---------- drawing ---------- */
  const COLOR = { free: ['#e0162d', '#a50d20'], x: ['#4b4346', '#342d30'], on: ['#ffffff', '#d9cfd0'], hot: ['#ff6a78', '#d4142a'] };
  /** Every seat of the open sector, drawn sharp at any zoom, on its real place in the photo. */
  function seats() {
    const s = STANDS[scene.stand], q = s.sectors[scene.sector - 1], R = s.rows, C = s.cols;
    const quad = (u0, u1, v0, v1) => { g.beginPath(); g.moveTo(...to(q.at(u0, v0))); g.lineTo(...to(q.at(u1, v0))); g.lineTo(...to(q.at(u1, v1))); g.lineTo(...to(q.at(u0, v1))); g.closePath(); };
    const o = q.outline.map(to); g.beginPath(); o.forEach((p, i) => g[i ? 'lineTo' : 'moveTo'](p[0], p[1])); g.closePath(); g.fillStyle = '#4a1218'; g.fill();
    const a = to(q.at(.5, .5)), b = to(q.at(.5 + 1 / C, .5)), c1 = to(q.at(.5, .5 + 1 / R)), size = Math.min(Math.hypot(a[0] - b[0], a[1] - b[1]), Math.hypot(a[0] - c1[0], a[1] - c1[1])), near = clamp((size - 7) / 8, 0, 1);
    const gu = .05 + .05 * near, gv = .07 + .1 * near;
    if (near) { g.globalAlpha = near; g.fillStyle = '#8d8179'; for (let r = 1; r <= R; r++) for (let n = 0; n < 6; n++) { quad(n / 6, (n + 1) / 6, (r - 1) / R, (r - .8) / R); g.fill(); } g.globalAlpha = 1; }
    for (let r = R; r > 0; r--) for (let c = 1; c <= C; c++) {
      const st = seatState(r, c), hot = st !== 'x' && st !== 'on' && hover && hover[0] === r && hover[1] === c, [face, back] = COLOR[hot ? 'hot' : st || 'free'], k = st === 'on' ? gu : 0;
      const u0 = (c - 1 + gu - k) / C, u1 = (c - gu + k) / C, v0 = (r - 1 + gv - k) / R, v1 = (r - gv * .4 + k) / R;
      quad(u0, u1, v0, v1); g.fillStyle = face; g.fill();
      if (size > 5 || st === 'on') { const vm = v0 + (v1 - v0) * .55, d = (u1 - u0) * .06; quad(u0 + d, u1 - d, vm, v1); g.fillStyle = back; g.fill(); }
      if (size > 15 && st !== 'x') { const p = to(q.at((c - .5) / C, v0 + (v1 - v0) * .27)); g.font = `600 ${(size * .42).toFixed(1)}px Onest,sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = st === 'on' ? '#a90f22' : '#fff'; g.fillText(c, p[0], p[1]); }
    }
  }
  function drawAir() {
    const x = wide() / 2 - cam.x * cam.z, y = mid() - cam.y * cam.z, z = cam.z; g.setTransform(dpr, 0, 0, dpr, 0, 0); g.fillStyle = '#16060a'; g.fillRect(0, 0, w, h); g.imageSmoothingQuality = 'high';
    // sharp tiles only where they are seen; the whole photo underneath only while some are missing
    const parts = []; if (z * dpr > 2.3) for (let j = 0; j < 2; j++) for (let i = 0; i < 4; i++) { const X = x + i * 320 * z, Y = y + j * 360 * z; if (X < wide() && Y < zone[1] && X + 320 * z > 0 && Y + 360 * z > 0) parts.push([get('d' + i + j, `img/air-${i}${j}.webp`), X, Y]); }
    const m = pics.m?.ok ? pics.m : pics.s?.ok ? pics.s : null; if (m && !(parts.length && parts.every(p => p[0].ok))) g.drawImage(m, x, y, W * z, H * z);
    for (const [d, X, Y] of parts) if (d.ok) g.drawImage(d, X, Y, 320 * z + .5, 360 * z + .5);
    if (scene.booking && scene.sector) seats();
    const kids = $('#map').children; for (let i = 0; i < kids.length; i++) { const q = STANDS[scene.stand].sectors[i], m2 = to(q.mid); kids[i].children[0].setAttribute('points', q.outline.map(p => to(p).map(n => n.toFixed(1)).join()).join(' ')); kids[i].children[1].setAttribute('x', m2[0]); kids[i].children[1].setAttribute('y', m2[1]); }
  }
  function draw() {
    let put; if (mode === 'air') { drawAir(); put = s => to(s.chip); } else { const p = drawPano(eye, w, h); put = s => p(s.yaw, -3.4); }
    if (!scene.booking) {
      // keep the names on screen, off the two arrows and off each other
      const T = $turn(), done = T ? [[29 + 12, T, 62, 50], [w - 41, T, 62, 50]] : [];
      for (const b of chips) {
        const p = put(STANDS[b.dataset.stand]); b.hidden = !p || p[0] < -20 || p[0] > w + 20 || p[1] < 104 || p[1] > h - 130; if (b.hidden) continue;
        const bw = b.offsetWidth || 90, bh = b.offsetHeight || 44, X = clamp(p[0], bw / 2 + 12, w - bw / 2 - 12); let Y = p[1];
        for (let n = 0; n < 3; n++) for (const [ox, oy, ow, oh] of done) if (Math.abs(X - ox) < (bw + ow) / 2 + 4 && Math.abs(Y - oy) < (bh + oh) / 2 + 4) Y = oy + (bh + oh) / 2 + 5;
        done.push([X, Y, bw, bh]); b.style.transform = `translate(${X.toFixed(1)}px,${Y.toFixed(1)}px)`;
      }
    }
  }
  function frame(now) {
    requestAnimationFrame(frame); const dt = Math.min((now - last) / 1000, .1); last = now; slack += dt; if (!visible || document.hidden) return;
    if (drift && !scene.booking && !drag) { clock += dt; if (mode === 'pitch') look.yaw += dt * 2.2; else { goal.x = (w < h ? 590 : 640) + Math.sin(clock * .16) * (w < h ? 230 : 26); hold(goal); } dirty = true; }
    if (!dirty) return; if (drift && !drag && !scene.booking && (odd = !odd)) return; dirty = false; // slow drift needs 30 frames a second
    const k = calm ? 1 : 1 - Math.exp(-Math.min(slack, .1) * (drag ? 18 : 5)); slack = 0;
    for (const [c, q, e] of mode === 'air' ? [[cam, goal, .01]] : [[eye, look, .004]]) for (const n in c) { const d = q[n] - c[n]; if (Math.abs(d) > (n === 'z' ? .002 : e)) { c[n] += d * k; dirty = true; } else c[n] = q[n]; }
    draw();
  }
  function resize() {
    w = view.clientWidth; h = view.clientHeight; dpr = Math.min(devicePixelRatio || 1, 2); cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr);
    look.fov = clamp(2 * Math.atan(Math.tan(46 * Math.PI / 180) * h / w) * 180 / Math.PI, 42, 66); look.pitch = 1 + Math.atan(.16 * 2 * Math.tan(look.fov * Math.PI / 360)) * 180 / Math.PI; Object.assign(eye, { fov: look.fov, pitch: look.pitch }); rest(true);
  }

  /* ---------- hands ---------- */
  const touches = new Map(); let drag = null, moved = 0, pinch = null; const own = e => e.target.closest('button,a,select,label,.panel,.b-top');
  const seatAt = (x, y) => {
    if (!scene.sector) return null; const s = STANDS[scene.stand], q = s.sectors[scene.sector - 1], [px, py] = from(x, y); let best = null, bd = 1e9;
    for (let r = 1; r <= s.rows; r++) for (let c = 1; c <= s.cols; c++) { const p = q.at((c - .5) / s.cols, (r - .53) / s.rows), d = (p[0] - px) ** 2 + (p[1] - py) ** 2; if (d < bd) { bd = d; best = [r, c]; } }
    const a = q.at(.5, .5), b = q.at(.5 + 1 / s.cols, .5), c = q.at(.5, .5 + 1 / s.rows); return bd < Math.max((a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2, (a[0] - c[0]) ** 2 + (a[1] - c[1]) ** 2) * .5 ? best : null;
  };
  view.addEventListener('pointerdown', e => {
    if (own(e) || e.button) return; touches.set(e.pointerId, [e.clientX, e.clientY]); moved = 0;
    if (touches.size === 2) { const [a, b] = [...touches.values()]; pinch = [Math.hypot(a[0] - b[0], a[1] - b[1]), goal.z, from((a[0] + b[0]) / 2, (a[1] + b[1]) / 2)]; drag = null; moved = 9; } else drag = [e.clientX, e.clientY, { ...goal }, { ...look }];
  });
  addEventListener('pointermove', e => {
    if (touches.has(e.pointerId)) touches.set(e.pointerId, [e.clientX, e.clientY]);
    if (pinch && touches.size === 2 && scene.booking) { const [a, b] = [...touches.values()]; goal.z = clamp(pinch[1] * Math.hypot(a[0] - b[0], a[1] - b[1]) / pinch[0], floor(), 26); goal.x = pinch[2][0] - ((a[0] + b[0]) / 2 - wide() / 2) / goal.z; goal.y = pinch[2][1] - ((a[1] + b[1]) / 2 - mid()) / goal.z; hold(goal); dirty = true; return; }
    if (!drag) { if (scene.sector && e.pointerType === 'mouse') { const s = own(e) ? null : seatAt(e.clientX, e.clientY); if (String(s) !== String(hover)) { hover = s; view.classList.toggle('seat', !!s); dirty = true; } } return; }
    const dx = e.clientX - drag[0], dy = e.clientY - drag[1]; moved = Math.max(moved, Math.hypot(dx, dy)); if (moved < 6) return; drift = false; view.classList.add('drag');
    if (mode === 'air') { goal.x = drag[2].x - dx / goal.z; if (scene.booking || e.pointerType === 'mouse') goal.y = drag[2].y - dy / goal.z; hold(goal); }
    else { const k = eye.fov / h; look.yaw = drag[3].yaw - dx * k; if (e.pointerType === 'mouse') look.pitch = clamp(drag[3].pitch + dy * k, -50, 70); }
    dirty = true;
  });
  const drop = e => { touches.delete(e.pointerId); if (touches.size < 2) pinch = null; drag = null; view.classList.remove('drag'); }; addEventListener('pointerup', drop); addEventListener('pointercancel', drop);
  view.addEventListener('click', e => { if (own(e) || moved >= 6 || !scene.booking) return; const r = view.getBoundingClientRect(), s = seatAt(e.clientX - r.left, e.clientY - r.top); if (s) return onSeat(...s); const q = e.target.closest('#map g'); if (q) onSector(+q.dataset.s); });
  view.addEventListener('wheel', e => { if (!scene.booking || e.target.closest('.panel')) return; e.preventDefault(); const [px, py] = from(e.clientX, e.clientY), z = goal.z; goal.z = z * Math.exp(-clamp(e.deltaY, -120, 120) * .0016); hold(goal); const k = 1 - z / goal.z; goal.x += (px - goal.x) * k; goal.y += (py - goal.y) * k; hold(goal); dirty = true; }, { passive: false });
  new IntersectionObserver(([e]) => { visible = e.isIntersecting; dirty = true; }).observe(view); addEventListener('resize', resize); resize(); requestAnimationFrame(frame);

  return {
    /** The booking state decides what the camera frames. */
    set(s) { if (s.booking && mode === 'pitch') this.mode('air'); scene = s; hover = null; if (w !== view.clientWidth || h !== view.clientHeight) { const c = { ...cam }; resize(); Object.assign(cam, c); } rest(); },
    mode(m) { mode = m; document.documentElement.classList.toggle('ground', m === 'pitch'); if (m === 'pitch') buildPano($('#cube')); drift = !calm; clock = 0; rest(m === 'air'); dirty = true; },
    get isPitch() { return mode === 'pitch'; },
    step(d) { drift = false; if (mode === 'pitch') look.yaw += d * 45; else { goal.x += d * w / goal.z * .45; hold(goal); } dirty = true; },
    paint() { dirty = true; },
    state: () => ({ mode, cam: { ...cam }, eye: { ...eye }, moving: dirty, ready: !!pics.m?.ok, detail: Object.keys(pics).filter(k => k[0] === 'd' && pics[k].ok).length }),
    seatPoint: (r, c) => { const s = STANDS[scene.stand]; return to(s.sectors[scene.sector - 1].at((c - .5) / s.cols, (r - .53) / s.rows)); }, eye, look, aim() { Object.assign(eye, look); dirty = true; },
  };
}
