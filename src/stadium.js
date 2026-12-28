import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { seats, SECTORS, ROWS, COLS, PITCH_X, sectorX, rowY, rowZ, TUNNELS } from './seats.js';

const RED = 0xd3122a, DARKRED = 0x9c0d1e, WHITE = 0xf1f1ee, STAIR = 0xbd8c2c, CONCRETE = 0x6d6f73, LIGHT = 0xc9c9c6;
const std = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.8, ...o });
const FONT = '"Sofia Sans Extra Condensed", "Arial Narrow", sans-serif';

/* ---------- helpers ---------- */
// Sweeps a profile [[distance outward, height], ...] along a path of {x, z, nx, nz}.
function sweep(path, profile, uLen = 1, refOff = profile[0][0]) {
  const pos = [], nor = [], uv = [], idx = [];
  const at = (p, o) => [p.x + p.nx * o, p.z + p.nz * o];
  const u = [0];
  for (let i = 1; i < path.length; i++) {
    const a = at(path[i - 1], refOff), b = at(path[i], refOff);
    u.push(u[i - 1] + Math.hypot(a[0] - b[0], a[1] - b[1]));
  }
  for (let j = 0; j < profile.length - 1; j++) {
    const [o0, y0] = profile[j], [o1, y1] = profile[j + 1], l = Math.hypot(o1 - o0, y1 - y0) || 1;
    const no = -(y1 - y0) / l, ny = (o1 - o0) / l, base = pos.length / 3;
    path.forEach((p, i) => {
      for (const [o, y, v] of [[o0, y0, 0], [o1, y1, 1]]) {
        const [x, z] = at(p, o);
        pos.push(x, y, z); nor.push(p.nx * no, ny, p.nz * no); uv.push(u[i] / uLen, v);
      }
    });
    const V = k => new THREE.Vector3().fromArray(pos, (base + k) * 3);
    const flip = V(2).sub(V(0)).cross(V(1).sub(V(0))).dot(new THREE.Vector3().fromArray(nor, base * 3)) < 0;
    for (let i = 0; i < path.length - 1; i++) {
      const a = base + i * 2, b = a + 1, c = a + 2, d = a + 3;
      flip ? idx.push(a, b, c, c, b, d) : idx.push(a, c, b, c, d, b);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}
const rad = d => d * Math.PI / 180;
// t runs clockwise from the west stand; right arc, east side, left arc.
const arcPt = (cx, deg) => ({ x: cx, z: 0, nx: Math.sin(rad(deg)), nz: -Math.cos(rad(deg)) });
const range = (a, b, n, f) => Array.from({ length: n + 1 }, (_, i) => f(a + (b - a) * i / n));
const G0 = 12.5;
const bowlPath = [...range(G0, 180, 60, d => arcPt(42, d)), ...range(180, 360 - G0, 60, d => arcPt(-42, d))];
const ringPath = [...range(0, 180, 64, d => arcPt(42, d)), ...range(180, 360, 64, d => arcPt(-42, d)), arcPt(42, 0)];
const westPath = [{ x: -49.6, z: 0, nx: 0, nz: -1 }, { x: 49.6, z: 0, nx: 0, nz: -1 }];

const box = (w, h, d, x, y, z, rx = 0) => new THREE.BoxGeometry(w, h, d).rotateX(rx).translate(x, y, z);
const tube = (a, b, r = 0.03) => {
  const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), d = B.clone().sub(A);
  return new THREE.CylinderGeometry(r, r, d.length(), 6).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize())).translate(...A.add(B).multiplyScalar(0.5).toArray());
};
function canvasTex(w, h, draw, repeat) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  if (repeat) t.wrapS = THREE.RepeatWrapping;
  return t;
}
function textBand(words, bg, fg, w = 2048, h = 96) {
  return canvasTex(w, h, g => {
    g.fillStyle = bg; g.fillRect(0, 0, w, h); g.fillStyle = fg;
    g.font = `900 italic ${h * 0.8}px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle';
    words.forEach((t, i) => { g.setTransform(1.9, 0, 0, 1, w * (i + 0.5) / words.length, h * 0.55); g.fillText(t, 0, 0); });
  }, true);
}

/* ---------- seat shape ---------- */
function seatGeometry(nu, nt) {
  const curve = new THREE.CatmullRomCurve3([[.25, .33], [.27, .40], [.21, .425], [.04, .40], [-.10, .405], [-.165, .47], [-.19, .60], [-.225, .78], [-.25, .82], [-.275, .79]].map(([z, y]) => new THREE.Vector3(0, y, z)));
  const pos = [], idx = [];
  for (let j = 0; j <= nt; j++) {
    const t = j / nt, p = curve.getPoint(t);
    const back = THREE.MathUtils.smoothstep(p.y, .45, .6), top = THREE.MathUtils.smoothstep(p.y, .62, .82);
    const waist = 1 - .10 * Math.exp(-(((p.y - .47) / .05) ** 2)) * (p.z < -.05 ? 1 : 0);
    for (let i = 0; i <= nu; i++) {
      const u = i / nu * 2 - 1, a = Math.abs(u);
      pos.push(u * .232 * waist * (1 - .05 * top), p.y - .10 * top * a ** 4 + (1 - back) * .022 * a ** 3, p.z + back * .045 * a * a);
    }
  }
  const n = nu + 1;
  for (let j = 0; j < nt; j++) for (let i = 0; i < nu; i++) { const a = j * n + i; idx.push(a, a + 1, a + n, a + 1, a + n + 1, a + n); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  return g;
}

// Number plates share one atlas (1..20) and one merged mesh.
function plates(items, w, h) {
  const pos = [], uv = [], idx = [], nor = [];
  const m = new THREE.Matrix4(), v = new THREE.Vector3();
  for (const { n, x, y, z, tilt } of items) {
    const b = pos.length / 3, i = (n - 1) % 5, j = Math.floor((n - 1) / 5);
    m.makeRotationX(tilt).setPosition(x, y, z);
    for (const [a, c] of [[0, 0], [1, 0], [1, 1], [0, 1]]) {
      v.set((a - .5) * w, (c - .5) * h, 0).applyMatrix4(m); pos.push(v.x, v.y, v.z);
      nor.push(0, -Math.sin(tilt), Math.cos(tilt));
      uv.push((i + a) / 5, 1 - (j + 1 - c) / 4);
    }
    idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
  return g;
}

/* ---------- stadium ---------- */
export function createStadium({ lowPower = false } = {}) {
  const root = new THREE.Group();
  const add = (geo, mat, { cast = true, receive = true } = {}) => {
    const m = new THREE.Mesh(Array.isArray(geo) ? mergeGeometries(geo.map(g => g.index ? g.toNonIndexed() : g)) : geo, mat);
    m.castShadow = cast; m.receiveShadow = receive; root.add(m); return m;
  };
  const concrete = std(CONCRETE, { roughness: .95 }), light = std(LIGHT), red = std(RED, { roughness: .6 }), white = std(WHITE, { roughness: .5 }), steel = std(0x9a9ea3, { roughness: .4, metalness: .5 });

  // Ground, track and lanes
  const shape = new THREE.Shape(); shape.absarc(42, 0, 53.5, -Math.PI / 2, Math.PI / 2); shape.absarc(-42, 0, 53.5, Math.PI / 2, Math.PI * 1.5);
  const tartan = canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = '#a2402c'; g.fillRect(0, 0, w, h);
    let s = 7; const r = () => (s = s * 16807 % 2147483647) / 2147483647;
    for (let i = 0; i < 5000; i++) { g.fillStyle = r() > .5 ? 'rgba(255,190,160,.10)' : 'rgba(60,10,0,.12)'; g.fillRect(r() * w, r() * h, 2, 2); }
  }, true); tartan.wrapT = THREE.RepeatWrapping; tartan.repeat.set(.12, .12);
  add(new THREE.ShapeGeometry(shape, 48).rotateX(-Math.PI / 2), std(0xffffff, { map: tartan, roughness: .95 }), { cast: false });
  add(range(0, 8, 8, k => sweep(ringPath, [[38.1 + k * 1.22, .03], [38.17 + k * 1.22, .03]])), std(0xf3e9e2), { cast: false });

  const PX = 20, FW = 109, FH = 72;
  const grass = canvasTex(FW * PX, FH * PX, (g, w, h) => {
    for (let i = 0; i < 18; i++) { g.fillStyle = i % 2 ? '#357a30' : '#418a39'; g.fillRect(w * i / 18, 0, w / 18 + 1, h); }
    for (let i = 0; i < 9; i++) if (i % 2) { g.fillStyle = 'rgba(20,70,20,.13)'; g.fillRect(0, h * i / 9, w, h / 9); }
    let s = 11; const r = () => (s = s * 16807 % 2147483647) / 2147483647;
    for (let i = 0; i < 60000; i++) { g.fillStyle = r() > .5 ? 'rgba(200,240,140,.09)' : 'rgba(0,40,0,.10)'; g.fillRect(r() * w, r() * h, 2, 5); }
    g.translate(w / 2, h / 2); g.scale(PX, PX); g.strokeStyle = g.fillStyle = '#f7faf5'; g.lineWidth = .16;
    g.strokeRect(-52.5, -34, 105, 68); g.beginPath(); g.moveTo(0, -34); g.lineTo(0, 34); g.stroke();
    const dot = (x, y) => { g.beginPath(); g.arc(x, y, .2, 0, 7); g.fill(); };
    g.beginPath(); g.arc(0, 0, 9.15, 0, 7); g.stroke(); dot(0, 0);
    for (const k of [-1, 1]) {
      g.strokeRect(k > 0 ? 36 : -52.5, -20.15, 16.5, 40.3); g.strokeRect(k > 0 ? 47 : -52.5, -9.16, 5.5, 18.32); dot(k * 41.5, 0);
      const a = Math.acos(5.5 / 9.15); g.beginPath(); g.arc(k * 41.5, 0, 9.15, k > 0 ? Math.PI - a : -a, k > 0 ? Math.PI + a : a); g.stroke();
      for (const q of [-1, 1]) { g.beginPath(); g.arc(k * 52.5, q * 34, 1, 0, 7); g.save(); g.clip(); g.beginPath(); g.arc(k * 52.5, q * 34, 1, k > 0 ? Math.PI / 2 : -Math.PI / 2, k > 0 ? Math.PI * 1.5 : Math.PI / 2); g.stroke(); g.restore(); }
    }
  });
  add(new THREE.PlaneGeometry(FW, FH).rotateX(-Math.PI / 2).translate(0, .05, 0), std(0xffffff, { map: grass, roughness: 1 }), { cast: false });

  // Low bowl on the other three sides
  const BR = 9, bo = i => 54.2 + i * .8, by = i => 1.5 + i * .42;
  const steps = [];
  for (let i = 0; i < BR; i++) steps.push([bo(i) - .4, by(i)], [bo(i) + .4, by(i)]);
  const top = by(BR - 1);
  add(sweep(bowlPath, [[53.8, 0], ...steps, [bo(BR - 1) + .4, top + .3], [61.4, top + .3]]), concrete);
  add(sweep(bowlPath, [[61.4, top + .3], [61.4, top + 1.2], [62, top + 1.2], [62, 0]]), light);
  add(sweep(bowlPath, [[53.45, 0], [53.45, 1.75], [53.75, 1.75], [53.75, 1.4]]), red);
  const band = textBand(['ФК ВОЈВОДИНА', 'НОВИ САД', '1914'], '#f4f2ee', '#c8102e');
  add(sweep(bowlPath, [[53.42, .75], [53.42, 1.55]], 22), std(0xffffff, { map: band }), { cast: false });
  const eastPath = range(150, 180, 12, d => arcPt(42, d)).concat(range(180, 210, 12, d => arcPt(-42, d)));
  add(sweep([...eastPath].reverse(), [[62.05, 2.1], [62.05, 4.5]], 36), std(0xffffff, { map: textBand(['ФК ВОЈВОДИНА', '1914'], '#cf1129', '#ffffff'), side: THREE.DoubleSide }), { cast: false });
  const openings = [], bSeats = [], bStairs = [];
  const sectorsPts = [];
  for (let k = 0; k < 8; k++) sectorsPts.push([42, G0 + k * (180 - G0) / 8, G0 + (k + 1) * (180 - G0) / 8]);
  for (let k = 0; k < 5; k++) sectorsPts.push([42 - k * 16.8, null, 42 - (k + 1) * 16.8]);
  for (let k = 0; k < 8; k++) sectorsPts.push([-42, 180 + k * (180 - G0) / 8, 180 + (k + 1) * (180 - G0) / 8]);
  const q = new THREE.Quaternion(), Y = new THREE.Vector3(0, 1, 0), one = new THREE.Vector3(1, 1, 1);
  const place = (p, o, y) => new THREE.Matrix4().compose(new THREE.Vector3(p.x + p.nx * o, y, p.z + p.nz * o), q.setFromAxisAngle(Y, Math.atan2(-p.nx, -p.nz)), one);
  sectorsPts.forEach(([a, b, c], k) => {
    const straight = b === null, pt = straight ? x => ({ x, z: 0, nx: 0, nz: 1 }) : d => arcPt(a, d);
    const from = straight ? a : b, to = c, col = k % 2 ? RED : WHITE;
    for (let i = 0; i < BR; i++) {
      const len = straight ? 16.8 : rad(to - from) * bo(i), n = Math.floor((len - 1.5) / .56), m = (len - n * .56) / 2 / len;
      for (let s = 0; s < n; s++) bSeats.push([place(pt(from + (to - from) * (m + (1 - 2 * m) * (s + .5) / n)), bo(i) + .05, by(i)), col]);
      for (const h of [0, 1]) bStairs.push(place(pt(from), bo(i) - .4 - .2 + h * .4 + .02, by(i) - .42 + (h + 1) * .21 - .1));
    }
    const mid = pt((from + to) / 2);
    openings.push(place(mid, 61.72, 2.2));
  });
  const inst = (geo, mat, list, o = {}) => {
    const m = new THREE.InstancedMesh(geo, mat, list.length);
    list.forEach((e, i) => { const [mm, c] = Array.isArray(e) ? e : [e]; m.setMatrixAt(i, mm); if (c !== undefined) m.setColorAt(i, new THREE.Color(c)); });
    m.castShadow = o.cast ?? true; m.receiveShadow = true; root.add(m); return m;
  };
  const simple = mergeGeometries([box(.46, .07, .42, 0, .4, .02), box(.46, .42, .06, 0, .6, -.2, -.12)]);
  inst(simple, std(0xffffff, { roughness: .55 }), bSeats, { cast: !lowPower });
  const stairMat = std(STAIR, { roughness: .85 });
  inst(new THREE.BoxGeometry(1.25, .24, .42), stairMat, bStairs, { cast: false });
  inst(new THREE.BoxGeometry(5, 2.6, .7), std(0x2c2f35), openings, { cast: false });

  // West stand: terraces, walls, roof
  const wsteps = [];
  for (let r = 1; r <= ROWS; r++) wsteps.push([-rowZ(r) - .35, rowY(r)], [-rowZ(r) + .47, rowY(r)]);
  const wt = rowY(ROWS), wb = -rowZ(ROWS) + .47;                       // top height, rear distance
  add(sweep(westPath, wsteps), concrete);
  add(sweep(westPath, [[52.7, 0], [52.7, 2.35], [52.95, 2.35], [52.95, 1.9], [53.4, 1.9]]), red);
  const side = new THREE.Shape([[52.7, 0], [52.7, 2.35], [53.4, 2.35], ...wsteps.map(([o, y]) => [o, y + .5]), [wb + 6, wt + .5], [wb + 6, 0]].map(p => new THREE.Vector2(...p)));
  const sideG = new THREE.ExtrudeGeometry(side, { depth: .35, bevelEnabled: false }).rotateY(Math.PI / 2);
  add([sideG.clone().translate(-50, 0, 0), sideG.clone().translate(49.65, 0, 0)], light);
  const fy = wt + .1, fz = -wb - .02;
  add(box(99.2, 1.7, .3, 0, fy + .85, fz - .15), red);
  const words = textBand(['НОВИ САД', 'ФК ВОЈВОДИНА', 'FC VOJVODINA', 'NOVI SAD'], '#cf1129', '#ffffff', 4096, 72);
  add(new THREE.PlaneGeometry(98, 1.7).translate(0, fy + .85, fz + .02), std(0xffffff, { map: words, roughness: .7 }), { cast: false });
  const gy = fy + 1.7;
  add(box(90, 2, .2, 0, gy + 1, fz - 1.2), new THREE.MeshStandardMaterial({ color: 0x8ba6b8, roughness: .12, metalness: .55, envMapIntensity: 1.6 }));
  add([...range(-45, 45, 30, x => box(.09, 2, .3, x, gy + 1, fz - 1.15)), box(90, .1, .34, 0, gy + .06, fz - 1.13)], std(0x3a4450));
  add(range(-45, 45, 6, x => box(.3, 2, .4, x, gy + 1, fz - 1.1)), red);
  add([box(99.4, wt + 4.1, .4, 0, (wt + 4.1) / 2, fz - 6), box(99.4, .3, 6, 0, gy - .1, fz - 3)], light);
  const roofA = [-55.5, gy + 3.3], roofB = [fz - 6.6, gy + 2.2], rl = Math.hypot(roofA[0] - roofB[0], roofA[1] - roofB[1]), ra = Math.atan2(roofB[1] - roofA[1], roofA[0] - roofB[0]);
  const rz = (roofA[0] + roofB[0]) / 2, ry = (roofA[1] + roofB[1]) / 2;
  const roofTex = canvasTex(1024, 128, (g, w, h) => { g.fillStyle = '#c3c6c9'; g.fillRect(0, 0, w, h); for (let i = 0; i < 88; i++) { g.fillStyle = i % 11 ? 'rgba(70,76,84,.28)' : 'rgba(40,44,50,.7)'; g.fillRect(w * i / 88, 0, i % 11 ? 2 : 4, h); } });
  add(box(101, .18, rl, 0, ry, rz, -ra), std(0xffffff, { map: roofTex, roughness: .5, metalness: .25 }));
  add([box(101.4, .62, .3, 0, roofA[1] - .1, roofA[0] + .1)], red);
  add([...range(-49, 49, 8, x => box(.28, .5, rl - .6, x, ry - .35, rz, -ra)), ...range(-45, 45, 6, x => tube([x, gy, fz - .6], [x, ry - .2, fz + 1.5], .11))], std(0xdedfdf));

  // Stairs with row numbers and rails
  const wstairs = [], rowNums = [], rails = [];
  const M = (x, y, z) => new THREE.Matrix4().makeTranslation(x, y, z);
  for (let k = 0; k <= SECTORS; k++) {
    const x = (k - 4) * PITCH_X;
    for (let r = 1; r <= ROWS; r++) {
      const zf = rowZ(r) + .35;
      if (r > 1) wstairs.push(M(x, rowY(r) - .46 + .115, zf + .2));
      wstairs.push(M(x, rowY(r) - .1, zf - .41));
      rowNums.push({ n: r, x: x + (k === SECTORS ? -.35 : .35), y: rowY(r) - .1, z: zf + .012, tilt: 0 });
    }
    const rx = x - .5; let prev;
    for (let r = 2; r <= ROWS; r += 3) {
      const p = [rx, rowY(r) + .95, rowZ(r)];
      rails.push(tube([rx, rowY(r), rowZ(r)], p, .022)); if (prev) rails.push(tube(prev, p, .024)); prev = p;
    }
  }
  inst(new THREE.BoxGeometry(1.2, .24, .84), stairMat, wstairs, { cast: false });
  for (const y of [2.75, 3.1]) rails.push(tube([-49.5, y, -52.82], [49.5, y, -52.82], .03));
  range(-49.5, 49.5, 36, x => rails.push(tube([x, 2.3, -52.82], [x, 3.1, -52.82], .03)));
  add(rails, steel);

  // Exits
  for (const t of TUNNELS) {
    const x = sectorX(t.s) + ((t.c0 + t.c1) / 2 - 10.5) * .53, w = 2.6, y0 = rowY(t.r0), z0 = rowZ(t.r0) + .3, d = 3.2, h = 2.1;
    add(new THREE.PlaneGeometry(w - .3, h).translate(x, y0 + h / 2, z0 - .9), new THREE.MeshBasicMaterial({ color: 0x0c0d10 }), { cast: false });
    add([box(.18, h, d, x - w / 2, y0 + h / 2, z0 - d / 2), box(.18, h, d, x + w / 2, y0 + h / 2, z0 - d / 2), box(w + .18, .2, d - .7, x, y0 + h, z0 - d / 2 - .4)], light);
  }

  // Dugouts and the camera platform
  const canopy = [], bench = [];
  for (const x of [-15, 15]) {
    canopy.push(box(12, .12, 1.9, x, 2.05, -50.9, .1), box(12, 1.9, .1, x, 1, -51.8), box(.1, 1.9, 1.6, x - 6, 1, -51), box(.1, 1.9, 1.6, x + 6, 1, -51));
    for (let i = 0; i < 16; i++) bench.push(M(x - 5.2 + i * .69, 0, -51.2));
  }
  add(canopy, white); inst(simple, red, bench, { cast: false });
  add(box(4, 2.3, 2, 0, 1.15, -51.4), std(DARKRED));

  // West stand seats
  const N = seats.length, seatMat = new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: .42, clearcoat: .25, clearcoatRoughness: .4, side: THREE.DoubleSide });
  const seatMesh = new THREE.InstancedMesh(lowPower ? seatGeometry(4, 10) : seatGeometry(8, 16), seatMat, N);
  const proxy = new THREE.InstancedMesh(box(.532, .66, .6, 0, .53, 0), new THREE.MeshBasicMaterial(), N);
  seats.forEach((s, i) => { const m = M(s.x, s.y, s.z); seatMesh.setMatrixAt(i, m); proxy.setMatrixAt(i, m); });
  seatMesh.castShadow = seatMesh.receiveShadow = true; root.add(seatMesh);
  proxy.computeBoundingSphere();
  add(range(1, SECTORS, SECTORS - 1, s => null).flatMap((_, k) => range(1, ROWS, ROWS - 1, r => box(COLS * .53, .06, .06, sectorX(k + 1), rowY(r) + .3, rowZ(r) - .1))), std(0x3c3f44), { cast: false });

  const atlas = canvasTex(640, 384, (g, w, h) => {
    for (let i = 0; i < 20; i++) {
      const x = (i % 5) * 128, y = Math.floor(i / 5) * 96;
      g.fillStyle = '#25272b'; g.fillRect(x, y, 128, 96); g.fillStyle = '#fbfbf9'; g.fillRect(x + 6, y + 6, 116, 84);
      g.fillStyle = '#16171a'; g.font = '700 68px "Inter Variable", Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(i + 1, x + 64, y + 52);
    }
  });
  const plateMat = new THREE.MeshStandardMaterial({ map: atlas, roughness: .6, polygonOffset: true, polygonOffsetFactor: -1 });
  add(plates(seats.map(s => ({ n: s.c, x: s.x, y: s.y + .705, z: s.z - .198, tilt: -.19 })), .115, .086), plateMat, { cast: false });
  add(plates(rowNums, .2, .15), plateMat, { cast: false });

  const col = new THREE.Color();
  return { root, proxy, setSeatColor(i, hex) { seatMesh.setColorAt(i, col.set(hex)); seatMesh.instanceColor.needsUpdate = true; } };
}
