// Seat plan of the west stand: 8 sectors (Z1..Z8), 16 rows, 20 seats per row.
// Pure data, no three.js, so it can later be replaced by a real ticketing API.
export const SECTORS = 8, ROWS = 16, COLS = 20;
export const PITCH_X = 12.2;                       // sector width incl. stairs, metres
const PRICES = [400, 500, 700, 900, 900, 700, 500, 400];  // sample prices, RSD

export const sectorX = s => (s - 4.5) * PITCH_X;
export const rowY = r => 1.9 + (r - 1) * 0.46;
export const rowZ = r => -53.75 - (r - 1) * 0.82;

export const seatId = (s, r, c) => `Z${s}-${r}-${c}`;
export const parseId = id => { const m = /^Z(\d)-(\d+)-(\d+)$/.exec(id); return m && { s: +m[1], r: +m[2], c: +m[3] }; };
export const price = s => PRICES[s - 1];

// Two exits are cut into the upper rows of Z2 and Z7.
export const TUNNELS = [{ s: 2, c0: 9, c1: 13, r0: 11, r1: 14 }, { s: 7, c0: 8, c1: 12, r0: 11, r1: 14 }];
const inTunnel = (s, r, c) => TUNNELS.some(t => t.s === s && c >= t.c0 && c <= t.c1 && r >= t.r0 && r <= t.r1);

// White seats spell ВОША across Z3..Z6.
const letters = {
  3: (c, v) => c <= 5 || (v <= 2 || v >= 10 || (v >= 5 && v <= 7)) && c < 17 || (c >= 13 && c <= 18 && ![0, 6, 12].includes(v)),
  4: (c, v) => (c <= 5 || c >= 14 || v <= 2 || v >= 10) && !((v === 0 || v === 12) && (c < 2 || c > 17)),
  5: (c, v) => c <= 4 || (c >= 8 && c <= 11) || c >= 15 || v <= 2,
  6: (c, v) => {
    const d = Math.abs(c - 9.5), w = 3.5 + (12 - v) / 12 * 6.2;
    return d <= w && !(v < 3 && d < w - 5) && !(v > 5 && v < 9 && d < 1.8);
  },
};
export const isWhite = (s, r, c) => {
  const v = r - 2;
  return !!letters[s] && v >= 0 && v <= 12 && letters[s](c - 1, v);
};

// Deterministic sample availability: small groups of sold seats.
const hash = (a, b, c) => { let h = a * 374761393 + b * 668265263 + c * 2147483647; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
const isTaken = (s, r, c) => hash(s, r, Math.floor((c + r) / 3)) < 0.13;

export const seats = [];
export const seatIndex = new Map();
for (let s = 1; s <= SECTORS; s++) for (let r = 1; r <= ROWS; r++) for (let c = 1; c <= COLS; c++) {
  if (inTunnel(s, r, c)) continue;
  const id = seatId(s, r, c);
  seatIndex.set(id, seats.length);
  seats.push({ id, s, r, c, x: sectorX(s) + (c - 10.5) * 0.53, y: rowY(r), z: rowZ(r), white: isWhite(s, r, c), taken: isTaken(s, r, c) });
}
export const label = q => `Z${q.s} · Red ${q.r} · Sedište ${q.c}`;
