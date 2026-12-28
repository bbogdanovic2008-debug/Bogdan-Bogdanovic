import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// Everything around the stands. Metres, y up, pitch centre at the origin, +X = north.
// `always`  : floodlights, scoreboard, goals, corner flags, LED boards
// `seatOnly`: sky, ground, trees, skyline (the camera needs far >= 1100)

const CURVE_X = 42;              // centres of the bowl's semicircles
const HORIZON = 0xd3e3ee;        // haze colour, equal to the sky at the horizon
const FONT = (px) => `900 italic ${px}px "Sofia Sans Extra Condensed", "Arial Narrow", sans-serif`;

function rng(seed) {             // mulberry32
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function canvasTexture(w, h, draw) {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  draw(canvas.getContext('2d'), w, h);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

const box = (w, h, d, x = 0, y = 0, z = 0) => new THREE.BoxGeometry(w, h, d).translate(x, y, z);

/** Cylinder running from point a to point b. */
function rod(a, b, r0, r1 = r0, seg = 8) {
  const va = new THREE.Vector3(...a);
  const dir = new THREE.Vector3(...b).sub(va);
  const len = dir.length();
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
  return new THREE.CylinderGeometry(r1, r0, len, seg).translate(0, len / 2, 0).applyQuaternion(q).translate(va.x, va.y, va.z);
}

function merged(geos, material, name, castShadow = false) {
  const mesh = new THREE.Mesh(mergeGeometries(geos), material);
  geos.forEach((g) => g.dispose());
  mesh.name = name;
  mesh.castShadow = castShadow;
  return mesh;
}

/* ---------------------------------------------------------------- always */

function createFloodlights() {
  const group = new THREE.Group();
  group.name = 'floodlights';
  const COLS = 8, ROWS = 6, STEP = 0.92, HEAD_Y = 36;
  const steel = [], lampM = [];
  const W = COLS * STEP, H = ROWS * STEP;

  for (const [x, z] of [[62, -63], [-62, -63], [62, 63], [-62, 63]]) {
    const yaw = Math.atan2(-x, -z);
    // mast, footing and platform
    const mast = [
      rod([0, 0, 0], [0, 33.6, 0], 0.85, 0.42, 14),
      box(2.4, 0.5, 2.4, 0, 0.25, 0),
      box(4.6, 0.16, 2.0, 0, 32.4, 0),
      rod([-2.2, 33.4, 0.95], [2.2, 33.4, 0.95], 0.05),
      rod([-2.2, 33.4, -0.95], [2.2, 33.4, -0.95], 0.05),
      rod([0, 33, 0], [-2.4, HEAD_Y - 1.2, 0], 0.13),
      rod([0, 33, 0], [2.4, HEAD_Y - 1.2, 0], 0.13),
      rod([0, 33, 0], [0, HEAD_Y, -0.1], 0.2),
    ];
    for (const px of [-2.2, 0, 2.2]) for (const pz of [-0.95, 0.95]) mast.push(rod([px, 32.4, pz], [px, 33.4, pz], 0.05));
    steel.push(...mast.map((g) => g.rotateY(yaw).translate(x, 0, z)));

    // lamp frame: local +Z looks at the pitch centre
    const m = new THREE.Matrix4()
      .lookAt(new THREE.Vector3(), new THREE.Vector3(x, HEAD_Y, z), new THREE.Vector3(0, 1, 0))
      .setPosition(x, HEAD_Y, z);
    const frame = [];
    for (let r = 0; r <= ROWS; r++) frame.push(box(W + 0.14, 0.09, 0.14, 0, (r - ROWS / 2) * STEP, 0));
    for (let c = 0; c <= COLS; c++) frame.push(box(0.09, H + 0.14, 0.14, (c - COLS / 2) * STEP, 0, 0));
    frame.push(box(0.2, H, 0.2, -2.4, 0, -0.2), box(0.2, H, 0.2, 2.4, 0, -0.2));
    steel.push(...frame.map((g) => g.applyMatrix4(m)));

    for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
      lampM.push(m.clone().multiply(new THREE.Matrix4().makeTranslation((c - (COLS - 1) / 2) * STEP, (r - (ROWS - 1) / 2) * STEP, 0)));
    }
  }
  group.add(merged(steel.map((g) => (g.index ? g.toNonIndexed() : g)),
    new THREE.MeshStandardMaterial({ color: 0x8b939a, roughness: 0.55, metalness: 0.35 }), 'pylons', true));

  const housing = new THREE.InstancedMesh(
    new THREE.CylinderGeometry(0.38, 0.2, 0.34, 12).rotateX(Math.PI / 2),
    new THREE.MeshStandardMaterial({ color: 0x7c858d, roughness: 0.6, metalness: 0.3 }), lampM.length);
  const lamps = new THREE.InstancedMesh(
    new THREE.CircleGeometry(0.33, 14).translate(0, 0, 0.18),
    new THREE.MeshStandardMaterial({ color: 0xe9eff4, emissive: 0xf3f8ff, emissiveIntensity: 0.55, roughness: 0.3 }), lampM.length);
  lampM.forEach((m, i) => { housing.setMatrixAt(i, m); lamps.setMatrixAt(i, m); });
  housing.castShadow = true;
  housing.name = 'lampHousings';
  lamps.name = 'lampFaces';
  for (const im of [housing, lamps]) { im.computeBoundingSphere(); group.add(im); }
  return group;
}

function createScoreboard() {
  const group = new THREE.Group();
  group.name = 'scoreboard';
  const W = 11.5, H = 5.8, Y = 11.4;
  const draw = (ctx, w, h) => {
    ctx.fillStyle = '#10151d';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#f7f9fb';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = FONT(112);
    ctx.fillText('ВОЈВОДИНА', w / 2, h * 0.21);
    ctx.fillStyle = '#d5202f';
    ctx.fillRect(w * 0.3, h * 0.345, w * 0.4, 7);
    ctx.fillStyle = '#ffffff';
    ctx.font = FONT(300);
    ctx.fillText('0 : 0', w / 2, h * 0.69);
  };
  const tex = canvasTexture(1024, 512, draw);
  // redraw once the web font has arrived
  if (document.fonts?.load) {
    document.fonts.load(FONT(112), 'ВОЈВОДИНА 0:0').then((faces) => {
      if (!faces.length) return;
      draw(tex.image.getContext('2d'), 1024, 512);
      tex.needsUpdate = true;
    }).catch(() => {});
  }
  group.add(merged([
    box(W + 0.5, H + 0.5, 0.7, 0, Y, 0),
    box(0.5, Y + 1, 0.5, -3.4, (Y + 1) / 2, -0.55),
    box(0.5, Y + 1, 0.5, 3.4, (Y + 1) / 2, -0.55),
    box(7, 0.25, 0.25, 0, 5.5, -0.55),
  ], new THREE.MeshStandardMaterial({ color: 0x1b222c, roughness: 0.7 }), 'scoreboardBody', true));
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(W, H), new THREE.MeshStandardMaterial({
    color: 0x111111, roughness: 0.6, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 1,
  }));
  screen.position.set(0, Y, 0.37);
  screen.name = 'scoreboardScreen';
  group.add(screen);
  group.position.set(105.5, 0, -14);
  group.rotation.y = Math.atan2(-105.5, 14);
  return group;
}

