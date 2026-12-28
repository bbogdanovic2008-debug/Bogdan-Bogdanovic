import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { W, E, plan, rowY, rowO, along, at, sectorU, seatU, TUNNELS, seats } from './seats.js';

const RED = 0xc3142a, WHITE = 0xe6e4df, STAIR = 0xd7ad3a, GREY = 0x8b8d90;
const NASLOV = '600 PXpx Naslov, sans-serif', ONEST = '800 PXpx Onest, sans-serif';
const std = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: .85, ...o });

/* ---------- geometry helpers ---------- */
// Sweeps a profile [[outward, height], ...] along {x, z, nx, nz} points; normals face the pitch and up.
function sweep(path, profile, uLen = 1) {
  const pos = [], nor = [], uv = [], idx = [], P = (p, o) => [p.x + p.nx * o, p.z + p.nz * o], u = [0];
  for (let i = 1; i < path.length; i++) { const a = P(path[i - 1], profile[0][0]), b = P(path[i], profile[0][0]); u.push(u[i - 1] + Math.hypot(a[0] - b[0], a[1] - b[1])); }
  const A = new THREE.Vector3(), B = new THREE.Vector3(), N = new THREE.Vector3(), O = new THREE.Vector3();
  for (let j = 0; j < profile.length - 1; j++) {
    const [o0, y0] = profile[j], [o1, y1] = profile[j + 1], l = Math.hypot(o1 - o0, y1 - y0) || 1, no = -(y1 - y0) / l, ny = (o1 - o0) / l, b = pos.length / 3;
    path.forEach((p, i) => { for (const [o, y, v] of [[o0, y0, 0], [o1, y1, 1]]) { const [x, z] = P(p, o); pos.push(x, y, z); nor.push(p.nx * no, ny, p.nz * no); uv.push(u[i] / uLen, v); } });
    const V = (t, k) => t.fromArray(pos, (b + k) * 3);
    V(O, 0); V(A, 2).sub(O); V(B, 1).sub(O); const flip = A.cross(B).dot(N.fromArray(nor, b * 3)) < 0;
    for (let i = 0; i < path.length - 1; i++) { const a = b + i * 2; flip ? idx.push(a, a + 1, a + 2, a + 2, a + 1, a + 3) : idx.push(a, a + 2, a + 1, a + 2, a + 3, a + 1); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
  return g;
}
const rad = d => d * Math.PI / 180;
// Angles run clockwise from the west: 90 = north (+x), 180 = east, 270 = south.
const arc = (cx, d) => ({ x: cx, z: 0, nx: Math.sin(rad(d)), nz: -Math.cos(rad(d)) });
const north = d => arc(42, d), south = d => arc(-42, d);
const range = (a, b, n, f) => Array.from({ length: n + 1 }, (_, i) => f(a + (b - a) * i / n));
const ring = [...range(0, 180, 72, north), ...range(180, 360, 72, south), north(0)];
const box = (w, h, d, x, y, z, rx = 0) => new THREE.BoxGeometry(w, h, d).rotateX(rx).translate(x, y, z);
const local = (g, p, y = 0) => g.applyMatrix4(new THREE.Matrix4().makeRotationY(p.ry).setPosition(p.x, y, p.z));
const UP = new THREE.Vector3(0, 1, 0);
const tube = (a, b, r = .03) => { const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), d = B.clone().sub(A), l = d.length(); return new THREE.CylinderGeometry(r, r, l, 6).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, d.normalize())).translate(...A.add(B).multiplyScalar(.5).toArray()); };
const on = (p, o, y) => new THREE.Matrix4().makeRotationY(Math.atan2(-p.nx, -p.nz)).setPosition(p.x + p.nx * o, y, p.z + p.nz * o);
function tex(w, h, draw, repeat) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
}
const rng = s => () => (s = s * 16807 % 2147483647) / 2147483647;
const words = (list, bg, fg, w, h, font = NASLOV, k = .86) => tex(w, h, g => {
  g.fillStyle = bg; g.fillRect(0, 0, w, h); g.fillStyle = fg; g.font = font.replace('PX', h * k); g.textAlign = 'center'; g.textBaseline = 'middle';
  const slot = w / list.length; list.forEach((t, i) => { g.save(); g.translate(slot * (i + .5), h * .54); g.scale(Math.min(1, slot * .84 / g.measureText(t).width), 1); g.fillText(t, 0, 0); g.restore(); });
}, true);
const grain = (base, a, b, seed, rep) => { const t = tex(256, 256, (g, w, h) => { g.fillStyle = base; g.fillRect(0, 0, w, h); const r = rng(seed); for (let i = 0; i < 6000; i++) { g.fillStyle = r() > .5 ? a : b; g.fillRect(r() * w, r() * h, 1 + r() * 2, 1 + r() * 2); } for (let i = 0; i < 14; i++) { g.fillStyle = b; g.globalAlpha = .35; g.beginPath(); g.ellipse(r() * w, r() * h, 10 + r() * 30, 5 + r() * 16, r() * 3, 0, 7); g.fill(); g.globalAlpha = 1; } }, true); t.repeat.set(rep, rep); return t; };

