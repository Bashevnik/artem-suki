// Проверка геометрической маски «тонких частей» сумки: ручки, плечевой ремень, стяжки.
// Нужна для доп. цвета на однотонных фото, где по цвету вторую кожу не отделить.
// Приём: морфологическое размыкание силуэта диском радиуса r. Корпус толстый и остаётся,
// ремни тонкие и исчезают; их и красим во второй цвет.
const sharp = require('sharp'); sharp.cache(false);
const fs = require('fs'), path = require('path');
const A = p => path.join(__dirname, '..', 'assets', p);
const OUT = process.env.OUT || path.join(require('os').tmpdir(), 'trim');

// чамферное расстояние до ближайшего нуля маски (приближение евклидова, ошибка ~2%)
function distance(mask, W, H) {
  const BIG = 1e9, D = new Float32Array(W * H);
  const a = 0.95509, b = 1.36930;   // веса чамфера 5-7-11, нормированные
  for (let i = 0; i < W * H; i++) D[i] = mask[i] ? BIG : 0;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x; if (!D[i]) continue;
    let v = D[i];
    if (x > 0) v = Math.min(v, D[i - 1] + a);
    if (y > 0) v = Math.min(v, D[i - W] + a);
    if (x > 0 && y > 0) v = Math.min(v, D[i - W - 1] + b);
    if (x < W - 1 && y > 0) v = Math.min(v, D[i - W + 1] + b);
    D[i] = v;
  }
  for (let y = H - 1; y >= 0; y--) for (let x = W - 1; x >= 0; x--) {
    const i = y * W + x; if (!D[i]) continue;
    let v = D[i];
    if (x < W - 1) v = Math.min(v, D[i + 1] + a);
    if (y < H - 1) v = Math.min(v, D[i + W] + a);
    if (x < W - 1 && y < H - 1) v = Math.min(v, D[i + W + 1] + b);
    if (x > 0 && y < H - 1) v = Math.min(v, D[i + W - 1] + b);
    D[i] = v;
  }
  return D;
}

function trimMask(alpha, W, H, r) {
  const m = new Uint8Array(W * H);
  for (let i = 0; i < W * H; i++) m[i] = alpha[i] > 60 ? 1 : 0;
  const D = distance(m, W, H);
  const core = new Uint8Array(W * H);          // сердцевина: толстые места
  for (let i = 0; i < W * H; i++) core[i] = D[i] >= r ? 0 : 1;   // инвертируем: 0 там, где толсто
  const D2 = distance(core, W, H);             // расстояние до ближайшего толстого места
  const trim = new Uint8Array(W * H);
  for (let i = 0; i < W * H; i++) trim[i] = m[i] && D2[i] > r ? 1 : 0;
  // если ремни лежат на корпусе и силуэт их не выдаёт, тонких частей почти нет.
  // тогда вторым цветом красим кант по краю силуэта: это тоже отделка.
  let n = 0; for (let i = 0; i < W * H; i++) n += trim[i];
  let area = 0; for (let i = 0; i < W * H; i++) area += m[i];
  if (area && n / area < 0.05) {
    const e = Math.max(2, r * 0.22);
    for (let i = 0; i < W * H; i++) if (m[i] && D[i] <= e) trim[i] = 1;
  }
  return trim;
}

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const ids = process.argv.slice(2);
  for (const id of ids) {
    const f = A('cutouts/' + id + '.webp');
    if (!fs.existsSync(f)) { console.log(id, '— нет вырезки'); continue; }
    const { data, info } = await sharp(f).ensureAlpha().resize({ width: 900, fit: 'inside' }).raw().toBuffer({ resolveWithObject: true });
    const W = info.width, H = info.height, al = new Uint8Array(W * H);
    let x0 = W, y0 = H, x1 = 0, y1 = 0;
    for (let i = 0; i < W * H; i++) { al[i] = data[i * 4 + 3]; if (al[i] > 60) { const x = i % W, y = (i / W) | 0; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; } }
    const bagH = y1 - y0 + 1, r = Math.max(4, Math.round(bagH * (+process.env.R || 0.045)));
    const trim = trimMask(al, W, H, r);
    let n = 0; for (let i = 0; i < W * H; i++) if (trim[i]) n++;
    // показываем: корпус как есть, тонкие части залиты красным
    const vis = Buffer.from(data);
    for (let i = 0; i < W * H; i++) if (trim[i]) { vis[i * 4] = 230; vis[i * 4 + 1] = 40; vis[i * 4 + 2] = 40; }
    await sharp(vis, { raw: { width: W, height: H, channels: 4 } }).flatten({ background: '#efe9e0' }).jpeg({ quality: 82 }).toFile(path.join(OUT, id + '.jpg'));
    console.log(id.padEnd(20), 'r=' + r, 'тонких пикселей ' + (100 * n / ((x1 - x0 + 1) * bagH)).toFixed(1) + '% от габарита');
  }
  console.log('картинки:', OUT);
})();
