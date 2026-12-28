import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// The real neighbourhood of the Karadjordje stadium in Novi Sad, by day and at dusk.
// Metres, y up, pitch centre at the origin, +X = north, -Z = west.
// The stadium itself (and the ground up to offset radius 74) is drawn elsewhere.
//
// The ground layers never write depth and are drawn first, so nothing can z-fight
// with them; the sky sits on the far plane, whatever the camera's `far` is.

const CURVE_X = 42;              // centres of the bowl's semicircles
const TAU = Math.PI * 2;
const DISPLAY = (px) => `600 ${px}px Naslov, sans-serif`;
const TEXT = (px) => `700 ${px}px Onest, "Onest Variable", sans-serif`;

/* --------------------------------------------------------------- shared */

const atmosphere = { uDusk: { value: 0 } };

// Horizon colour by direction, shared by the sky and by the haze on every material.
const HORIZON_GLSL = /* glsl */`
  uniform float uDusk;
  vec3 lin(vec3 c) { return pow(c, vec3(2.2)); }
  float westness(vec3 d) { return clamp(0.5 - 0.5 * d.z / max(length(d.xz), 1e-4), 0.0, 1.0); }
  vec3 horizonColor(vec3 d) {
    vec3 dusk = mix(lin(vec3(0.40, 0.29, 0.42)), lin(vec3(0.98, 0.63, 0.36)), pow(westness(d), 2.2));
    return mix(lin(vec3(0.80, 0.885, 0.94)), dusk, uDusk);
  }`;

/** Adds aerial haze, applied after tone mapping so that it meets the sky exactly. */
function addHaze(shader) {
  shader.uniforms.uDusk = atmosphere.uDusk;
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', `#include <common>\n${HORIZON_GLSL}`)
    .replace('#include <colorspace_fragment>', /* glsl */`{
      vec3 hzDir = (vec4(-vViewPosition, 0.0) * viewMatrix).xyz;
      float hz = 1.0 - exp(-pow(length(vViewPosition) / 1000.0, 2.1));
      // looking down into the city the dusk haze is darker and cooler than the sky
      float down = smoothstep(0.0, 0.3, -hzDir.y / length(vViewPosition));
      vec3 hzColor = mix(horizonColor(hzDir), mix(horizonColor(hzDir) * 0.62, lin(vec3(0.33, 0.23, 0.33)), down * 0.8), uDusk);
      gl_FragColor.rgb = mix(gl_FragColor.rgb, hzColor, hz);
    }
    #include <colorspace_fragment>`);
}
const hazy = (material) => { material.fog = false; material.onBeforeCompile = addHaze; return material; };
const lambert = (p) => hazy(new THREE.MeshLambertMaterial(p));
const standard = (p) => hazy(new THREE.MeshStandardMaterial(p));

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


/** Runs `redraw` when the web fonts named in `fonts` have arrived. */
function whenFonts(fonts, redraw) {
  if (!document.fonts?.load) return;
  Promise.all(fonts.map((f) => document.fonts.load(f, 'ВОЈВОДИНА 0:0'))).then(() => document.fonts.ready).then(redraw).catch(() => {});
}

/** Collects quads into one vertex-coloured geometry, in a movable local frame. */
class Builder {
  constructor() { this.p = []; this.n = []; this.t = []; this.c = []; this.at(0, 0, 0); }

  at(x, z, yaw = 0, y = 0) {
    Object.assign(this, { ox: x, oy: y, oz: z, cs: Math.cos(yaw), sn: Math.sin(yaw) });
    return this;
  }

  /** a b c d counter-clockwise seen from outside; d === null makes a triangle. */
  quad(a, b, c, d, color, uv = [0, 0, 1, 1]) {
    const w = ([x, y, z]) => [this.ox + x * this.cs + z * this.sn, this.oy + y, this.oz - x * this.sn + z * this.cs];
    const A = w(a), B = w(b), C = w(c), D = d && w(d);
    const u = B.map((v, i) => v - A[i]), v = C.map((q, i) => q - A[i]);
    const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    const l = Math.hypot(...n) || 1;
    const [u0, v0, u1, v1] = uv;
    const put = (P, s, t) => {
      this.p.push(...P); this.n.push(n[0] / l, n[1] / l, n[2] / l); this.t.push(s, t); this.c.push(color.r, color.g, color.b);
    };
    put(A, u0, v0); put(B, u1, v0); put(C, d ? u1 : (u0 + u1) / 2, v1);
    if (D) { put(A, u0, v0); put(C, u1, v1); put(D, u0, v1); }
  }

  /** Vertical sides of a box; uvFor(width) gives the UV rectangle of a side. */
  sides(w, h, d, x, y, z, color, uvFor = () => undefined) {
    const X = w / 2, Z = d / 2, y1 = y + h;
    this.quad([x - X, y, z + Z], [x + X, y, z + Z], [x + X, y1, z + Z], [x - X, y1, z + Z], color, uvFor(w));
    this.quad([x + X, y, z - Z], [x - X, y, z - Z], [x - X, y1, z - Z], [x + X, y1, z - Z], color, uvFor(w));
    this.quad([x + X, y, z + Z], [x + X, y, z - Z], [x + X, y1, z - Z], [x + X, y1, z + Z], color, uvFor(d));
    this.quad([x - X, y, z - Z], [x - X, y, z + Z], [x - X, y1, z + Z], [x - X, y1, z - Z], color, uvFor(d));
  }

  top(w, d, x, y, z, color, uv) {
    const X = w / 2, Z = d / 2;
    this.quad([x - X, y, z + Z], [x + X, y, z + Z], [x + X, y, z - Z], [x - X, y, z - Z], color, uv);
  }

  box(w, h, d, x, y, z, color) {
    this.sides(w, h, d, x, y, z, color);
    this.top(w, d, x, y + h, z, color);
  }

  /** Pitched roof with its ridge along local x; `hip` pulls the ridge ends in. */
  roof(w, d, y, rise, color, { hip = 0, x = 0, z = 0, gable = color } = {}) {
    const X = w / 2, Z = d / 2, R = X - hip, U = w / 1.6, V = Math.hypot(Z, rise) / 1.6;
    this.quad([x - X, y, z + Z], [x + X, y, z + Z], [x + R, y + rise, z], [x - R, y + rise, z], color, [0, 0, U, V]);
    this.quad([x + X, y, z - Z], [x - X, y, z - Z], [x - R, y + rise, z], [x + R, y + rise, z], color, [0, 0, U, V]);
    const end = hip ? color : gable, uv = hip ? [0, 0, d / 1.6, V] : [0.5, 0.5, 0.5, 0.5];
    this.quad([x + X, y, z + Z], [x + X, y, z - Z], [x + R, y + rise, z], null, end, uv);
    this.quad([x - X, y, z - Z], [x - X, y, z + Z], [x - R, y + rise, z], null, end, uv);
  }

  mesh(material, name, castShadow = false) {
    const g = new THREE.BufferGeometry();
    for (const [key, arr, size] of [['position', this.p, 3], ['normal', this.n, 3], ['uv', this.t, 2], ['color', this.c, 3]]) {
      g.setAttribute(key, new THREE.Float32BufferAttribute(arr, size));
    }
    const mesh = new THREE.Mesh(g, material);
    mesh.name = name;
    mesh.castShadow = castShadow;
    mesh.receiveShadow = true;
    return mesh;
  }
}

const hex = (list) => list.map((h) => new THREE.Color(h));
const PAINT = {
  plaster: hex([0xcdb68d, 0xc2a883, 0xb9a88c, 0xd3c29e, 0xb79f7c, 0xc9b9a0]),
  city: hex([0xd8d0c2, 0xc9b99c, 0xbfb6aa, 0xe0dcd3, 0xcbb7a4, 0xb8b4ae]),
  tile: hex([0xa8513a, 0xb45d42, 0x97463a, 0xb0503f, 0x8f4a38]),
  grey: hex([0x8b8a86, 0x787a7b, 0x9b9994, 0x84786f]),
};
const pick = (rand, list) => list[Math.floor(rand() * list.length)];

/* ------------------------------------------------------------- textures */

const BAYS = 8, FLOORS = 5;