function createGoalsAndFlags() {
  const group = new THREE.Group();
  group.name = 'goals';
  const HW = 3.66, GH = 2.44, R = 0.06, TOP = 0.9, DEPTH = 2, CELL = 0.24;
  const frame = [], net = [];

  // quad a-b-c-d; UVs count net cells
  const quad = (a, b, c, d, u, v) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([...a, ...b, ...c, ...a, ...c, ...d], 3));
    const U = u / CELL, V = v / CELL;
    g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, U, 0, U, V, 0, 0, U, V, 0, V], 2));
    g.computeVertexNormals();
    return g;
  };
  for (const s of [-1, 1]) {
    const p = (dx, y, z) => [s * (52.5 + R + dx), y, z];
    frame.push(rod(p(0, 0, -HW - R), p(0, GH + R, -HW - R), R, R, 10), rod(p(0, 0, HW + R), p(0, GH + R, HW + R), R, R, 10),
      rod(p(0, GH + R, -HW - 2 * R), p(0, GH + R, HW + 2 * R), R, R, 10));
    for (const z of [-HW - R, HW + R]) {
      frame.push(rod(p(0, GH + R, z), p(TOP, GH + R, z), 0.03), rod(p(TOP, GH + R, z), p(DEPTH, 0.03, z), 0.03), rod(p(0, 0.03, z), p(DEPTH, 0.03, z), 0.03));
      net.push(quad(p(0, 0, z), p(DEPTH, 0, z), p(TOP, GH, z), p(0, GH, z), 1.6, GH));
    }
    frame.push(rod(p(DEPTH, 0.03, -HW), p(DEPTH, 0.03, HW), 0.03));
    net.push(quad(p(0, GH, -HW), p(0, GH, HW), p(TOP, GH, HW), p(TOP, GH, -HW), HW * 2, TOP),
      quad(p(DEPTH, 0, -HW), p(DEPTH, 0, HW), p(TOP, GH, HW), p(TOP, GH, -HW), HW * 2, 2.68));
  }
  group.add(merged(frame, new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.4 }), 'goalFrames', true));

  const netTex = canvasTexture(64, 64, (ctx) => {
    ctx.clearRect(0, 0, 64, 64);
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, 64, 7);
    ctx.fillRect(0, 0, 7, 64);
  });
  netTex.wrapS = netTex.wrapT = THREE.RepeatWrapping;
  group.add(merged(net, new THREE.MeshLambertMaterial({
    color: 0xffffff, map: netTex, transparent: true, opacity: 0.75, side: THREE.DoubleSide, depthWrite: false,
  }), 'goalNets'));

  const poles = [], cloth = [];
  for (const x of [-52.5, 52.5]) for (const z of [-34, 34]) {
    poles.push(rod([x, 0, z], [x, 1.55, z], 0.025, 0.025, 6));
    const g = new THREE.BufferGeometry();
    const d = -Math.sign(x) * 0.48;
    g.setAttribute('position', new THREE.Float32BufferAttribute([x, 1.53, z, x + d, 1.36, z + 0.1, x, 1.16, z], 3));
    g.computeVertexNormals();
    cloth.push(g);
  }
  group.add(merged(poles, new THREE.MeshLambertMaterial({ color: 0xf4f4f0 }), 'cornerPoles'));
  group.add(merged(cloth, new THREE.MeshLambertMaterial({ color: 0xd9192b, side: THREE.DoubleSide }), 'cornerFlags'));
  return group;
}

