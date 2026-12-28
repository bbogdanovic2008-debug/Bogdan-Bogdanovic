// Selectable seats. West: 8 x 24 x 21 minus 34 at the exits = 3998; with the club's
// 149 box and 67 + 88 gallery seats that is the published 4302. East: 7 x 36 x 11 = 2772.
export const W = { sectors: 8, rows: 21, cols: 24, width: 13.3, seat: .5 };
export const E = { sectors: 7, rows: 11, cols: 36, width: 17.8, seat: .46 };
export const plan = st => st === 'W' ? W : E;
export const letter = { W: 'Z', E: 'I' };

export const rowY = (st, r) => st === 'W' ? 1.7 + (r - 1) * .43 : 1.3 + (r - 1) * .36;
export const rowO = (st, r) => st === 'W' ? 53.75 + (r - 1) * .76 : 54.3 + (r - 1) * .78;   // distance outward

// Point on a stand's base line; u = metres along it, left to right as seen from the pitch.
export function along(st, u) {
  if (st === 'W') return { x: u, z: 0, nx: 0, nz: -1 };
  if (Math.abs(u) <= 42) return { x: -u, z: 0, nx: 0, nz: 1 };
  const s = Math.sign(u), a = (Math.abs(u) - 42) / 58;
  return { x: -s * 42, z: 0, nx: -s * Math.sin(a), nz: Math.cos(a) };
}
export const sectorU = (st, s) => (s - (plan(st).sectors + 1) / 2) * plan(st).width;
export const seatU = (st, s, c) => sectorU(st, s) + (c - (plan(st).cols + 1) / 2) * plan(st).seat;
export const at = (st, u, o, y) => { const p = along(st, u); return { x: p.x + p.nx * o, y, z: p.z + p.nz * o, ry: Math.atan2(-p.nx, -p.nz) }; };

export const TUNNELS = [{ s: 2, c0: 10, c1: 13, r0: 12, r1: 15 }, { s: 7, c0: 12, c1: 15, r0: 12, r1: 15 }];
const cut = (st, s, r, c) => st === 'W' && TUNNELS.some(t => t.s === s && ((c >= t.c0 && c <= t.c1 && r >= t.r0 && r <= t.r1) || (r === t.r0 && c === t.c1 + 1)));

const glyph = {
  3: (c, v) => c <= 3 || ((v <= 1 || v >= 11 || v === 6 || v === 5) && c < 13) || (c >= 11 && c <= 14 && ![0, 5, 6, 12].includes(v)),
  4: (c, v) => (c <= 3 || c >= 12 || v <= 2 || v >= 10) && !((v === 0 || v === 12) && (c < 2 || c > 13)),
  5: (c, v) => c <= 3 || (c >= 6 && c <= 9) || c >= 12 || v <= 2,
  6: (c, v) => { const d = Math.abs(c - 7.5), w = 2 + (12 - v) / 12 * 6; return d <= w && !(v < 3 && d < w - 4) && !(v > 4 && v < 8 && d < w - 3.6); },
};
const white = (st, s, r, c) => {
  if (st === 'E') return s === 7 || (s === 6 && c > 12);          // pale seats at the south end
  const v = r - 5, k = c - 5; return !!glyph[s] && v >= 0 && v <= 12 && k >= 0 && k <= 15 && glyph[s](k, v);
};
const hash = (a, b, c) => { let h = a * 374761393 + b * 668265263 + c * 1274126177; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };

export const seats = [], index = new Map();
for (const st of ['W', 'E']) for (let s = 1; s <= plan(st).sectors; s++) for (let r = 1; r <= plan(st).rows; r++) for (let c = 1; c <= plan(st).cols; c++) {
  if (cut(st, s, r, c)) continue;
  const id = `${letter[st]}${s}-${r}-${c}`; index.set(id, seats.length);
  seats.push({ id, st, s, r, c, ...at(st, seatU(st, s, c), rowO(st, r), rowY(st, r)), white: white(st, s, r, c), h: hash(s + (st === 'E' ? 20 : 0), r, Math.floor((c + r) / 3)) });
}
// Example availability: differs per match, always the same for one match.
export const isTaken = (q, m) => (q.h * 7.13 + m * .37) % 1 < .12;
export const code = q => letter[q.st] + q.s;