function seatGeometry(nu, nt) {
  const curve = new THREE.CatmullRomCurve3([[.24, .33], [.262, .395], [.205, .422], [.04, .398], [-.10, .402], [-.162, .465], [-.19, .60], [-.222, .77], [-.246, .812], [-.27, .785]].map(([z, y]) => new THREE.Vector3(0, y, z)));
  const pos = [], idx = [], S = THREE.MathUtils.smoothstep;
  for (let j = 0; j <= nt; j++) {
    const p = curve.getPoint(j / nt), back = S(p.y, .45, .6), top = S(p.y, .62, .81), waist = 1 - .07 * Math.exp(-(((p.y - .47) / .05) ** 2)) * (p.z < -.05 ? 1 : 0);
    for (let i = 0; i <= nu; i++) { const u = i / nu * 2 - 1, a = Math.abs(u); pos.push(u * .222 * waist * (1 - .04 * top), p.y - .07 * top * a ** 5 + (1 - back) * .02 * a ** 3, p.z + back * .042 * a * a); }
  }
  for (let j = 0; j < nt; j++) for (let i = 0; i < nu; i++) { const a = j * (nu + 1) + i, b = a + nu + 1; idx.push(a, a + 1, b, a + 1, b + 1, b); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
// Number plates (1..36) from one atlas, merged per sector.
function plates(items, w, h) {
  const pos = [], uv = [], nor = [], idx = [], m = new THREE.Matrix4(), t = new THREE.Matrix4(), v = new THREE.Vector3();
  for (const { n, x, y, z, ry = 0, up = 0, out = 0, tilt = 0 } of items) {
    const b = pos.length / 3, i = (n - 1) % 6, j = Math.floor((n - 1) / 6);
    m.makeRotationY(ry).setPosition(x, y, z).multiply(t.makeRotationX(tilt).setPosition(0, up, out));
    for (const [a, c] of [[0, 0], [1, 0], [1, 1], [0, 1]]) { v.set((a - .5) * w, (c - .5) * h, 0).applyMatrix4(m); pos.push(v.x, v.y, v.z); v.set(0, 0, 1).transformDirection(m); nor.push(v.x, v.y, v.z); uv.push((i + a) / 6, 1 - (j + 1 - c) / 6); }
    idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); return g;
}

/* ---------- stadium ---------- */
export function createStadium({ lowPower = false } = {}) {
  const root = new THREE.Group(), glow = [];
  const add = (geo, mat, { cast = true, receive = true } = {}) => { const m = new THREE.Mesh(Array.isArray(geo) ? mergeGeometries(geo.map(g => g.index ? g.toNonIndexed() : g)) : geo, mat); m.castShadow = cast; m.receiveShadow = receive; root.add(m); return m; };
  const inst = (geo, mat, list, cast = false) => { const m = new THREE.InstancedMesh(geo, mat, list.length), c = new THREE.Color(); list.forEach((e, i) => { m.setMatrixAt(i, e[0] ?? e); if (e[1] !== undefined) m.setColorAt(i, c.set(e[1])); }); m.castShadow = cast; m.receiveShadow = true; root.add(m); return m; };
  const flat = { cast: false };
  const concrete = std(0xffffff, { map: grain('#8f8c86', 'rgba(255,255,255,.09)', 'rgba(30,28,26,.13)', 5, .22) }), wall = std(0xc4beb3), red = std(0xa90f22, { roughness: .6 }), white = std(0xe9e7e1, { roughness: .5 }), steel = std(0xa4a7ab, { roughness: .4, metalness: .5 }), stairs = std(STAIR), dark = new THREE.MeshBasicMaterial({ color: 0x0b0a0c });
  const plain = mergeGeometries([box(.45, .07, .42, 0, .4, .02), box(.45, .42, .06, 0, .6, -.2, -.12)]), plastic = std(0xffffff, { roughness: .5 });

  // Ground, track, lanes, pitch
  const disc = r => { const s = new THREE.Shape(); s.absarc(42, 0, r, -Math.PI / 2, Math.PI / 2); s.absarc(-42, 0, r, Math.PI / 2, Math.PI * 1.5); return new THREE.ShapeGeometry(s, 56).rotateX(-Math.PI / 2); };
  add(disc(74), std(0xffffff, { map: grain('#77757a', 'rgba(255,255,255,.07)', 'rgba(0,0,0,.12)', 9, .1) }), flat).position.y = -.06;
  add(disc(53.6), std(0xffffff, { map: grain('#a4523f', 'rgba(255,215,195,.12)', 'rgba(60,14,4,.13)', 7, .1), roughness: .95 }), flat);
  add(range(0, 8, 8, k => sweep(ring, [[37.9 + k * 1.22, .025], [37.97 + k * 1.22, .025]])), std(0xefe2d8), flat);
  const PX = lowPower ? 12 : 22, FW = 110, FH = 72;
  add(new THREE.PlaneGeometry(FW, FH).rotateX(-Math.PI / 2).translate(0, .05, 0), std(0xffffff, { roughness: 1, map: tex(FW * PX, FH * PX, (g, w, h) => {
    for (let i = 0; i < 20; i++) { g.fillStyle = i % 2 ? '#2f6b2c' : '#3b7c35'; g.fillRect(w * i / 20, 0, w / 20 + 1, h); }
    for (let i = 0; i < 12; i += 2) { g.fillStyle = 'rgba(8,42,12,.15)'; g.fillRect(0, h * i / 12, w, h / 12); }
    const r = rng(11); for (let i = 0; i < 90000; i++) { g.fillStyle = r() > .5 ? 'rgba(190,225,130,.08)' : 'rgba(0,30,0,.10)'; g.fillRect(r() * w, r() * h, 1.5, 4); }
    g.translate(w / 2, h / 2); g.scale(PX, PX); g.strokeStyle = g.fillStyle = '#f4f6ef'; g.lineWidth = .13;
    const line = f => { g.beginPath(); f(); g.stroke(); }, dot = x => { g.beginPath(); g.arc(x, 0, .16, 0, 7); g.fill(); };
    g.strokeRect(-52.5, -34, 105, 68); line(() => { g.moveTo(0, -34); g.lineTo(0, 34); }); line(() => g.arc(0, 0, 9.15, 0, 7)); dot(0);
    for (const k of [-1, 1]) {
      g.strokeRect(k > 0 ? 36 : -52.5, -20.16, 16.5, 40.32); g.strokeRect(k > 0 ? 47 : -52.5, -9.16, 5.5, 18.32); dot(k * 41.5);
      const a = Math.acos(5.5 / 9.15), m = k > 0 ? Math.PI : 0; line(() => g.arc(k * 41.5, 0, 9.15, m - a, m + a));
      for (const q of [-1, 1]) { const s = Math.atan2(-q, -k); line(() => g.arc(k * 52.5, q * 34, 1, s - Math.PI / 4, s + Math.PI / 4)); }
    }
  }) }), flat);

  /* curved stands: rows, colours, stairs, exits */
  const cs = [], cst = [], cex = [], cwalls = [];
  function curve(pt, a, b, tiers, outer, blocks) {
    const n = Math.round(Math.abs(b - a) / 2.5), path = range(a, b, n, pt), prof = [[53.8, 0], [53.8, tiers[0].y]];
    for (const t of tiers) { if (t.wall) prof.push([t.o - .4, prof.at(-1)[1]], [t.o - .4, t.y]); for (let i = 0; i < t.n; i++) prof.push([t.o - .4 + i * t.d, t.y + i * t.h], [t.o - .4 + (i + 1) * t.d, t.y + i * t.h]); }
    prof.push([outer.o - .5, prof.at(-1)[1]]);
    add(sweep(path, prof), concrete);
    add(sweep(path, [[outer.o - .5, prof.at(-1)[1]], [outer.o - .5, outer.y], [outer.o, outer.y]]), red);
    add(sweep(path, [[outer.o, outer.y], [outer.o, 0]]), wall);
    add(sweep(path, [[53.4, 0], [53.4, 1.45], [53.75, 1.45], [53.75, tiers[0].y]]), red);
    add(sweep([...path].reverse(), [[outer.o + .06, outer.y - 2.5], [outer.o + .06, outer.y - .5]], 40), std(0xffffff, { map: words(['ФК ВОЈВОДИНА', 'НОВИ САД', '1914'], '#a90f22', '#ffffff', 2048, 104), side: THREE.DoubleSide }), flat);
    add(range(a + 1, b - 1, Math.round((b - a) / 4), d => box(.55, outer.y - 2.6, .7, 0, (outer.y - 2.6) / 2, 0).applyMatrix4(on(pt(d), outer.o + .2, 0))), wall);
    // end walls
    const side = new THREE.Shape([[53.4, 0], [53.4, 1.5], ...prof.slice(2).map(([o, y]) => [o, y + .45]), [outer.o, outer.y], [outer.o, 0]].map(p => new THREE.Vector2(...p)));
    for (const e of [a, b]) { const p = pt(e), g = new THREE.ExtrudeGeometry(side, { depth: .3, bevelEnabled: false }); cwalls.push(g.applyMatrix4(new THREE.Matrix4().makeBasis(new THREE.Vector3(p.nx, 0, p.nz), UP, new THREE.Vector3(-p.nz, 0, p.nx)).setPosition(p.x, 0, p.z))); }
    for (const k of blocks) for (const t of tiers) {
      const from = t.from ?? 0;
      for (let i = 0; i < t.n; i++) {
        const o = t.o + i * t.d, y = t.y + i * t.h, len = rad(k.b - k.a) * o, m = 1.1, cnt = Math.floor((len - m * 2) / .5);
        if (k.color !== null && i >= from) for (let s = 0; s < cnt; s++) {
          const f = (m + (s + .5) * (len - 2 * m) / cnt) / len; if (t.exit && k.exit && i < 5 && Math.abs(f - .5) < .13) continue;
          cs.push([on(pt(k.a + (k.b - k.a) * f), o, y), k.color]);
        }
        for (const h of [0, 1]) cst.push(on(pt(k.a), o - .4 - t.d / 4 + h * t.d / 2 - .02, y - t.h + (h + 1) * t.h / 2 - .08));
      }
      if (t.exit && k.exit) cex.push(on(pt((k.a + k.b) / 2), t.o + 1.5, t.y + 1));
    }
  }
  const cut = (a, b, list) => list.map((c, i) => ({ a: a + (b - a) * i / list.length, b: a + (b - a) * (i + 1) / list.length, color: c, exit: i % 2 === 1 }));
  curve(north, 17, 157, [{ o: 54.3, y: 1, n: 8, d: .8, h: .34, from: 4 }, { o: 62, y: 4.6, n: 11, d: .78, h: .42, wall: true, exit: true }], { o: 71.4, y: 10.2 }, cut(17, 157, [null, RED, RED, RED, RED, RED, RED, RED]));
  curve(south, 203, 343, [{ o: 54.3, y: 1.2, n: 7, d: .78, h: .4 }, { o: 61, y: 5.2, n: 8, d: .78, h: .42, wall: true, exit: true }], { o: 68, y: 9.7 }, cut(203, 343, [0x54575c, 0x54575c, RED, GREY, WHITE, WHITE, WHITE, WHITE]));
  for (const d of [220.5, 238, 255.5, 273]) { const p = south(d), g = mergeGeometries([box(.5, 5.4, 6.4, 0, 2.7, -57.3), box(.5, 9.4, 7, 0, 4.7, -64)]); cwalls.push(g.applyMatrix4(new THREE.Matrix4().makeRotationY(Math.atan2(-p.nx, -p.nz)).setPosition(p.x, 0, p.z)).toNonIndexed()); }
  add(cwalls, red);
  inst(new THREE.BoxGeometry(3.4, 2, 1.6), std(0x1b1518), cex);
  for (const [cx, a, b, t] of [[42, 60, 120, ['СЕВЕР', '1914']], [-42, 240, 300, ['ЈУГ', 'НОВИ САД']]]) add(sweep(range(a, b, 24, d => arc(cx, d)), [[53.36, .45], [53.36, 1.3]], 28), std(0xffffff, { map: words(t, '#a90f22', '#ffffff', 1400, 44) }), flat);
  // players' tunnel in the south stand
  { const p = south(291), m = new THREE.Matrix4().makeRotationY(Math.atan2(-p.nx, -p.nz)).setPosition(p.x, 0, p.z); add([new THREE.CylinderGeometry(1.7, 1.7, 9, 20, 1, true, Math.PI / 2, Math.PI).rotateX(Math.PI / 2).rotateZ(0).translate(0, .9, -50.4)].map(g => g.applyMatrix4(m)), std(RED, { side: THREE.DoubleSide, roughness: .5 })); add(new THREE.PlaneGeometry(3.2, 2.5).translate(0, 1.25, -53.2).applyMatrix4(m), dark, flat); }

  /* east stand */
  const eu = 62.9, ep = range(-eu, eu, 64, u => along('E', u)), eprof = [[53.9, 0], [53.9, rowY('E', 1)]];
  for (let r = 1; r <= E.rows; r++) eprof.push([rowO('E', r) - .4, rowY('E', r)], [rowO('E', r) + .38, rowY('E', r)]);
  const et = rowY('E', E.rows);
  add(sweep(ep, [...eprof, [64.4, et]]), concrete);
  add(sweep(ep, [[64.4, et], [64.4, et + 1.1], [64.9, et + 1.1]]), red); add(sweep(ep, [[64.9, et + 1.1], [64.9, 0]]), wall);
  add(sweep([...ep].reverse(), [[64.95, 1.2], [64.95, 3.6]], 44), std(0xffffff, { map: words(['ФК ВОЈВОДИНА', '1914', 'НОВИ САД'], '#a90f22', '#ffffff', 2048, 112), side: THREE.DoubleSide }), flat);
  add(sweep(ep, [[53.45, 0], [53.45, 1.5], [53.9, 1.5]]), red);
  add(sweep(ep, [[53.41, .45], [53.41, 1.3]], 30), std(0xffffff, { map: words(['ВОЈВОДИНА', 'НОВИ САД', '1914'], '#ece6da', '#a90f22', 1500, 44) }), flat);

  /* west stand */
  const wx = 53.9, wpath = [along('W', -wx), along('W', wx)], wprof = [];
  for (let r = 1; r <= W.rows; r++) wprof.push([rowO('W', r) - .35, rowY('W', r)], [rowO('W', r) + .41, rowY('W', r)]);
  const wt = rowY('W', W.rows), wb = rowO('W', W.rows) + .41;
  add(sweep(wpath, wprof), concrete);
  add(sweep(wpath, [[52.7, 0], [52.7, 2.1], [52.95, 2.1], [52.95, 1.7], [53.4, 1.7]]), red);
  const sideS = new THREE.Shape([[52.7, 0], [52.7, 2.1], ...wprof.map(([o, y]) => [o, y + .5]), [wb + 5.4, wt + .5], [wb + 5.4, 0]].map(p => new THREE.Vector2(...p))), sideG = new THREE.ExtrudeGeometry(sideS, { depth: .4, bevelEnabled: false }).rotateY(Math.PI / 2);
  add([sideG.clone().translate(-wx - .4, 0, 0), sideG.clone().translate(wx, 0, 0)], wall);
  const fz = -wb, fy = wt + .05, gy = fy + 2.25;
  add(box(107.8, 2.25, .3, 0, fy + 1.12, fz - .15), red);
  add(new THREE.PlaneGeometry(106, 1.35).translate(0, fy + 1.52, fz + .03), std(0xffffff, { map: words(['ФК ВОЈВОДИНА', 'СТАДИОН КАРАЂОРЂЕ', 'НОВИ САД · 1914'], '#a90f22', '#ffffff', 4096, 52, NASLOV, .74), roughness: .6 }), flat);
  // box and the two galleries
  const glass = new THREE.MeshStandardMaterial({ color: 0x46525c, roughness: .1, metalness: .6, envMapIntensity: 1.7, emissive: 0xffc878, emissiveIntensity: 0 }); glow.push([glass, 0, .55]);
  add(box(92, 2.1, .2, -3, gy + 1.05, fz - 1.1), glass);
  add([...range(-49, 43, 40, x => box(.07, 2.1, .32, x, gy + 1.05, fz - 1.06)), box(92, .09, .34, -3, gy + .06, fz - 1.06), box(92, .09, .34, -3, gy + 1.35, fz - 1.06)], std(0x2b2f36));
  add([box(107.8, wt + 4.2, .4, 0, (wt + 4.2) / 2, fz - 5.2), box(107.8, .3, 5.4, 0, gy - .12, fz - 2.6)], wall);
  // cantilever roof: leaves the north end open
  const rf = [-55.2, gy + 4.3], rb = [fz - 6.2, gy + 2.7], rl = Math.hypot(rf[0] - rb[0], rf[1] - rb[1]), ra = Math.atan2(rb[1] - rf[1], rf[0] - rb[0]), rz = (rf[0] + rb[0]) / 2, ry = (rf[1] + rb[1]) / 2, rx0 = -51.5, rx1 = 40.5, rc = (rx0 + rx1) / 2, rw = rx1 - rx0;
  add(box(rw, .16, rl, rc, ry, rz, -ra), std(0xffffff, { roughness: .5, metalness: .3, map: tex(1024, 128, (g, w, h) => { g.fillStyle = '#a9adb1'; g.fillRect(0, 0, w, h); for (let i = 0; i < 96; i++) { g.fillStyle = i % 12 ? 'rgba(50,56,64,.22)' : 'rgba(30,34,40,.5)'; g.fillRect(w * i / 96, 0, i % 12 ? 2 : 3, h); } }) }));
  add(box(rw + .3, .55, .28, rc, rf[1] - .12, rf[0] + .1), red);
  const ribs = [];
  for (const x of range(rx0 + 1, rx1 - 1, 14, v => v)) { ribs.push(box(.22, .55, rl - .5, x, ry - .36, rz, -ra), tube([x, gy, fz - .5], [x, ry - .3, fz + 2.6], .1), tube([x, gy, fz - 4.6], [x, ry - .1, fz - 4.6], .13)); }
  for (const k of [.2, .45, .7]) ribs.push(box(rw - .6, .18, .14, rc, rf[1] + (rb[1] - rf[1]) * k - .2, rf[0] + (rb[0] - rf[0]) * k));
  add(ribs, std(0xd4d2cc));
  const strip = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xffe2b0, emissiveIntensity: 0 }); glow.push([strip, 0, 2.4]);
  add(range(rx0 + 4, rx1 - 4, 11, x => box(3.6, .07, .16, x, rf[1] - .75 + (rb[1] - rf[1]) * .3, rf[0] + (rb[0] - rf[0]) * .3)), strip, flat);
  // exits, dugouts, camera platform
  for (const t of TUNNELS) {
    const x = (seatU('W', t.s, t.c0) + seatU('W', t.s, t.c1)) / 2, w = 2.1, y0 = rowY('W', t.r0), z0 = -rowO('W', t.r0) + .3, h = 2.05, d = 3;
    add(new THREE.PlaneGeometry(w - .2, h).translate(x, y0 + h / 2, z0 - 1), dark, flat);
    add([box(.16, h, d, x - w / 2, y0 + h / 2, z0 - d / 2), box(.16, h, d, x + w / 2, y0 + h / 2, z0 - d / 2), box(w + .16, .18, d - .8, x, y0 + h, z0 - d / 2 - .4)], wall);
  }
  const pod = [], bench = [];
  for (const x of [-14, 12]) { pod.push(new THREE.CylinderGeometry(1.75, 1.75, 13, 24, 1, true, Math.PI * .36, Math.PI * .64).rotateZ(Math.PI / 2).translate(x, .5, -50.6)); for (let i = 0; i < 18; i++) bench.push(new THREE.Matrix4().makeTranslation(x - 5.6 + i * .66, 0, -51)); }
  add(pod, std(0xeeebe4, { side: THREE.DoubleSide, roughness: .35 })); inst(plain, std(RED), bench);
  add(box(4.4, 2, 1.9, -1, 1, -51.7), std(0x7f0c1a));

  /* stairs, row numbers, rails of both selectable stands */
  const st = [], nums = [], rails = [];
  for (const s of ['W', 'E']) { const P = plan(s), d = s === 'W' ? .76 : .78, h = s === 'W' ? .43 : .36;
    for (let k = 0; k <= P.sectors; k++) {
      const u = (k - P.sectors / 2) * P.width; let prev;
      for (let r = 1; r <= P.rows; r++) {
        const o = rowO(s, r) - (s === 'W' ? .35 : .4), y = rowY(s, r), p = along(s, u);
        if (r > 1) st.push(on(p, o - .17, y - h / 2 - .1)); st.push(on(p, o + d / 2, y - .1));
        const q = at(s, u + (k === P.sectors ? -.3 : .3), o, y - .11); nums.push({ n: r, ...q, out: .012 });
        if (s === 'W' && r % 3 === 2) { const a = at(s, u - .48, o + .4, y), v = [a.x, y + .95, a.z]; rails.push(tube([a.x, y, a.z], v, .021)); if (prev) rails.push(tube(prev, v, .023)); prev = v; }
      }
    } }
  inst(new THREE.BoxGeometry(1.15, .22, .78), stairs, st); inst(new THREE.BoxGeometry(1.3, .22, .42), stairs, cst);
  for (const y of [2.5, 2.9]) rails.push(tube([-wx, y, -52.82], [wx, y, -52.82], .028));
  range(-wx, wx, 40, x => rails.push(tube([x, 2.1, -52.82], [x, 2.9, -52.82], .028)));
  add(rails, steel);
  inst(plain, plastic, cs, !lowPower);

  /* selectable seats: fine geometry near the camera, light geometry elsewhere */
  const atlas = tex(768, 576, g => { for (let i = 0; i < 36; i++) { const x = (i % 6) * 128, y = Math.floor(i / 6) * 96; g.fillStyle = '#2a2326'; g.fillRect(x, y, 128, 96); g.fillStyle = '#fbf8f1'; g.fillRect(x + 6, y + 6, 116, 84); g.fillStyle = '#1b1417'; g.font = ONEST.replace('PX', 64); g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(i + 1, x + 64, y + 51); } });
  const plateMat = std(0xffffff, { map: atlas, roughness: .6, polygonOffset: true, polygonOffsetFactor: -1 });
  add(plates(nums, .19, .14), plateMat, flat);
  const fine = lowPower ? seatGeometry(5, 11) : seatGeometry(8, 18), coarse = seatGeometry(3, 7);
  const shell = new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: .4, clearcoat: .3, clearcoatRoughness: .35, side: THREE.DoubleSide }), rough = std(0xffffff, { roughness: .5, side: THREE.DoubleSide });
  const groups = new Map(), where = [], proxy = new THREE.InstancedMesh(box(.505, .66, .6, 0, .53, 0), dark, seats.length), M = new THREE.Matrix4(), beams = [];
  seats.forEach((q, i) => { const k = q.st + q.s; if (!groups.has(k)) groups.set(k, []); where.push([k, groups.get(k).length]); groups.get(k).push(q); proxy.setMatrixAt(i, M.makeRotationY(q.ry).setPosition(q.x, q.y, q.z)); });
  proxy.computeBoundingSphere();
  for (const [k, list] of groups) {
    const make = (g, m) => { const x = new THREE.InstancedMesh(g, m, list.length); list.forEach((q, i) => { x.setMatrixAt(i, M.makeRotationY(q.ry).setPosition(q.x, q.y, q.z)); x.setColorAt(i, new THREE.Color(RED)); }); x.castShadow = x.receiveShadow = true; root.add(x); return x; };
    const hi = make(fine, shell), lo = make(coarse, rough), num = add(plates(list.map(q => ({ n: q.c, x: q.x, y: q.y, z: q.z, ry: q.ry, up: .69, out: -.194, tilt: -.19 })), .11, .083), plateMat, flat);
    hi.visible = num.visible = false; groups.set(k, { hi, lo, num });
  }
  for (const s of ['W', 'E']) for (let k = 1; k <= plan(s).sectors; k++) for (let r = 1; r <= plan(s).rows; r++) { const P = plan(s); for (const c of s === 'E' ? [6.5, 18.5, 30.5] : [12.5]) beams.push(local(box((s === 'E' ? 12 : 24) * P.seat, .055, .055, 0, .3, -.1), at(s, seatU(s, k, c), rowO(s, r), 0), rowY(s, r))); }
  add(beams, std(0x35373c), flat);

  const col = new THREE.Color();
  return {
    root, proxy,
    setSeatColor(i, hex) { const [k, j] = where[i], g = groups.get(k); col.set(hex); for (const m of [g.hi, g.lo]) { m.setColorAt(j, col); m.instanceColor.needsUpdate = true; } },
    detail(stand, sector) { for (const [k, g] of groups) { const near = !!stand && k[0] === stand && Math.abs(+k.slice(1) - sector) <= 1; g.hi.visible = g.num.visible = near; g.lo.visible = !near; } },
    setMode(m) { for (const [mat, day, dusk] of glow) mat.emissiveIntensity = m === 'dusk' ? dusk : day; },
  };
}