/** Facade sheet of 8 bays x 5 floors, near white so vertex colours tint it, plus its lit windows. */
function facadeTextures(kind, seed) {
  const C = 128, W = BAYS * C, H = FLOORS * C;
  const rand = rng(seed), lit = [];
  const map = canvasTexture(W, H, (g) => {
    g.fillStyle = '#f4f1ea';
    g.fillRect(0, 0, W, H);
    for (let i = 0; i < 260; i++) {     // weathered plaster
      g.fillStyle = `rgba(${rand() < 0.6 ? '90,76,60' : '255,255,255'},${0.02 + rand() * 0.045})`;
      g.fillRect(rand() * W, rand() * H, 6 + rand() * 70, 20 + rand() * 130);
    }
    for (let f = 0; f < FLOORS; f++) {
      const y = f * C;
      g.fillStyle = 'rgba(70,58,46,0.22)';
      g.fillRect(0, y + C - 4, W, 4);
      if (kind === 'modern') { g.fillStyle = 'rgba(255,255,255,0.75)'; g.fillRect(0, y + 92, W, 32); }
      for (let b = 0; b < BAYS; b++) {
        const x = b * C, stair = kind === 'old' && b === 3;
        const big = kind === 'modern' ? b % 4 !== 1 : b === 1 || b === 5;
        const w = stair ? 34 : big ? 84 : 54, h = stair ? 108 : 62;
        const wx = x + (C - w) / 2, wy = y + (stair ? 8 : 26);
        g.fillStyle = 'rgba(50,40,32,0.35)';
        g.fillRect(wx - 5, wy - 3, w + 12, h + 10);
        g.fillStyle = stair ? '#6a6c6c' : '#ebe8e0';
        g.fillRect(wx - 5, wy - 5, w + 10, h + 10);
        const glass = g.createLinearGradient(0, wy, 0, wy + h);
        glass.addColorStop(0, '#2b3138');
        glass.addColorStop(1, '#56636e');
        g.fillStyle = glass;
        g.fillRect(wx, wy, w, h);
        const r = rand();
        if (!stair && r < 0.4) {        // blinds and curtains
          g.fillStyle = r < 0.2 ? '#d9d2c2' : '#a99a82';
          g.fillRect(wx, wy, w, h * (0.25 + rand() * 0.6));
        }
        g.fillStyle = stair ? '#7d7f7e' : '#ebe8e0';
        const panes = stair ? 2 : big ? 3 : 2;
        for (let p = 1; p < panes; p++) g.fillRect(wx + (w * p) / panes - 2, wy, 4, h);
        if (stair) for (let k = 1; k < 5; k++) g.fillRect(wx, wy + (h * k) / 5, w, 3);
        else { g.fillStyle = '#c9c2b4'; g.fillRect(wx - 8, wy + h + 4, w + 16, 5); }
        if (!stair && rand() < 0.14) { g.fillStyle = '#e4e4e0'; g.fillRect(wx + w + 9, wy + 34, 20, 15); }  // AC unit
        if (rand() < (stair ? 0.6 : 0.42)) lit.push([wx, wy, w, h, panes, rand()]);
      }
    }
  });
  const glow = canvasTexture(W / 2, H / 2, (g) => {
    g.scale(0.5, 0.5);
    g.fillStyle = '#000';
    g.fillRect(0, 0, W, H);
    for (const [x, y, w, h, panes, r] of lit) {
      g.fillStyle = r < 0.62 ? '#ffc070' : r < 0.85 ? '#ffd9a0' : r < 0.94 ? '#cfdcff' : '#b8794a';
      g.globalAlpha = 0.45 + ((r * 37) % 1) * 0.55;
      g.fillRect(x, y, w, h);
      g.globalAlpha = 1;
      g.fillStyle = '#1a1008';
      for (let p = 1; p < panes; p++) g.fillRect(x + (w * p) / panes - 2, y, 4, h);
    }
  });
  for (const t of [map, glow]) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return { map, glow };
}

function facadeMaterial(kind, seed) {
  const { map, glow } = facadeTextures(kind, seed);
  return lambert({ vertexColors: true, map, emissive: 0xffffff, emissiveMap: glow, emissiveIntensity: 0 });
}

