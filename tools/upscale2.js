// Апскейл с обратной проекцией (iterative back-projection).
// Обычный lanczos на 2.5-3 крата мылит кожу. Здесь после увеличения картинку
// уменьшают обратно, сравнивают с оригиналом и возвращают разницу в увеличенную —
// и так несколько раз. Край и строчка держатся заметно лучше, выдумывания деталей нет.
const sharp = require('sharp'); sharp.cache(false);
const fs = require('fs'), path = require('path');
const A = p => path.join(__dirname, '..', 'assets', p);
const W = 2400, H = 1600, BOX_W = 2040, BOX_H = 1340, FLOOR = 1500;
const ITER = 8, STEP = 0.75;

// Catmull-Rom: даёт резче, чем билинейная, и без звона lanczos на повторных проходах
const k = t => { const a = Math.abs(t); return a < 1 ? 1.5 * a ** 3 - 2.5 * a * a + 1 : a < 2 ? -0.5 * a ** 3 + 2.5 * a * a - 4 * a + 2 : 0; };
function resample(src, sw, sh, dw, dh, ch) {
  const tmp = new Float32Array(dw * sh * ch), out = new Float32Array(dw * dh * ch);
  const fx = sw / dw, fy = sh / dh;
  const mk = (n, f) => { // веса: для каждого целевого пикселя 4 исходных
    const idx = new Int32Array(n * 4), wt = new Float32Array(n * 4);
    const s = Math.max(1, f); // при уменьшении берём шире, иначе алиасинг
    for (let i = 0; i < n; i++) {
      const c = (i + 0.5) * f - 0.5, b = Math.floor(c);
      let sum = 0;
      for (let j = -1; j <= 2; j++) { const w = k((c - (b + j)) / s); idx[i * 4 + j + 1] = b + j; wt[i * 4 + j + 1] = w; sum += w; }
      for (let j = 0; j < 4; j++) wt[i * 4 + j] /= sum || 1;
    }
    return { idx, wt };
  };
  const X = mk(dw, fx), Y = mk(dh, fy);
  for (let y = 0; y < sh; y++) for (let x = 0; x < dw; x++) for (let c = 0; c < ch; c++) {
    let v = 0;
    for (let j = 0; j < 4; j++) { const sx = Math.min(sw - 1, Math.max(0, X.idx[x * 4 + j])); v += X.wt[x * 4 + j] * src[(y * sw + sx) * ch + c]; }
    tmp[(y * dw + x) * ch + c] = v;
  }
  for (let y = 0; y < dh; y++) for (let x = 0; x < dw; x++) for (let c = 0; c < ch; c++) {
    let v = 0;
    for (let j = 0; j < 4; j++) { const sy = Math.min(sh - 1, Math.max(0, Y.idx[y * 4 + j])); v += Y.wt[y * 4 + j] * tmp[(sy * dw + x) * ch + c]; }
    out[(y * dw + x) * ch + c] = v;
  }
  return out;
}

async function bbox(buf) {
  const { data, info } = await sharp(buf).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  let x0 = info.width, y0 = info.height, x1 = 0, y1 = 0;
  for (let y = 0; y < info.height; y++) for (let x = 0; x < info.width; x++)
    if (data[(y * info.width + x) * 4 + 3] > 40) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  return { left: x0, top: y0, width: x1 - x0 + 1, height: y1 - y0 + 1 };
}

(async () => {
  for (const id of process.argv.slice(2)) {
    const file = A('clean-cut/' + id + '.png');
    if (!fs.existsSync(file)) { console.log(id, '— нет clean-cut, пропуск'); continue; }
    const cleaned = fs.readFileSync(file);
    const b = await bbox(cleaned);
    const s = Math.min(BOX_W / b.width, BOX_H / b.height);
    const w = Math.round(b.width * s), h = Math.round(b.height * s);
    const raw = await sharp(cleaned).extract(b).raw().toBuffer({ resolveWithObject: true });
    const sw = raw.info.width, sh = raw.info.height, N = sw * sh;
    // работаем с premultiplied: иначе цвет прозрачных пикселей лезет в край
    const src = new Float32Array(N * 4);
    for (let i = 0; i < N; i++) {
      const a = raw.data[i * 4 + 3] / 255;
      for (let c = 0; c < 3; c++) src[i * 4 + c] = raw.data[i * 4 + c] * a;
      src[i * 4 + 3] = raw.data[i * 4 + 3];
    }
    let up = resample(src, sw, sh, w, h, 4);
    let rms = 0;
    for (let it = 0; it < ITER; it++) {
      const down = resample(up, w, h, sw, sh, 4);
      const err = new Float32Array(N * 4);
      let e = 0;
      for (let i = 0; i < N * 4; i++) { err[i] = src[i] - down[i]; e += err[i] * err[i]; }
      rms = Math.sqrt(e / (N * 4));
      const back = resample(err, sw, sh, w, h, 4);
      for (let i = 0; i < w * h * 4; i++) up[i] += STEP * back[i];
    }
    const px = Buffer.alloc(w * h * 4);
    for (let i = 0; i < w * h; i++) {
      const a = Math.min(255, Math.max(0, up[i * 4 + 3]));
      px[i * 4 + 3] = Math.round(a);
      const inv = a > 0.5 ? 255 / a : 0;
      for (let c = 0; c < 3; c++) px[i * 4 + c] = Math.min(255, Math.max(0, Math.round(up[i * 4 + c] * inv)));
    }
    const bag = await sharp(px, { raw: { width: w, height: h, channels: 4 } }).png().toBuffer();
    const out = await sharp({ create: { width: W, height: H, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
      .composite([{ input: bag, left: Math.round((W - w) / 2), top: FLOOR - h }])
      .webp({ quality: 90, alphaQuality: 100, effort: 6 }).toBuffer();
    fs.writeFileSync(A('cutouts/' + id + '.webp'), out);
    console.log(id.padEnd(18), 'сумка ' + b.width + 'x' + b.height, '-> ' + w + 'x' + h, 'растяжение ' + s.toFixed(2) + 'x', 'остаток ' + rms.toFixed(2), Math.round(out.length / 1024) + 'KB');
  }
})();
