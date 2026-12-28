// Where the stands are in the photo. Points are [face, x, y] in 1400 px cube-face pixels:
// f = west (front), r = north, b = east, l = south. Each line runs along a real staircase, top then bottom.
/** The tripod leaned about 2.7 degrees to the south; the whole photo is turned back by that much. */
export const LEVEL = 2.7;
const ct = Math.cos(LEVEL * Math.PI / 180), st = Math.sin(LEVEL * Math.PI / 180);
export const level = ([x, y, z]) => { const n = Math.hypot(x, y, z); return [(x * ct - y * st) / n, (x * st + y * ct) / n, z / n]; };
const dir = ([face, x, y]) => {
  const a = (x - 700) / 700, b = (700 - y) / 700;
  return level({ f: [a, b, -1], r: [1, b, a], b: [-a, b, 1], l: [-1, b, -a] }[face]);
};
const lines = {
  W: [[['l', 1283, 612], ['l', 1180, 668]], [['l', 1392, 611], ['l', 1240, 672]], [['f', 272, 630], ['f', 140, 684]], [['f', 478, 654], ['f', 462, 694]], [['f', 736, 675], ['f', 746, 712]], [['f', 945, 680], ['f', 1010, 727]], [['f', 1140, 682], ['f', 1240, 740]], [['f', 1295, 690], ['f', 1398, 746]]],
  E: [[['r', 1227, 702], ['r', 1180, 734]], [['b', 118, 688], ['b', 52, 726]], [['b', 380, 671], ['b', 347, 709]], [['b', 635, 656], ['b', 638, 692]], [['b', 870, 643], ['b', 905, 677]], [['b', 1100, 631], ['b', 1160, 664]], [['l', 50, 618], ['l', 107, 652]]],
};
export const STANDS = {
  W: { name: 'Zapad', letter: 'Z', rows: 21, cols: 27, yaw: 0, info: '4.302 mesta, jedina natkrivena tribina.' },
  N: { name: 'Sever', yaw: 90, info: '3.994 mesta, završena 1991. Cena za sever nije u zvaničnom cenovniku.' },
  E: { name: 'Istok', letter: 'I', rows: 11, cols: 42, yaw: 180, info: '2.772 mesta naspram zapada.' },
  S: { name: 'Jug', yaw: 270, info: '3.480 mesta, samo za gostujuće navijače. Na fotografiji je stara tribina, pre obnove 2013.' },
};
for (const k of ['W', 'E']) STANDS[k].sectors = lines[k].slice(1).map((right, i) => {
  const L = lines[k][i], c = [L[0], right[0], right[1], L[1]].map(dir);
  const m = [0, 1, 2].map(j => c.reduce((s, v) => s + v[j], 0) / 4);
  return { n: i + 1, corners: c, mid: m, yaw: Math.atan2(m[0], -m[2]) * 180 / Math.PI };
});
const hash = (a, b, c) => { let h = a * 374761393 + b * 668265263 + c * 1274126177; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
/** Example availability: differs per match, always the same for one match. */
export const isTaken = (st, s, r, c, m) => (hash(s + (st === 'E' ? 20 : 0), r, Math.floor((c + r) / 3)) * 7.13 + m * .37) % 1 < .12;
