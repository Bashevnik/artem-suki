// Бирки с тиснением производителя на кадрах: надпись на сайте не показываем (бирка остаётся, но пустая).
// Многоугольники — в пикселях исходника, чуть внутри краёв бирки: заливка берёт цвет с границы.
// Пользуются photos.js (галереи) и home-cuts.js (вырезки): load(sharp, файл) → картинка sharp с ретушью.
const G = 'Сафари синии+табак/Сафари синии+табак/табак+тс', K = 'Сафари черныи/Сафари черныи/черная';
const TAGS = {
  // оттиск прямо на клапане Практика
  'Сумка мессенджер/Практик/виски1.jpeg': [[[278, 221], [323, 222], [323, 264], [279, 262]]],
  [`${G}1.jpeg`]: [[[399, 276], [415, 275], [418, 281], [426, 281], [428, 275], [446, 276], [449, 318], [399, 319]]],
  [`${G}3.jpeg`]: [[[193, 381], [203, 380], [206, 385], [210, 380], [229, 382], [236, 404], [201, 411]]],
  [`${G}4.jpeg`]: [[[269, 158], [280, 156], [285, 162], [276, 180], [266, 173]]],
  [`${G}5.jpeg`]: [[[318, 244], [329, 251], [334, 257], [343, 253], [354, 268], [344, 282], [329, 299], [322, 297], [305, 281], [305, 266]]],
  // подвесная бирка «Трансформера»
  'Сумка-Трансформер/Сумка-Трансформер/3синии+табак.JPG': [[[448, 802], [501, 793], [499, 862], [451, 880]]],
  'Сумка-Трансформер/Сумка-Трансформер/5синии+табак.JPG': [[[321, 730], [346, 725], [366, 740], [376, 765], [336, 782]]],
  [`${K}1.jpg`]: [[[522, 447], [545, 446], [550, 455], [562, 456], [566, 448], [590, 455], [594, 468], [560, 511], [500, 503]]],
  [`${K}2.jpg`]: [[[862, 551], [883, 556], [911, 600], [920, 621], [891, 622], [887, 599], [868, 572]]],
  [`${K}3.jpg`]: [[[68, 405], [77, 405], [74, 455], [63, 450]]],
  [`${K}4.jpg`]: [[[148, 444], [170, 424], [183, 420], [201, 405], [196, 432], [188, 445], [152, 466], [143, 468]]],
  [`${K}6.jpg`]: [[[483, 531], [494, 535], [500, 540], [512, 542], [505, 577], [473, 572]]],
  'Сафари черныи+шоколад/Сафари черныи+шоколад/шок+черн1.jpg': [[[848, 506], [860, 503], [868, 508], [880, 506], [892, 515], [918, 540], [925, 558], [866, 562], [856, 546]]],
};

const inside = (poly, x, y) => {
  let c = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i], [xj, yj] = poly[j];
    if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) c = !c;
  }
  return c;
};

// заливка многоугольника цветом кожи с его границы и лёгкое зерно, чтобы пятно не было гладким
function blank(d, W, ch, poly) {
  const xs = poly.map(p => p[0]), ys = poly.map(p => p[1]), mask = [];
  for (let y = Math.min(...ys); y <= Math.max(...ys); y++)
    for (let x = Math.min(...xs); x <= Math.max(...xs); x++) if (inside(poly, x + 0.5, y + 0.5)) mask.push((y * W + x) * ch);
  const set = new Set(mask), sum = [0, 0, 0];
  let n = 0;
  for (const p of mask) for (const q of [p - ch, p + ch, p - W * ch, p + W * ch]) if (!set.has(q)) { n++; for (let c = 0; c < 3; c++) sum[c] += d[q + c]; }
  const v = mask.map(() => sum.map(s => s / n)), at = new Map(mask.map((p, k) => [p, k]));
  const get = (p, c) => { const k = at.get(p); return k === undefined ? d[p + c] : v[k][c]; };
  for (let it = 0; it < 400; it++) mask.forEach((p, k) => { for (let c = 0; c < 3; c++) v[k][c] = (get(p - ch, c) + get(p + ch, c) + get(p - W * ch, c) + get(p + W * ch, c)) / 4; });
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647 - 0.5);
  mask.forEach((p, k) => { const g = (rnd() + rnd()) * 9; for (let c = 0; c < 3; c++) d[p + c] = Math.max(0, Math.min(255, Math.round(v[k][c] + g))); });
}

exports.load = async (sharp, file) => {
  const norm = file.normalize('NFC').replace(/\\/g, '/');
  const key = Object.keys(TAGS).find(k => norm.endsWith(k.normalize('NFC')));
  if (!key) return sharp(file).rotate();
  const { data, info } = await sharp(file).rotate().removeAlpha().raw().toBuffer({ resolveWithObject: true });
  for (const poly of TAGS[key]) blank(data, info.width, info.channels, poly);
  return sharp(data, { raw: { width: info.width, height: info.height, channels: info.channels } });
};
exports.TAGS = TAGS;
