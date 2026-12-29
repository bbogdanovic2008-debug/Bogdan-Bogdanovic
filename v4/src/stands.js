// The stands, measured on the aerial photo in 1280 x 720 units along the real staircases.
// Each staircase is [top x, y, bottom x, y] as seen from the pitch, from left to right. "bend" is a point on the
// top and bottom edge halfway through a sector, for the curved ends.
const lines = {
  W: { s: [[306, 246, 348, 288], [356, 240, 379, 281], [443, 233, 461, 264], [517, 220, 534, 247], [586, 207, 602, 234], [648, 195, 665, 220], [710, 183, 730, 209], [752, 176, 772, 200]] },
  N: { s: [[793, 165, 787, 196], [857, 174, 849, 203], [941, 188, 922, 215], [1035, 215, 1000, 241], [1094, 246, 1031, 266], [1112, 279, 1040, 290]],
    bend: [[825, 167, 818, 199], [900, 180, 886, 208], [990, 199, 962, 226], [1068, 229, 1017, 252], [1106, 262, 1037, 278]] },
  E: { s: [[1046, 327, 1006, 325], [996, 354, 960, 350], [928, 377, 891, 371], [849, 404, 813, 398], [768, 432, 738, 423], [670, 466, 641, 456], [506, 502, 504, 487]],
    bend: [null, null, null, null, null, [589, 488, 573, 475]] },
  S: { s: [[177, 385, 240, 388], [172, 327, 258, 350], [208, 285, 283, 312], [262, 251, 318, 281]], bend: [[172, 356, 246, 369], [188, 305, 270, 331], [232, 265, 299, 295]] },
};
export const STANDS = {
  W: { name: 'Zapad', letter: 'Z', rows: 21, cols: 27, yaw: 0, chip: [566, 268], info: '4.302 mesta, jedina natkrivena tribina.' },
  N: { name: 'Sever', letter: 'S', rows: 22, cols: 36, yaw: 90, chip: [985, 232], info: '3.994 mesta. Sever nije u cenovniku kluba za ovu sezonu, pa su karte i cene ovde primer.' },
  E: { name: 'Istok', letter: 'I', rows: 11, cols: 42, yaw: 180, chip: [842, 412], info: '2.772 mesta preko puta zapadne tribine.' },
  S: { name: 'Jug', letter: 'J', rows: 20, cols: 40, yaw: 270, chip: [222, 338], info: '3.480 mesta, samo za gostujuće navijače. Cene za jug su primer.' },
};
const curve = (a, m, b, t) => { const c = 1 - t; return [0, 1].map(i => m ? c * c * a[i] + 2 * c * t * (2 * m[i] - (a[i] + b[i]) / 2) + t * t * b[i] : c * a[i] + t * b[i]); };
for (const k in STANDS) {
  const st = STANDS[k], { s, bend = [] } = lines[k];
  st.sectors = s.slice(1).map((R, i) => {
    const L = s[i], b = bend[i], tm = b && b.slice(0, 2), bm = b && b.slice(2);
    /** Point in the photo: u 0..1 left to right, v 0..1 from the lowest row up. */
    const at = (u, v) => { const t = curve(L.slice(0, 2), tm, R.slice(0, 2), u), o = curve(L.slice(2), bm, R.slice(2), u); return [o[0] + (t[0] - o[0]) * v, o[1] + (t[1] - o[1]) * v]; };
    const n = b ? 8 : 1, e = v => Array.from({ length: n + 1 }, (_, j) => at(j / n, v));
    return { n: i + 1, at, outline: [...e(0), ...e(1).reverse()], mid: at(.5, .5) };
  });
  const p = st.sectors.flatMap(q => q.outline), x = p.map(q => q[0]), y = p.map(q => q[1]);
  st.box = [Math.min(...x), Math.min(...y), Math.max(...x), Math.max(...y)];
}
export const byLetter = l => Object.keys(STANDS).find(k => STANDS[k].letter === l);
const hash = (a, b, c) => { let h = a * 374761393 + b * 668265263 + c * 1274126177; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
/** Example availability: differs per match, always the same for one match. */
export const isTaken = (st, s, r, c, m) => (hash(s + { W: 0, E: 20, N: 40, S: 60 }[st], r, Math.floor((c + r) / 3)) * 7.13 + m * .37) % 1 < .12;
