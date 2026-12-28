// The view from the pitch: a real 360 photo on a CSS cube, no WebGL.
// Each side is cut into 4 x 4 tiles. Browsers drop whole images that reach behind the camera, so tiles back there are hidden here,
// and each tile gets its full transform, because shared 3D sorting also loses pieces.
const N = 4, SIZE = 1400 / N, LEVEL = 2.7, rad = Math.PI / 180, ct = Math.cos(LEVEL * rad), st = Math.sin(LEVEL * rad);
const level = ([x, y, z]) => { const n = Math.hypot(x, y, z); return [(x * ct - y * st) / n, (x * st + y * ct) / n, z / n]; };
const FACES = [['front', '', (a, b) => [a, b, -1]], ['right', 'rotateY(-90deg)', (a, b) => [1, b, a]], ['back', 'rotateY(180deg)', (a, b) => [-a, b, 1]], ['left', 'rotateY(90deg)', (a, b) => [-1, b, -a]], ['up', 'rotateX(-90deg)', (a, b) => [a, 1, b]], ['down', 'rotateX(90deg)', (a, b) => [a, -1, -b]]];
const tiles = [];
export function buildPano(cube) {
  if (tiles.length) return;
  for (const [name, turned, to] of FACES) for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const el = document.createElement('i'); el.style.backgroundImage = `url(img/${name}.webp)`; el.style.backgroundPosition = `${-x * SIZE}px ${-y * SIZE}px`; cube.append(el);
    tiles.push({ el, on: true, own: `rotateZ(${-LEVEL}deg) ${turned} translate3d(${(x - N / 2) * SIZE}px,${(y - N / 2) * SIZE}px,-698px)`, c: [[x, y], [x + 1, y], [x, y + 1], [x + 1, y + 1]].map(([p, q]) => level(to(p / N * 2 - 1, 1 - q / N * 2))) });
  }
}
export function drawPano({ yaw, pitch, fov }, w, h) {
  const f = h / 2 / Math.tan(fov * rad / 2), turned = `perspective(${f}px) translateZ(${f}px) rotateX(${pitch}deg) rotateY(${yaw}deg) `;
  const sy = Math.sin(yaw * rad), cy = Math.cos(yaw * rad), sp = Math.sin(pitch * rad), cp = Math.cos(pitch * rad);
  for (const t of tiles) { const on = t.c.every(v => v[1] * sp + (v[0] * sy - v[2] * cy) * cp > .04); if (on !== t.on) { t.on = on; t.el.style.display = on ? '' : 'none'; } if (on) t.el.style.transform = turned + t.own; }
  /** Screen position of a direction, or null behind the camera. */
  return (y, p) => {
    const v = [Math.sin(y * rad) * Math.cos(p * rad), Math.sin(p * rad), -Math.cos(y * rad) * Math.cos(p * rad)], x = v[0] * cy + v[2] * sy, z = -v[0] * sy + v[2] * cy, y2 = v[1] * cp + z * sp, z2 = -v[1] * sp + z * cp;
    return z2 > -.06 ? null : [w / 2 - f * x / z2, h / 2 + f * y2 / z2];
  };
}