function createBoards() {
  const group = new THREE.Group();
  group.name = 'ledBoards';
  const H = 0.9, T = 0.14;
  // closed ring; the cut corners keep it within 37.3 m of (±42, 0)
  const ring = [[50.4, -36.2], [55.9, -34.2], [55.9, 34.2], [50.4, 36.2], [-50.4, 36.2], [-55.9, 34.2], [-55.9, -34.2], [-50.4, -36.2]];
  const body = [], trim = [];
  ring.forEach(([ax, az], i) => {
    const [bx, bz] = ring[(i + 1) % ring.length];
    const len = Math.hypot(bx - ax, bz - az);
    const place = (g) => g.rotateY(-Math.atan2(bz - az, bx - ax)).translate((ax + bx) / 2, 0, (az + bz) / 2);
    body.push(place(box(len + 0.06, H, T, 0, H / 2 + 0.04, 0)));
    trim.push(place(box(len + 0.06, 0.035, T + 0.03, 0, H + 0.05, 0)));
    const n = Math.max(1, Math.round(len / 4));
    for (let k = 0; k <= n; k++) trim.push(place(box(0.05, H, T + 0.03, (k / n - 0.5) * len, H / 2 + 0.04, 0)));
  });
  group.add(merged(body, new THREE.MeshStandardMaterial({ color: 0x222c40, roughness: 0.5, metalness: 0.1 }), 'boardPanels'));
  group.add(merged(trim, new THREE.MeshStandardMaterial({ color: 0x4b586e, roughness: 0.6 }), 'boardSeams'));
  return group;
}

/* -------------------------------------------------------------- seatOnly */