function roofTexture() {
  const tex = canvasTexture(128, 128, (g) => {
    const rand = rng(5);
    g.fillStyle = '#fff';
    g.fillRect(0, 0, 128, 128);
    for (let r = 0; r < 4; r++) for (let c = 0; c < 8; c++) {
      const v = 205 + Math.floor(rand() * 50);
      g.fillStyle = `rgb(${v},${v},${v})`;
      g.fillRect(c * 16, r * 32, 15, 29);
    }
    g.fillStyle = 'rgba(60,40,35,.35)';
    for (let r = 0; r < 4; r++) g.fillRect(0, r * 32 + 29, 128, 3);
  });
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

function glowTexture() {
  return canvasTexture(128, 128, (g) => {
    const r = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    r.addColorStop(0, 'rgba(255,255,255,1)');
    r.addColorStop(0.12, 'rgba(255,255,255,.55)');
    r.addColorStop(0.4, 'rgba(255,255,255,.13)');
    r.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = r;
    g.fillRect(0, 0, 128, 128);
  });
}

/* -------------------------------------------------- stadium furniture */

function createFloodlights(modes) {
  const group = new THREE.Group();
  group.name = 'floodlights';
  const COLS = 6, ROWS = 9, SX = 1.25, SY = 0.98, HEAD_Y = 46;
  const W = COLS * SX, H = ROWS * SY;
  const steel = [], lampM = [], beams = [];
  const glowMat = new THREE.SpriteMaterial({
    map: glowTexture(), color: 0xeaf0ff, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, fog: false,
  });
  const glows = [];
  for (const [x, z] of [[70, -70], [-70, -70], [70, 70], [-70, 70]]) {
    const yaw = Math.atan2(-x, -z);
    const mast = [
      rod([0, 0, 0], [0, 43, 0], 0.72, 0.34, 14), box(2.6, 0.7, 2.6, 0, 0.3, 0),
      box(5.6, 0.14, 1.7, 0, HEAD_Y - H / 2 - 0.5, 0.1),
      rod([-2.8, HEAD_Y - H / 2 + 0.6, 0.95], [2.8, HEAD_Y - H / 2 + 0.6, 0.95], 0.04),
      rod([0, 40, 0], [-2.6, HEAD_Y - 2, -0.2], 0.12), rod([0, 40, 0], [2.6, HEAD_Y - 2, -0.2], 0.12), rod([0, 42, 0], [0, HEAD_Y + 3, -0.4], 0.24),
    ];
    steel.push(...mast.map((g) => g.rotateY(yaw).translate(x, 0, z)));
    const head = new THREE.Vector3(x, HEAD_Y, z);
    const m = new THREE.Matrix4().lookAt(new THREE.Vector3(), new THREE.Vector3(x, HEAD_Y * 0.75, z), new THREE.Vector3(0, 1, 0)).setPosition(head);
    const frame = [];
    for (let r = 0; r <= ROWS; r++) frame.push(box(W + 0.12, 0.08, 0.12, 0, (r - ROWS / 2) * SY, 0));
    for (let c = 0; c <= COLS; c += 2) frame.push(box(0.12, H + 0.12, 0.2, (c - COLS / 2) * SX, 0, -0.12));
    steel.push(...frame.map((g) => g.applyMatrix4(m)));
    for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
      lampM.push(m.clone().multiply(new THREE.Matrix4().makeTranslation((c - (COLS - 1) / 2) * SX, (r - (ROWS - 1) / 2) * SY, 0.1)));
    }
    const glow = new THREE.Sprite(glowMat);
    glow.position.copy(head).multiplyScalar(0.985);
    glow.scale.setScalar(30);
    glows.push(glow);
    group.add(glow);
    // light shaft: a truncated cone from the rack towards the middle of the pitch
    const end = new THREE.Vector3(x * 0.22, 0, z * 0.18), len = end.distanceTo(head);
    beams.push(new THREE.CylinderGeometry(4, 26, len, 40, 1, true).translate(0, -len / 2, 0)
      .applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, -1, 0), end.clone().sub(head).normalize()))
      .translate(head.x, head.y, head.z));
  }
  group.add(merged(steel.map((g) => (g.index ? g.toNonIndexed() : g)), standard({ color: 0x99a0a5, roughness: 0.55, metalness: 0.3 }), 'pylons', true));

  const housing = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.42, 0.2, 0.42, 10).rotateX(Math.PI / 2), standard({ color: 0x4c5157, roughness: 0.6, metalness: 0.3 }), lampM.length);
  const faceMat = new THREE.MeshBasicMaterial({ toneMapped: false, fog: false });
  const faces = new THREE.InstancedMesh(new THREE.CircleGeometry(0.38, 14).translate(0, 0, 0.22), faceMat, lampM.length);
  lampM.forEach((m, i) => { housing.setMatrixAt(i, m); faces.setMatrixAt(i, m); });
  housing.castShadow = true;
  housing.name = 'lampHousings';
  faces.name = 'lampFaces';
  for (const im of [housing, faces]) { im.computeBoundingSphere(); group.add(im); }

  const beam = merged(beams, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, toneMapped: false, fog: false,
    vertexShader: `varying vec3 vN, vV; varying float vA;
      void main() { vec4 mv = modelViewMatrix * vec4(position, 1.0); vN = normalMatrix * normal; vV = -mv.xyz; vA = uv.y; gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `varying vec3 vN, vV; varying float vA;
      void main() {
        float f = abs(dot(normalize(vN), normalize(vV)));
        gl_FragColor = vec4(vec3(0.8, 0.86, 1.0), f * f * f * vA * vA * 0.05);
      }`,
  }), 'lightShafts');
  group.add(beam);
  modes.push((dusk) => {
    faceMat.color.setRGB(...(dusk ? [3.2, 3.2, 3] : [0.8, 0.85, 0.88]));
    beam.visible = dusk;
    glows.forEach((g) => { g.visible = dusk; });
  });
  return group;
}

function createScoreboard(modes) {
  const group = new THREE.Group();
  group.name = 'scoreboard';
  const W = 13, H = 7.2, Y = 13;
  const draw = (ctx, w, h) => {
    ctx.fillStyle = '#0c0f15';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = 'rgba(214,178,94,.55)';
    ctx.lineWidth = 3;
    ctx.strokeRect(26, 26, w - 52, h - 52);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#ffffff';
    ctx.font = DISPLAY(142);
    ctx.fillText('ВОЈВОДИНА', w / 2, h * 0.25, w - 110);
    ctx.fillStyle = '#fff';
    ctx.font = TEXT(236);
    ctx.fillText('0 : 0', w / 2, h * 0.65);
  };
  const tex = canvasTexture(1024, 568, draw);
  whenFonts([DISPLAY(100), TEXT(100)], () => { draw(tex.image.getContext('2d'), 1024, 568); tex.needsUpdate = true; });
  const struts = [box(W + 0.6, H + 0.6, 0.8, 0, Y, 0)];
  for (const x of [-4.2, 0, 4.2]) struts.push(box(0.4, Y + 2, 0.4, x, (Y + 2) / 2, -0.7));
  for (const y of [5, 8.4]) struts.push(box(8.8, 0.22, 0.22, 0, y, -0.7));
  group.add(merged(struts, standard({ color: 0x1b2027, roughness: 0.7 }), 'scoreboardBody', true));
  const mat = standard({ color: 0x0c0d10, roughness: 0.6, emissive: 0xffffff, emissiveMap: tex });
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(W, H), mat);
  screen.position.set(0, Y, 0.42);
  screen.name = 'scoreboardScreen';
  group.add(screen);
  group.position.set(-88, 0, 44);
  group.rotation.y = Math.atan2(88, -44);
  modes.push((dusk) => { mat.emissiveIntensity = dusk ? 1.15 : 0.85; });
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
  group.add(merged(frame, standard({ color: 0xffffff, roughness: 0.4 }), 'goalFrames', true));

  const netTex = canvasTexture(64, 64, (ctx) => {
    ctx.clearRect(0, 0, 64, 64);
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, 64, 7);
    ctx.fillRect(0, 0, 7, 64);
  });
  netTex.wrapS = netTex.wrapT = THREE.RepeatWrapping;
  group.add(merged(net, lambert({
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
  group.add(merged(poles, lambert({ color: 0xf4f4f0 }), 'cornerPoles'));
  group.add(merged(cloth, lambert({ color: 0xd9192b, side: THREE.DoubleSide }), 'cornerFlags'));
  return group;
}


function createBoards(modes) {
  const group = new THREE.Group();
  group.name = 'ledBoards';
  const H = 0.95, T = 0.14, PANEL = 16;
  const draw = (g, w, h) => {
    const bg = g.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, '#c4152a');
    bg.addColorStop(1, '#9d0d20');
    g.fillStyle = bg;
    g.fillRect(0, 0, w, h);
    g.textBaseline = 'middle';
    g.textAlign = 'center';
    g.font = TEXT(62);
    [['ФК ВОЈВОДИНА', '#fff', 0.24], ['НОВИ САД', '#ffffff', 0.63], ['1914', '#fff', 0.88]].forEach(([t, c, x]) => {
      g.fillStyle = c;
      g.fillText(t, w * x, h * 0.53);
    });
    g.fillStyle = '#ffffff';
    for (const x of [0.455, 0.795, 0.985]) { g.beginPath(); g.arc(w * x, h / 2, 7, 0, TAU); g.fill(); }
  };
  const tex = canvasTexture(2048, 122, draw);
  tex.wrapS = THREE.RepeatWrapping;
  whenFonts([TEXT(62)], () => { draw(tex.image.getContext('2d'), 2048, 122); tex.needsUpdate = true; });

  // closed ring; the cut corners keep it within 37.3 m of (±42, 0)
  const ring = [[50.4, -36.2], [55.9, -34.2], [55.9, 34.2], [50.4, 36.2], [-50.4, 36.2], [-55.9, 34.2], [-55.9, -34.2], [-50.4, -36.2]];
  const face = new Builder(), trim = new Builder(), white = new THREE.Color(1, 1, 1);
  const edge = new THREE.Color(0x3a0d14), dark = new THREE.Color(0x1d2026);
  ring.forEach(([ax, az], i) => {
    const [bx, bz] = ring[(i + 1) % ring.length];
    const len = Math.hypot(bx - ax, bz - az), n = len / PANEL;
    const b = face.at((ax + bx) / 2, (az + bz) / 2, -Math.atan2(bz - az, bx - ax));
    const X = len / 2 + 0.03, Z = T / 2, y1 = 0.04 + H, u = n < 1 ? [0.5, 0, 0.5, 1] : [-n / 2, 0, n / 2, 1];
    b.quad([-X, 0.04, Z], [X, 0.04, Z], [X, y1, Z], [-X, y1, Z], white, u);
    b.quad([X, 0.04, -Z], [-X, 0.04, -Z], [-X, y1, -Z], [X, y1, -Z], white, u);
    trim.at(b.ox, b.oz, -Math.atan2(bz - az, bx - ax)).box(len + 0.06, 0.05, T + 0.04, 0, y1, 0, edge);
    const k = Math.floor(len / PANEL);             // seams every half panel, clear of the lettering
    for (let j = -k; j <= k; j++) trim.box(0.05, H, T + 0.03, (j * PANEL) / 2, 0.04, 0, edge);
  });
  trim.at(0, 0).box(0.35, 1.25, 65, 57.3, 0, 0, dark);      // low wall behind the north goal
  const mat = lambert({ color: 0xffffff, vertexColors: true, map: tex, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0 });
  group.add(face.mesh(mat, 'boardPanels'), trim.mesh(lambert({ vertexColors: true }), 'boardSeams'));
  modes.push((dusk) => { mat.emissiveIntensity = dusk ? 0.55 : 0.05; });
  return group;
}

/* ------------------------------------------------------------------ sky */

function createSky() {
  const sky = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 20), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, depthTest: false, fog: false, toneMapped: false, uniforms: atmosphere,
    vertexShader: /* glsl */`
      varying vec3 vDir;
      void main() {
        vDir = position;                        // centred on the camera, on the far plane
        gl_Position = projectionMatrix * vec4(mat3(viewMatrix) * position * 10.0, 1.0);
        gl_Position.z = gl_Position.w * 0.99999;
      }`,
    fragmentShader: /* glsl */`
      varying vec3 vDir;
      ${HORIZON_GLSL}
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
        float h = max(d.y, 0.0), w = westness(d);
        vec3 base = horizonColor(d);
        vec3 day = mix(base, lin(vec3(0.56, 0.76, 0.93)), smoothstep(0.0, 0.24, h));
        day = mix(day, lin(vec3(0.27, 0.53, 0.83)), smoothstep(0.15, 0.85, h));
        vec3 dusk = mix(base, lin(mix(vec3(0.31, 0.22, 0.41), vec3(0.72, 0.29, 0.37), pow(w, 1.6))), smoothstep(0.0, mix(0.16, 0.2, w), h));
        dusk = mix(dusk, lin(mix(vec3(0.17, 0.16, 0.36), vec3(0.34, 0.18, 0.38), w)), smoothstep(0.1, 0.42, h));
        dusk = mix(dusk, lin(vec3(0.075, 0.085, 0.23)), smoothstep(0.28, 0.85, h));
        vec3 col = mix(day, dusk, uDusk);

        vec2 p = d.xz / (h + 0.14);             // flat cloud deck, compressed near the horizon
        vec2 q = p * vec2(0.8, 1.15) + 11.0 + 0.7 * fbm(p * 0.8 + 3.0);
        float c = smoothstep(0.46, 0.82, fbm(q)) * (0.65 + 0.35 * fbm(q * 4.0)) * smoothstep(0.03, 0.2, h);
        vec3 lit = lin(mix(vec3(0.38, 0.27, 0.43), vec3(0.98, 0.5, 0.4), pow(w, 1.8) * (1.0 - 0.6 * smoothstep(0.1, 0.6, h))));
        col = mix(col, mix(lin(vec3(0.97, 0.98, 1.0)), lit, uDusk), c * mix(0.8, 0.5, uDusk));

        if (uDusk > 0.5 && h > 0.15) {          // the first stars
          vec2 s = vec2(atan(d.z, d.x) * 46.0, asin(d.y) * 46.0), id = floor(s);
          float r = hash(id + 3.0);
          vec2 o = fract(s) - 0.5 - 0.6 * (vec2(hash(id + 9.0), hash(id + 17.0)) - 0.5);
          col += step(0.965, r) * smoothstep(0.045, 0.0, length(o * vec2(cos(asin(d.y)), 1.0))) * smoothstep(0.15, 0.5, h) * (1.0 - c) * (1.0 - 0.6 * w) * (0.25 + 9.0 * (r - 0.965));
        }
        gl_FragColor = vec4(col, 1.0);
        #include <colorspace_fragment>
      }`,
  }));
  sky.name = 'sky';
  sky.renderOrder = -100;
  sky.frustumCulled = false;
  return sky;
}

/* --------------------------------------------------------------- ground */

const NEAR = 250;                 // half size of the hand-laid area; the street grid starts there
const BLVD = { x: -205, w: 38 };  // the boulevard, running along z
const RIVER = { z: 1050, w: 210 };

function createGround(modes, lampSpots) {
  const group = new THREE.Group();
  group.name = 'ground';
  const rand = rng(77);
  const ASPHALT = '#77787a', PAVING = '#a29f98', GRASS = '#71894f', YARD = '#8c8c7c';
  const S = 2048, k = S / (2 * NEAR);
  const map = canvasTexture(S, S, (g) => {
    g.setTransform(k, 0, 0, k, S / 2, S / 2);           // draw in metres, x = X, y = Z
    const rect = (x0, z0, x1, z1, c) => { g.fillStyle = c; g.fillRect(x0, z0, x1 - x0, z1 - z0); };
    const bays = (x0, x1, z0, z1, step) => { for (let x = x0; x <= x1; x += step) rect(x - 0.07, z0, x + 0.07, z1, '#d5d5d0'); };
    const dashes = (x0, x1, z, horizontal = true) => { for (let x = x0; x < x1; x += 7) horizontal ? rect(x, z - 0.1, x + 3, z + 0.1, '#e8e8e2') : rect(z - 0.1, x, z + 0.1, x + 3, '#e8e8e2'); };
    rect(-NEAR, -NEAR, NEAR, NEAR, YARD);
    // stadium apron
    g.fillStyle = '#92908a';
    g.beginPath(); g.arc(CURVE_X, 0, 81, -Math.PI / 2, Math.PI / 2); g.arc(-CURVE_X, 0, 81, Math.PI / 2, Math.PI * 1.5); g.fill();
    // west: gardens in front of the flats, courtyards and a street behind
    rect(-120, -92, 108, -78, GRASS);
    rect(-120, -86.5, 108, -83.5, PAVING);
    rect(-150, -190, 170, -105, GRASS);
    rect(-150, -122, 170, -115, ASPHALT);
    for (let x = -118; x < 160; x += 46) rect(x, -190, x + 7, -115, PAVING);
    rect(-NEAR, -214, NEAR, -199, ASPHALT); dashes(-NEAR, NEAR, -206.5);
    rect(-NEAR, -217, NEAR, -214, PAVING); rect(-NEAR, -199, NEAR, -196, PAVING);
    // east: parked cars, service road, grass pockets, paved esplanade, lawn
    rect(-150, 76, 250, 95.5, ASPHALT); bays(-60, 60, 76.5, 81.6, 2.6);
    rect(-250, 95.5, 250, 129, '#aaa79f');
    for (let x = -112; x < 118; x += 24) rect(x, 96.2, x + 15, 101.5, GRASS);
    for (let x = -140; x < 200; x += 6) rect(x, 102, x + 0.12, 129, '#8f8c85');
    for (let z = 102; z < 129; z += 6) rect(-150, z, 200, z + 0.12, '#8f8c85');
    rect(-150, 129, 130, 152, GRASS); rect(-6, 129, 8, 152, '#aaa79f');
    rect(-150, 152, 130, 250, PAVING);
    // north: access road, car park, coach bays, street
    rect(121, -100, 215, 129, '#85868a');
    for (const z of [-60, -40, -18, 4]) bays(146, 200, z - 2.6, z + 2.6, 2.7);
    for (let i = 0; i < 9; i++) rect(150, 26 + i * 1.6, 172, 26.8 + i * 1.6, '#d9d8d2');
    bays(150, 206, 48, 62, 4.2);
    rect(203, -NEAR, 208, 129, GRASS);
    rect(212, -NEAR, 230, NEAR, ASPHALT); dashes(-NEAR, NEAR, 221, false);
    rect(130, 129, 212, NEAR, GRASS); rect(130, 175, 212, 181, PAVING);
    // south: yard with sheds, then the boulevard's green edges
    rect(-186, -196, -121, 129, '#93918a');
    rect(-150, 100, -124, 200, GRASS); rect(-176, -190, -156, -70, GRASS);
    for (const z of [-20, 4]) for (let x = -176; x < -146; x += 2.7) rect(x, z - 2.6, x + 0.14, z + 2.6, '#d5d5d0');
    rect(-NEAR, -NEAR, -224, NEAR, PAVING);
    for (let z = -NEAR; z < NEAR; z += 30) rect(-232, z, -226, z + 22, GRASS);
    // patches, stains and lawn mottling
    g.globalAlpha = 0.07;
    for (let i = 0; i < 2600; i++) {
      g.fillStyle = rand() < 0.5 ? '#2c2f28' : '#f2ecd8';
      g.beginPath(); g.ellipse((rand() - 0.5) * 2 * NEAR, (rand() - 0.5) * 2 * NEAR, 0.5 + rand() * 4, 0.5 + rand() * 2, rand() * 3, 0, TAU); g.fill();
    }
    g.globalAlpha = 1;
  });
  const pools = canvasTexture(1024, 1024, (g) => {       // light under the street lamps
    g.fillStyle = '#000';
    g.fillRect(0, 0, 1024, 1024);
    g.globalCompositeOperation = 'lighter';
    const q = 1024 / (2 * NEAR);
    for (const [x, , z] of lampSpots) {
      const cx = (x + NEAR) * q, cz = (z + NEAR) * q, r = 15 * q;
      const gr = g.createRadialGradient(cx, cz, 0, cx, cz, r);
      gr.addColorStop(0, 'rgba(190,122,58,.9)');
      gr.addColorStop(0.4, 'rgba(120,72,34,.45)');
      gr.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = gr;
      g.fillRect(cx - r, cz - r, 2 * r, 2 * r);
    }
  });
  const nearMat = lambert({ map, emissive: 0xffffff, emissiveMap: pools, emissiveIntensity: 0, depthWrite: false });
  const plane = (w, d, x, z, mat, order, name) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2), mat);
    m.position.set(x, -0.05, z);
    m.renderOrder = order;
    m.name = name;
    group.add(m);
    return m;
  };

  // one 100 m city block per tile, streets on the tile edges
  const tile = canvasTexture(512, 512, (g) => {
    g.fillStyle = '#6f7072'; g.fillRect(0, 0, 512, 512);
    g.fillStyle = '#a09d94'; g.fillRect(28, 28, 456, 456);
    g.fillStyle = '#7d8c62'; g.fillRect(44, 44, 424, 424);
    g.fillStyle = '#8f8d83'; g.fillRect(150, 44, 60, 424); g.fillRect(44, 290, 424, 50);
    g.fillStyle = '#d8d8d2';
    for (let i = 0; i < 512; i += 40) { g.fillRect(i, 0, 18, 1); g.fillRect(0, i, 1, 18); }
  });
  tile.wrapS = tile.wrapT = THREE.RepeatWrapping;
  tile.repeat.set(60, 60);
  plane(6000, 6000, 50, 50, lambert({ map: tile, depthWrite: false }), -90, 'cityGround');

  const road = canvasTexture(512, 256, (g) => {          // boulevard cross-section, 38 m wide, 14 m long
    g.fillStyle = '#6d6e71'; g.fillRect(0, 0, 512, 256);
    g.fillStyle = '#a5a198'; g.fillRect(0, 0, 26, 256); g.fillRect(486, 0, 26, 256);
    g.fillStyle = '#72894f'; g.fillRect(226, 0, 60, 256);
    g.fillStyle = '#c9c6bd'; g.fillRect(222, 0, 4, 256); g.fillRect(286, 0, 4, 256);
    g.fillStyle = '#e9e9e4';
    for (const x of [90, 157, 354, 421]) g.fillRect(x, 0, 3, 110);
  });
  road.wrapS = road.wrapT = THREE.RepeatWrapping;
  road.repeat.set(1, 3000 / 14);
  plane(2 * NEAR, 2 * NEAR, 0, 0, nearMat, -88, 'nearGround').receiveShadow = true;
  plane(BLVD.w, 3000, BLVD.x, 0, lambert({ map: road, depthWrite: false }), -86, 'boulevard');
  const water = lambert({ color: 0x6f8ea0, emissive: 0x3b2a45, emissiveIntensity: 0, depthWrite: false });
  plane(6000, RIVER.w, 0, RIVER.z, water, -84, 'danube');
  modes.push((dusk) => { nearMat.emissiveIntensity = dusk ? 0.8 : 0; water.emissiveIntensity = dusk ? 1 : 0; });
  return group;
}

/* ------------------------------------------------------------ buildings */

function createBuildings(modes) {
  const group = new THREE.Group();
  group.name = 'buildings';
  const rand = rng(1914);
  const front = new Builder(), frontRoof = new Builder(), old = new Builder(), modern = new Builder();
  const roofs = new Builder(), plain = new Builder(), glass = new Builder();
  const C = (h) => new THREE.Color(h);
  const tint = (c, amount = 0.12) => c.clone().multiplyScalar(1 - amount + rand() * amount * 1.6);

  const uvFor = (h) => {
    const floors = Math.max(1, Math.round(h / 3)), v0 = Math.floor(rand() * FLOORS) / FLOORS;
    return (w) => {
      const u0 = Math.floor(rand() * BAYS) / BAYS;
      return [u0, v0, u0 + Math.max(1, Math.round(w / 3.2)) / BAYS, v0 + floors / FLOORS];
    };
  };
  /** Ordinary block: textured walls with a pitched, hipped or flat roof. */
  const block = (walls, x, z, yaw, w, h, d, wall, kind, cover) => {
    walls.at(x, z, yaw).sides(w, h, d, 0, 0, 0, wall, uvFor(h));
    if (kind === 'flat') {
      plain.at(x, z, yaw).top(w, d, 0, h, 0, cover);
      plain.box(w * 0.22, 2.6, d * 0.4, w * 0.12, h, 0, wall);
    } else {
      roofs.at(x, z, yaw).roof(w + 0.8, d + 1, h, d * 0.3, cover, { hip: kind === 'hip' ? d * 0.45 : 0, gable: wall });
    }
  };

  // --- the signature row behind the west stand: joined houses, 4-5 storeys
  const RAIL = hex([0xa99a80, 0xc9bda5, 0x8d8272, 0xb5563f]);
  const Z0 = -98.5, D = 13;
  let x = -92;
  for (let i = 0; x < 98; i++) {
    const bays = 4 + Math.floor(rand() * 2), w = bays * 3.2, floors = i % 5 === 3 ? 4 : 5;
    const h = floors * 3 + 0.8 + rand() * 0.7, cx = x + w / 2;
    const wall = tint(PAINT.plaster[i % PAINT.plaster.length], 0.08), red = tint(PAINT.tile[(i * 3) % 5], 0.1);
    front.at(cx, Z0).sides(w, h, D, 0, 0, 0, wall, uvFor(h));
    frontRoof.at(cx, Z0).roof(w + 0.15, D + 1.3, h, 4.1, red, { gable: wall });
    plain.at(cx, Z0);
    plain.sides(w + 0.06, 0.9, D + 0.16, 0, 0, 0, C(0x7b7266));                       // plinth
    plain.box(w + 0.1, 0.32, D + 0.7, 0, h - 0.3, 0, C(0xd9d0bd));                    // cornice
    plain.box(0.14, h, 0.14, -w / 2 + 0.1, 0, D / 2 + 0.1, C(0x6b655c));              // downpipe
    for (const cxk of [-w * 0.28, w * 0.3]) plain.box(1.1, 2.3, 0.8, cxk, h + 2.6, -1.4, C(0x9a6a55)); // chimneys
    const dormers = i % 3 === 1 ? 3 : 2;
    for (let k = 0; k < dormers; k++) {
      const dx = ((k + 0.5) / dormers - 0.5) * w * 0.86;
      plain.box(1.9, 1.7, 2.6, dx, h + 0.75, D / 2 - 2.2, C(0xe2d8c4));
      glass.at(cx, Z0).quad([dx - 0.6, h + 1.05, D / 2 - 0.88], [dx + 0.6, h + 1.05, D / 2 - 0.88], [dx + 0.6, h + 2.15, D / 2 - 0.88], [dx - 0.6, h + 2.15, D / 2 - 0.88], C(0xffffff), [0.1, 0, 0.16, 1]);
      frontRoof.at(cx + dx, Z0 + D / 2 - 2.2, Math.PI / 2).roof(3, 2.3, h + 2.4, 0.8, red, { gable: C(0xe2d8c4) });
    }
    // balconies stacked on one or two bays
    const stack = [Math.floor(rand() * bays)];
    if (bays > 4) stack.push((stack[0] + 2) % bays);
    const rail = pick(rand, RAIL);
    for (const b of stack) for (let f = 1; f < floors; f++) {
      const bx = (b + 0.5) * 3.2 - w / 2, by = f * (h / floors);
      plain.box(2.7, 0.16, 1.25, bx, by, D / 2 + 0.6, C(0xb8b0a2));
      plain.box(2.7, 0.92, 0.08, bx, by + 0.16, D / 2 + 1.18, rail);
      for (const s of [-1.31, 1.31]) plain.box(0.08, 0.92, 1.15, bx + s, by + 0.16, D / 2 + 0.6, rail);
    }
    x += w;
  }
  const rowEnd = x;
  // rounded corner house closing the row on the south
  {
    const R = 13, h = 17, N = 20, wall = C(0xcdb09c), cx = -103, cz = -103;
    front.at(cx, cz); plain.at(cx, cz);
    for (let i = 0; i < N; i++) {
      const p = (k, r, y) => [Math.sin((k / N) * TAU) * r, y, Math.cos((k / N) * TAU) * r];
      const u = i % BAYS;
      front.quad(p(i, R, 0), p(i + 1, R, 0), p(i + 1, R, h), p(i, R, h), wall, [u / BAYS, 0, (u + 1) / BAYS, 1.2]);
      plain.quad(p(i, R + 0.7, h), p(i + 1, R + 0.7, h), p(i + 1, R + 0.7, h + 0.8), p(i, R + 0.7, h + 0.8), C(0xd7cfc0));
      plain.quad(p(i, R + 0.7, h + 0.8), p(i + 1, R + 0.7, h + 0.8), [0, h + 1.5, 0], null, C(0x8f8d88));
    }
  }
  // white house with a red roof at the north end
  block(front, rowEnd + 13, -101, 0, 22.4, 21, 17, C(0xe9e4da), 'hip', C(0xb23a38));

  // --- west: courtyard houses, tall blocks, the street beyond
  for (const [bx, bz, w, h, kind] of [[-62, -139, 19, 13, 'hip'], [-22, -142, 16, 13, 'hip'], [22, -140, 22, 16, 'gable'], [66, -138, 16, 13, 'hip']]) {
    block(old, bx, bz, rand() * 0.2, w, h, 13, tint(pick(rand, PAINT.plaster)), kind, tint(PAINT.tile[1]));
  }
  for (let i = 0; i < 9; i++) {
    const h = 18 + Math.floor(rand() * 3) * 3, flat = i % 3 === 0;
    block(i % 2 ? modern : old, -136 + i * 34, -180, 0, 25.6, h, 14, tint(pick(rand, PAINT.city)), flat ? 'flat' : 'gable', tint(flat ? PAINT.grey[0] : pick(rand, PAINT.tile)));
  }
  block(modern, 128, -146, Math.PI / 2, 44.8, 24, 14, C(0xe6e1d6), 'gable', C(0x7d5648));
  block(modern, 96, -146, Math.PI / 2, 38.4, 21, 13, C(0xb7a995), 'flat', C(0x8b8a86));
  block(modern, -138, -146, Math.PI / 2, 38.4, 24, 14, C(0xd0c9bb), 'flat', C(0x96948f));
  for (let i = 0; i < 9; i++) block(modern, -112 + i * 38, -231, 0, 28.8, 15 + Math.floor(rand() * 4) * 3, 14, tint(pick(rand, PAINT.city)), 'gable', tint(pick(rand, PAINT.tile)));
  // north: stepped white terraces and the buildings across the street
  for (let i = 0; i < 4; i++) block(modern, 190 - i * 2, -120 - i * 22, 0, 25.6, 18, 14, C(0xeeeae2), 'gable', C(0x7a5548));
  for (let i = 0; i < 9; i++) block(i % 2 ? old : modern, 241, -222 + i * 54, Math.PI / 2, 32, 12 + Math.floor(rand() * 5) * 3, 13, tint(pick(rand, PAINT.city)), i % 3 ? 'gable' : 'flat', tint(i % 3 ? pick(rand, PAINT.tile) : PAINT.grey[2]));
  for (const z of [150, 215]) block(old, 172, z, 0, 48, 12, 14, tint(PAINT.city[1]), 'hip', tint(PAINT.tile[3]));
  // kiosks and the fan-shop sheds under the north stand
  [[121.5, -30, 0x3f6b52], [123.5, -14, 0xd8d8d4], [124, 6, 0xc9c5bc], [122, 24, 0xd8d8d4]].forEach(([kx, kz, c]) => {
    plain.at(kx, kz).box(5, 3.2, 12, 0, 0, 0, C(c));
    plain.box(5.6, 0.25, 12.6, 0, 3.2, 0, C(0x8d8f90));
  });
  // south: long grey-roofed house, white sheds, flats over the boulevard
  block(old, -128, -52, 1.02, 54, 7, 13, C(0xa7a498), 'gable', C(0x74756f));
  [[-134, 52, -0.75, 46, 9], [-158, 78, -0.35, 40, 10], [-168, 34, 0.1, 26, 12]].forEach(([sx, sz, yaw, w, d]) => {
    plain.at(sx, sz, yaw).sides(w, 4, d, 0, 0, 0, C(0xe4e3de));
    plain.roof(w + 0.6, d + 0.6, 4, 1.5, C(0xd3d5d4));
  });
  block(old, -160, -105, 0.05, 38, 10, 13, C(0xb9ac98), 'hip', C(0x7d7a75));
  for (let i = 0; i < 8; i++) block(modern, -243, -218 + i * 62, Math.PI / 2, 48, 18 + (i % 3) * 9, 13, tint(pick(rand, PAINT.city)), 'flat', tint(PAINT.grey[i % 4]));

  // --- east: SPENS, a long low hall with dark glazing under heavy concrete bands
  const CON = C(0xc9c5bb), DARK = C(0xffffff), RIB = C(0xaaa79f);
  const hall = (w, h, d, hx, y, hz) => {
    plain.at(hx, hz);
    plain.sides(w, h * 0.16, d, 0, y, 0, CON);
    glass.at(hx, hz).sides(w - 1.6, h * 0.5, d - 1.6, 0, y + h * 0.16, 0, DARK, (s) => [0, 0, s / 48, 1]);
    plain.box(w + 2.4, h * 0.34, d + 2.4, 0, y + h * 0.66, 0, CON);
    for (let rx = -w / 2 + 3; rx < w / 2; rx += 6) plain.box(0.7, 0.8, d + 2.4, rx, y + h, 0, RIB);
    for (let rx = -w / 2 + 6; rx < w / 2; rx += 12) for (const s of [-1, 1]) plain.box(0.8, h * 0.7, 1.4, rx, y, (s * d) / 2, CON);
  };
  hall(216, 9, 70, -8, 0, 194);
  hall(96, 8, 46, 30, 9, 196);
  hall(44, 6, 38, -78, 9, 196);
  plain.at(0, 0).box(26, 0.7, 12, 1, 4.6, 153, C(0xb0202c));                       // entrance canopy
  for (const cxk of [-10, 12]) plain.box(0.6, 4.6, 0.6, cxk, 0, 148.5, CON);

  // --- the rest of the city: 100 m blocks out to the haze
  for (let cx = -1500; cx < 1500; cx += 100) for (let cz = -1500; cz < 1700; cz += 100) {
    const mx = cx, mz = cz, dist = Math.hypot(mx, mz);
    if ((Math.abs(mx) < NEAR && Math.abs(mz) < NEAR) || dist > 1650) continue;
    if (mx > -250 && mx < -160) continue;                                          // boulevard corridor
    if (Math.abs(mz - RIVER.z) < RIVER.w / 2 + 45) continue;
    if (mz > RIVER.z && rand() < 0.75) continue;
    if (rand() < 0.07) continue;                                                   // a park
    const style = rand(), far = dist > 900;
    if (style < 0.3) {                                                             // slabs and towers
      const n = far ? 1 : 2;
      for (let i = 0; i < n; i++) {
        const tower = rand() < 0.4, w = tower ? 19.2 : 51.2;
        block(modern, mx + (i ? 24 : -22), mz + (rand() - 0.5) * 24, rand() < 0.5 ? Math.PI / 2 : 0, w, tower ? 33 + Math.floor(rand() * 7) * 3 : 18 + Math.floor(rand() * 4) * 3, 14, tint(pick(rand, PAINT.city)), 'flat', tint(pick(rand, PAINT.grey)));
      }
    } else {                                                                       // perimeter houses with tile roofs
      for (const [ox, oz, yaw] of [[0, 34, 0], [0, -34, 0], [34, 0, Math.PI / 2], [-34, 0, Math.PI / 2]]) {
        if (rand() < (far ? 0.4 : 0.15)) continue;
        const w = yaw ? 41.6 : 57.6 + rand() * 18;
        block(old, mx + ox, mz + oz, yaw, w, 6 + Math.floor(rand() * 5) * 3, 13, tint(pick(rand, PAINT.city)), rand() < 0.4 ? 'hip' : 'gable', tint(pick(rand, rand() < 0.82 ? PAINT.tile : PAINT.grey)));
      }
    }
  }

  // --- Petrovaradin across the Danube, east-north-east
  {
    const rock = C(0x7f8266), wallC = C(0xb79a7c), fx = 420, fz = 1260, N = 26;
    const ridge = (t, top) => [(t - 0.5) * 760, top * (12 + 38 * Math.pow(Math.sin(Math.PI * Math.min(1, t * 1.15 + 0.02)) ** 2, 0.55)), 0];
    plain.at(fx, fz);
    for (let i = 0; i < N; i++) {
      const a = ridge(i / N, 1), b = ridge((i + 1) / N, 1);
      plain.quad([a[0], 0, -70], [a[0], a[1], -25], [b[0], b[1], -25], [b[0], 0, -70], rock);
      plain.quad([a[0], a[1], -25], [a[0], a[1], 120], [b[0], b[1], 120], [b[0], b[1], -25], rock);
      if (i > 5 && i < 17) plain.quad([a[0], a[1], -26], [a[0], a[1] + 11, -25], [b[0], b[1] + 11, -25], [b[0], b[1], -26], wallC);
    }
    for (const [lx, w] of [[-110, 110], [20, 90]]) {
      plain.box(w, 13, 16, lx, 56, 0, C(0xd9c9a6));
      roofs.at(fx + lx, fz).roof(w + 2, 18, 69, 7, C(0x9d4a38), { hip: 8 });
    }
    plain.box(9, 30, 9, -30, 50, -20, C(0xeee7d8));                                // the clock tower
    roofs.at(fx - 30, fz - 20).roof(11, 11, 80, 10, C(0x7c3a30), { hip: 5.4 });
    plain.at(fx - 30, fz - 20).quad([2.8, 71, -4.7], [-2.8, 71, -4.7], [-2.8, 77, -4.7], [2.8, 77, -4.7], C(0x3a3a3a));
  }

  const oldMat = facadeMaterial('old', 31), modernMat = facadeMaterial('modern', 58);
  const roofMat = lambert({ vertexColors: true, map: roofTexture() });
  const glassMap = canvasTexture(512, 64, (g) => {
    g.fillStyle = '#2a333b'; g.fillRect(0, 0, 512, 64);
    for (let i = 0; i < 32; i++) { g.fillStyle = `rgba(140,165,185,${rand() * 0.28})`; g.fillRect(i * 16, 0, 14, 64); }
    g.fillStyle = '#8f9190';
    for (let i = 0; i < 32; i++) g.fillRect(i * 16, 0, 2, 64);
    g.fillRect(0, 30, 512, 2);
  });
  const glassGlow = canvasTexture(512, 64, (g) => {
    g.fillStyle = '#000'; g.fillRect(0, 0, 512, 64);
    for (let i = 0; i < 32; i++) for (const y of [0, 32]) if (rand() < 0.6) { g.fillStyle = `rgba(255,190,115,${0.25 + rand() * 0.7})`; g.fillRect(i * 16 + 2, y, 14, 30); }
  });
  glassMap.wrapS = glassGlow.wrapS = THREE.RepeatWrapping;
  const glassMat = lambert({ vertexColors: true, map: glassMap, emissive: 0xffffff, emissiveMap: glassGlow, emissiveIntensity: 0 });
  group.add(
    front.mesh(oldMat, 'apartmentRow', true), frontRoof.mesh(roofMat, 'apartmentRoofs', true),
    old.mesh(oldMat, 'cityOld'), modern.mesh(modernMat, 'cityModern'), roofs.mesh(roofMat, 'cityRoofs'),
    plain.mesh(lambert({ vertexColors: true, side: THREE.DoubleSide }), 'cityPlain'), glass.mesh(glassMat, 'glazing'),
  );
  modes.push((dusk) => { for (const m of [oldMat, modernMat, glassMat]) m.emissiveIntensity = dusk ? 1 : 0; });
  return group;
}

/* ----------------------------------------------------- vehicles, trees */

function createVehicles() {
  const group = new THREE.Group();
  group.name = 'vehicles';
  const rand = rng(404);
  const W = new THREE.Color(1, 1, 1), GLASS = new THREE.Color(0.07, 0.09, 0.11), TYRE = new THREE.Color(0.04, 0.04, 0.04);
  const car = new Builder();                       // length along x, 4.3 m
  car.box(4.3, 0.55, 1.75, 0, 0.32, 0, W);
  {
    const b = [-1.75, 1.05], t = [-1.25, 0.35], y0 = 0.87, y1 = 1.44, zb = 0.82, zt = 0.66;
    car.quad([b[0], y0, zb], [b[1], y0, zb], [t[1], y1, zt], [t[0], y1, zt], GLASS);
    car.quad([b[1], y0, -zb], [b[0], y0, -zb], [t[0], y1, -zt], [t[1], y1, -zt], GLASS);
    car.quad([b[1], y0, zb], [b[1], y0, -zb], [t[1], y1, -zt], [t[1], y1, zt], GLASS);
    car.quad([b[0], y0, -zb], [b[0], y0, zb], [t[0], y1, zt], [t[0], y1, -zt], GLASS);
    car.quad([t[0], y1, zt], [t[1], y1, zt], [t[1], y1, -zt], [t[0], y1, -zt], W);
  }
  for (const x of [-1.35, 1.35]) car.sides(0.62, 0.6, 1.8, x, 0.02, 0, TYRE);
  const coach = new Builder();                     // 12 m
  coach.box(12, 3.1, 2.5, 0, 0.35, 0, W);
  coach.sides(11.6, 1.05, 2.56, 0, 1.75, 0, GLASS);
  coach.sides(12.06, 1.3, 2.2, 0, 1.6, 0, GLASS);
  coach.box(3, 0.25, 1.8, -2, 3.45, 0, new THREE.Color(0.7, 0.7, 0.7));
  for (const x of [-3.6, 3.9]) coach.sides(1, 0.95, 2.55, x, 0.02, 0, TYRE);

  const cars = [], coaches = [];
  const row = (n, x0, z0, dx, dz, yaw, fill = 0.9) => {
    for (let i = 0; i < n; i++) if (rand() < fill) cars.push([x0 + i * dx + (rand() - 0.5) * 0.3, z0 + i * dz + (rand() - 0.5) * 0.3, yaw + (rand() < 0.5 ? Math.PI : 0) + (rand() - 0.5) * 0.05]);
  };
  row(46, -58.7, 79.1, 2.6, 0, Math.PI / 2, 0.97);     // nose to the stand
  row(38, -110, 94.2, 5.9, 0, 0, 0.88);                // along the far kerb
  for (const z of [-60, -40, -18, 4]) row(20, 147.4, z, 2.7, 0, Math.PI / 2, 0.85);
  row(17, 141, -88, 0, 5.8, Math.PI / 2, 0.8);
  for (const z of [-20, 4]) row(11, -174.6, z, 2.7, 0, Math.PI / 2, 0.8);
  row(28, -110, -116.6, 6.4, 0, 0, 0.75);
  row(34, -108, -197.6, 6.6, 0, 0, 0.7);
  row(30, 210, -190, 0, 6.6, Math.PI / 2, 0.6);
  for (const [lane, dir] of [[-218.6, 1], [-213.4, 1], [-196.6, -1], [-191.4, -1]]) {
    for (let z = -640; z < 640; z += 13 + rand() * 42) cars.push([lane, z, (dir * Math.PI) / 2]);
  }
  for (let xk = -240; xk < 200; xk += 24 + rand() * 40) cars.push([xk, rand() < 0.5 ? -204.4 : -209, 0]);
  for (const xk of [-84, -20, 38, 96]) cars.push([xk, 87 + rand() * 2, 0]);
  for (let i = 0; i < 11; i++) if (i !== 4) coaches.push([152 + i * 4.2 + 2.1 - 2, 55, Math.PI / 2 + 0.04]);
  coaches.push([-191.6, -70, Math.PI / 2], [-218.4, 120, Math.PI / 2], [20, 92 - 3.5, 0]);

  const paint = hex([0xf0f0ee, 0xe4e6e8, 0xb9bec3, 0x8a9096, 0x33373c, 0x1c1f24, 0xb01f28, 0x274c86, 0x5c6b78, 0x7a1d24, 0xd8d3c6, 0x3f5c4c]);
  const livery = hex([0xf4f4f2, 0xf4f4f2, 0xe8e6e0, 0xb51c2a]);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), one = new THREE.Vector3(1, 1, 1);
  for (const [name, b, list, colors] of [['cars', car, cars, paint], ['coaches', coach, coaches, livery]]) {
    const proto = b.mesh(lambert({ vertexColors: true }), name);
    const im = new THREE.InstancedMesh(proto.geometry, proto.material, list.length);
    list.forEach(([x, z, yaw], i) => {
      im.setMatrixAt(i, m.compose(new THREE.Vector3(x, -0.05, z), q.setFromAxisAngle(up, yaw), one));
      im.setColorAt(i, pick(rand, colors));
    });
    im.name = name;
    im.receiveShadow = true;
    im.computeBoundingSphere();
    group.add(im);
  }
  return group;
}

function createTrees() {
  const rand = rng(1924);
  const group = new THREE.Group();
  group.name = 'trees';
  const v = new THREE.Vector3();
  const blob = (detail) => {
    const g = new THREE.IcosahedronGeometry(1, detail), p = g.attributes.position, n = g.attributes.normal, col = [];
    for (let i = 0; i < p.count; i++) {            // lumpy, smooth, darker underneath
      v.fromBufferAttribute(p, i).normalize();
      n.setXYZ(i, v.x, v.y, v.z);
      const l = 0.78 + 0.3 * v.y + 0.12 * Math.sin(v.x * 7) * Math.cos(v.z * 6);
      col.push(l, l, l);
      v.multiplyScalar(1 + 0.13 * Math.sin(v.x * 5 + 1) * Math.cos(v.z * 4 + v.y * 3));
      p.setXYZ(i, v.x, v.y, v.z);
    }
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    return g;
  };
  const tones = hex([0x6f8a4c, 0x7f9656, 0x5f7d48, 0x8c9b5c, 0x6a8551, 0x77884f]);
  const nearM = [], farM = [], trunks = [];
  const q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
  const add = (list, x, y, z, sx, sy, sz, c) => list.push([new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), q.setFromAxisAngle(up, rand() * TAU), new THREE.Vector3(sx, sy, sz)), c]);
  const trunk = (x, z, h, r) => trunks.push(new THREE.Matrix4().compose(new THREE.Vector3(x, h / 2, z), q.identity(), new THREE.Vector3(r, h, r)));
  const shade = () => pick(rand, tones).clone().multiplyScalar(0.85 + rand() * 0.28);
  const broad = (x, z, s = 1) => {
    const h = (6.5 + rand() * 3.5) * s, w = (2.3 + rand() * 0.9) * s, c = shade();
    trunk(x, z, h * 0.55, 0.22 * s);
    add(nearM, x, h * 0.66, z, w, h * 0.36, w, c);
    for (let k = 0, a = rand() * TAU; k < 2; k++, a += 2.4) {
      add(nearM, x + Math.cos(a) * w * 0.62, h * (0.5 + k * 0.14), z + Math.sin(a) * w * 0.62, w * 0.68, h * 0.24, w * 0.68, c.clone().multiplyScalar(0.9 + rand() * 0.2));
    }
  };
  const poplar = (x, z) => {
    const h = 13 + rand() * 6, w = 1.05 + rand() * 0.4, c = shade().multiplyScalar(0.9);
    trunk(x, z, h * 0.5, 0.24);
    add(nearM, x, h * 0.54, z, w, h * 0.42, w, c);
    add(nearM, x + (rand() - 0.5) * 0.7, h * 0.36, z + (rand() - 0.5) * 0.7, w * 1.15, h * 0.24, w * 1.15, c);
  };

  for (let x = -100; x < 104; x += 5 + rand() * 6.5) poplar(x, -84.5 - rand() * 3);
  for (let x = -106; x < 118; x += 12) if (rand() < 0.8) broad(x + 3 + rand() * 2, 98.8, 0.6);
  for (let i = 0; i < 26; i++) broad(-144 + i * 10.6 + rand() * 4, 134 + rand() * 12, 0.9);
  for (let i = 0; i < 46; i++) broad(-140 + rand() * 280, i % 2 ? -127 - rand() * 4 : -158 - rand() * 10, 1);
  for (let z = -96; z < 124; z += 11) broad(205.5, z + rand() * 3, 0.9);
  for (let i = 0; i < 24; i++) broad(136 + rand() * 72, 134 + rand() * 110 , 1.1);
  for (let i = 0; i < 14; i++) broad(-174 + rand() * 16, -186 + rand() * 60, 1.1);
  for (let i = 0; i < 12; i++) broad(-148 + rand() * 20, 104 + rand() * 92, 1);
  for (let i = 0; i < 6; i++) broad(139 + rand() * 3, 20 + i * 14, 0.7);

  const lone = (x, z, s) => add(farM, x, 4.4 * s, z, 3.6 * s, 4.8 * s, 3.6 * s, shade());
  for (let z = -900; z < 900; z += Math.abs(z) < 260 ? 9 : 17) for (const x of [-205, -184, -227]) if (rand() < 0.85) lone(x, z + rand() * 5, x === -205 ? 0.8 : 1.05);
  for (let i = 0; i < 620; i++) {
    const a = rand() * TAU, r = 290 + Math.pow(rand(), 0.8) * 900;
    const x = Math.cos(a) * r, z = Math.sin(a) * r;
    if ((Math.abs(x) < 260 && Math.abs(z) < 260) || Math.abs(z - RIVER.z) < RIVER.w / 2) continue;
    // courtyards and street edges of the 100 m grid
    lone(Math.round(x / 100) * 100 + (rand() - 0.5) * 42, Math.round(z / 100) * 100 + (rand() - 0.5) * 42, 1.2 + rand() * 0.8);
  }

  const mat = lambert({ vertexColors: true });
  for (const [name, geo, list, shadow] of [['nearTrees', blob(1), nearM, true], ['farTrees', blob(1), farM, false]]) {
    const im = new THREE.InstancedMesh(geo, mat, list.length);
    list.forEach(([m, c], i) => { im.setMatrixAt(i, m); im.setColorAt(i, c); });
    im.name = name;
    im.castShadow = shadow;
    im.computeBoundingSphere();
    group.add(im);
  }
  const wood = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.7, 1, 1, 5, 1, true), lambert({ color: 0x6b5a49 }), trunks.length);
  trunks.forEach((m, i) => wood.setMatrixAt(i, m));
  wood.name = 'trunks';
  wood.computeBoundingSphere();
  group.add(wood);
  return group;
}

/* --------------------------------------------------------- street lamps */

function streetLampSpots() {
  const s = [];
  for (let x = -110; x <= 110; x += 27.5) s.push([x, 7.5, 102.5]);
  for (let x = -96; x <= 96; x += 32) s.push([x, 6, -89.5]);
  for (let x = -230; x <= 230; x += 33) s.push([x, 8, -198.5]);
  for (let z = -90; z <= 120; z += 30) s.push([141.5, 8, z], [204, 8, z + 9]);
  for (let x = -90; x <= 100; x += 38) s.push([x, 6, -124]);
  for (let z = -160; z <= 110; z += 34) s.push([-180, 8, z]);
  for (let x = -100; x <= 90; x += 38) s.push([x, 5, 149]);
  return s;
}

function createStreetLamps(spots, modes) {
  const group = new THREE.Group();
  group.name = 'streetLamps';
  const post = new Builder(), grey = new THREE.Color(0x6d7276);
  for (const [x, y, z] of spots) post.at(x, z).box(0.16, y, 0.16, 0, 0, 0, grey), post.box(1, 0.14, 0.4, 0, y, 0, grey);
  const pos = spots.map(([x, y, z]) => [x, y - 0.05, z]);
  for (let z = -900; z <= 900; z += 36) pos.push([-223, 9, z], [-187, 9, z]);
  const rand = rng(9);
  for (let i = 0; i < 420; i++) {                        // corners of the city grid
    const x = (Math.floor(rand() * 26) - 13) * 100 + 50, z = (Math.floor(rand() * 24) - 12) * 100 + 50;
    if (Math.max(Math.abs(x), Math.abs(z)) > 240 && Math.abs(z - RIVER.z) > 120) pos.push([x + (rand() < 0.5 ? 25 : -25), 9, z]);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos.flat(), 3));
  const points = new THREE.Points(g, new THREE.PointsMaterial({
    map: glowTexture(), color: new THREE.Color(1.5, 0.92, 0.46), size: 6, sizeAttenuation: true, transparent: true,
    blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, fog: false,
  }));
  points.name = 'streetLights';
  group.add(post.mesh(lambert({ vertexColors: true }), 'lampPosts'), points);
  modes.push((dusk) => { points.visible = dusk; });
  return group;
}

/* --------------------------------------------------------------- export */

export function createSurroundings() {
  const root = new THREE.Group();
  root.name = 'surroundings';
  const modes = [(dusk) => { atmosphere.uDusk.value = dusk ? 1 : 0; }];
  const spots = streetLampSpots();
  const boards = createBoards(modes);
  root.add(
    createSky(), createGround(modes, spots), createBuildings(modes), createVehicles(), createTrees(),
    createStreetLamps(spots, modes), createFloodlights(modes), createScoreboard(modes), createGoalsAndFlags(), boards,
  );
  const setMode = (mode) => modes.forEach((apply) => apply(mode === 'dusk'));
  setMode('day');
  return { root, setMode, boards };
}