function createSky() {
  const material = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false, toneMapped: false,
    uniforms: {
      zenith: { value: new THREE.Color(0x5d9fdb) },
      middle: { value: new THREE.Color(0x9fcaec) },
      horizon: { value: new THREE.Color(HORIZON) },
    },
    vertexShader: /* glsl */`
      varying vec3 vDir;
      void main() {
        vDir = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: /* glsl */`
      varying vec3 vDir;
      uniform vec3 zenith, middle, horizon;
      float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
      float noise(vec2 p) {
        vec2 i = floor(p), f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
      }
      float fbm(vec2 p) {
        float a = 0.5, s = 0.0;
        for (int i = 0; i < 5; i++) { s += a * noise(p); p = mat2(1.6, 1.2, -1.2, 1.6) * p + 7.3; a *= 0.5; }
        return s;
      }
      void main() {
        vec3 d = normalize(vDir);
        float h = max(d.y, 0.0);
        vec3 col = mix(horizon, middle, smoothstep(0.0, 0.26, h));
        col = mix(col, zenith, smoothstep(0.18, 0.85, h));
        vec2 p = d.xz / (h + 0.14);                 // flat cloud deck, compressed near the horizon
        vec2 q = p * vec2(0.8, 1.15) + 11.0;
        q += 0.7 * fbm(p * 0.8 + 3.0);
        float c = smoothstep(0.46, 0.82, fbm(q)) * (0.65 + 0.35 * fbm(q * 4.0));
        c *= smoothstep(0.03, 0.2, h) * 0.75;
        col = mix(col, vec3(0.95, 0.97, 0.99), c);
        gl_FragColor = vec4(col, 1.0);
        #include <colorspace_fragment>
      }`,
  });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(900, 32, 20), material);
  sky.name = 'sky';
  sky.renderOrder = 1;           // after the opaque scene, so hidden pixels are never shaded
  sky.frustumCulled = false;
  return sky;
}

function createGround() {
  // rings that follow the bowl outline, so nothing lies under the pitch or the track
  const rings = [[60.5, 0x8d938c], [68, 0x8b9488], [82, 0x7f9272], [150, 0x829779], [300, 0xa0b3a6], [560, 0xc0d1d6], [840, HORIZON]];
  const SEG = 96, pos = [], col = [], idx = [], c = new THREE.Color();
  rings.forEach(([r, hex], ri) => {
    c.set(hex);
    for (let i = 0; i <= SEG; i++) {
      const a = ((i + 0.5) / SEG) * Math.PI * 2;
      pos.push(Math.cos(a) * r + Math.sign(Math.cos(a)) * CURVE_X, 0, Math.sin(a) * r);
      col.push(c.r, c.g, c.b);
      if (ri && i < SEG) {
        const o = ri * (SEG + 1) + i, p = o - SEG - 1;
        idx.push(p, p + 1, o, p + 1, o + 1, o);
      }
    }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  const mesh = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ vertexColors: true, fog: false }));
  mesh.position.y = -0.1;
  mesh.receiveShadow = true;
  mesh.name = 'ground';
  return mesh;
}

/** Lambert material with aerial haze baked in: albedo fades out while the haze colour glows in. */
function hazed(haze, extra) {
  return new THREE.MeshLambertMaterial({
    color: new THREE.Color().setScalar(1 - haze), emissive: HORIZON, emissiveIntensity: haze,
    fog: false, toneMapped: false, ...extra,
  });
}

function createTrees() {
  const rand = rng(1924);
  const group = new THREE.Group();
  group.name = 'trees';
  const geo = new THREE.IcosahedronGeometry(1, 1);
  const p = geo.attributes.position, n = geo.attributes.normal, v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {   // lumpy, smoothly shaded
    v.fromBufferAttribute(p, i).normalize();
    n.setXYZ(i, v.x, v.y, v.z);
    v.multiplyScalar(1 + 0.1 * Math.sin(v.x * 5 + 1) * Math.cos(v.z * 4 + v.y * 3));
    p.setXYZ(i, v.x, v.y, v.z);
  }
  const tones = [0x6f8a5c, 0x7d9466, 0x64805a, 0x8a9d70, 0x758c69].map((h) => new THREE.Color(h));
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), c = new THREE.Color();
  const up = new THREE.Vector3(0, 1, 0);

  for (const [count, r0, r1, haze] of [[170, 114, 140, 0.2], [210, 145, 178, 0.34], [230, 184, 218, 0.48]]) {
    const im = new THREE.InstancedMesh(geo, hazed(haze), count * 2);
    for (let i = 0; i < count; i++) {
      const a = ((i + rand() * 0.9) / count) * Math.PI * 2;
      const r = r0 + rand() * (r1 - r0) + Math.abs(Math.cos(a)) * 14;   // clears the longer X axis
      const h = 8 + rand() * 4.5 + (r0 - 114) * 0.035 + (rand() < 0.12 ? 2.5 : 0);
      const w = 3.6 + rand() * 2.4;
      const x = Math.cos(a) * r, z = Math.sin(a) * r;
      c.copy(tones[Math.floor(rand() * tones.length)]).multiplyScalar(0.88 + rand() * 0.24);
      for (let k = 0; k < 2; k++) {      // crown plus a lower side blob
        const f = k ? 0.72 : 1;
        const off = k ? w * 0.85 : 0, b = rand() * 6.28;
        v.set(x + Math.cos(b) * off, h * f * 0.5, z + Math.sin(b) * off);
        s.set(w * (k ? 0.85 : 1), h * f * 0.52, w * (k ? 0.85 : 1));
        im.setMatrixAt(i * 2 + k, m.compose(v, q.setFromAxisAngle(up, rand() * 6.28), s));
        im.setColorAt(i * 2 + k, c);
      }
    }
    im.computeBoundingSphere();
    group.add(im);
  }
  return group;
}

function createSkyline() {
  const rand = rng(2100);
  const group = new THREE.Group();
  group.name = 'skyline';
  const CW = 3.4, CH = 3;            // one window bay by one floor
  const facade = canvasTexture(64, 64, (ctx) => {
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, 64, 64);
    ctx.fillStyle = '#a9b7c4';
    ctx.fillRect(12, 16, 40, 30);
    ctx.fillStyle = '#dde4ea';
    ctx.fillRect(0, 60, 64, 4);
  });
  facade.wrapS = facade.wrapT = THREE.RepeatWrapping;
  const tones = [0x93a3b1, 0xa3b0ba, 0x8797a8, 0xb0b8bd, 0x9aabb9].map((h) => new THREE.Color(h));
  const c = new THREE.Color();

  const block = (w, h, d, x, y, z, yaw, color) => {
    const g = box(w, h, d, 0, h / 2 + y, 0);
    const uv = g.attributes.uv, nx = g.attributes.normal;
    for (let i = 0; i < uv.count; i++) {
      if (Math.abs(nx.getY(i)) > 0.5) { uv.setXY(i, 0.02, 0.5); continue; }   // plain roof
      const span = Math.abs(nx.getX(i)) > 0.5 ? d : w;
      uv.setXY(i, uv.getX(i) * Math.round(span / CW), uv.getY(i) * Math.max(1, Math.round(h / CH)));
    }
    const col = new Float32Array(uv.count * 3);
    for (let i = 0; i < uv.count; i++) color.toArray(col, i * 3);
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    return g.rotateY(yaw).translate(x, 0, z);
  };

  // [low buildings, towers, radius from, to, haze, tower height from, to]
  for (const [low, towers, r0, r1, haze, t0, t1] of [
    [80, 15, 300, 360, 0.42, 36, 52],
    [110, 20, 410, 470, 0.6, 42, 68],
    [130, 24, 520, 600, 0.75, 50, 86],
  ]) {
    const geos = [];
    for (let i = 0; i < low + towers; i++) {
      const tower = i >= low;
      const n = tower ? towers : low, k = tower ? i - low : i;
      const a = ((k + 0.15 + rand() * 0.7) / n) * Math.PI * 2;
      const r = r0 + rand() * (r1 - r0);
      const h = tower ? t0 + rand() * (t1 - t0) : 13 + rand() * 13 + (r0 - 300) * 0.05;
      const w = tower ? 14 + rand() * 9 : 20 + rand() * 26;
      const d = tower ? 13 + rand() * 5 : 12 + rand() * 5;
      const yaw = Math.PI / 2 - a + (rand() - 0.5) * 0.9;
      const x = Math.cos(a) * r, z = Math.sin(a) * r;
      c.copy(tones[Math.floor(rand() * tones.length)]).multiplyScalar(0.9 + rand() * 0.2);
      geos.push(block(w, h, d, x, 0, z, yaw, c));
      if (tower) geos.push(block(w * 0.4, 3.5, d * 0.5, x, h, z, yaw, c));   // lift house
    }
    group.add(merged(geos, hazed(haze, { map: facade, vertexColors: true }), 'skylineLayer'));
  }
  return group;
}

export function createSurroundings() {
  const always = new THREE.Group();
  always.name = 'surroundingsAlways';
  always.add(createFloodlights(), createScoreboard(), createGoalsAndFlags(), createBoards());

  const seatOnly = new THREE.Group();
  seatOnly.name = 'surroundingsSeatOnly';
  seatOnly.add(createSky(), createGround(), createTrees(), createSkyline());
  return { always, seatOnly };
}
