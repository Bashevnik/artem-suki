// Добавление новых вырезок (правки Артёма 22.11): исходник -> удаление фона -> чистка -> холст 2400x1600.
// Тот же конвейер, что prep/cutout/clean/clean2/normalize, но списком с абсолютными путями.
// ВАЖНО: @imgly и sharp нельзя грузить в одном процессе — нативные библиотеки конфликтуют
// (ERR_DLOPEN_FAILED). Поэтому шаги запускаются отдельно: node add-cuts.js prep|bg|fin
const STEP = process.argv[2] || 'all';
const sharp = STEP === 'bg' ? null : (() => { const s = require('sharp'); s.cache(false); return s; })();
const fs = require('fs'), path = require('path');
const A = p => path.join(__dirname, '..', 'assets', p);
const list = require('./new-cuts.json');

const W = 2400, H = 1600, BOX_W = 2040, BOX_H = 1340, FLOOR = 1500;

async function bbox(buf) {
  const { data, info } = await sharp(buf).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  let x0 = info.width, y0 = info.height, x1 = 0, y1 = 0;
  for (let y = 0; y < info.height; y++) for (let x = 0; x < info.width; x++) {
    if (data[(y * info.width + x) * 4 + 3] > 40) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  }
  return { left: x0, top: y0, width: x1 - x0 + 1, height: y1 - y0 + 1 };
}

// крупные связные области альфа-маски оставляем, мелкий мусор гасим
function keepBig(data, W2, H2) {
  const N = W2 * H2, lab = new Int32Array(N), areas = [0], q = new Int32Array(N);
  let next = 1;
  for (let i = 0; i < N; i++) {
    if (lab[i] || data[i * 4 + 3] <= 60) continue;
    let h = 0, t = 0; q[t++] = i; lab[i] = next; let a = 0;
    while (h < t) {
      const p = q[h++]; a++; const px = p % W2, py = (p / W2) | 0;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const nx = px + dx, ny = py + dy; if (nx < 0 || ny < 0 || nx >= W2 || ny >= H2) continue;
        const n = ny * W2 + nx; if (!lab[n] && data[n * 4 + 3] > 60) { lab[n] = next; q[t++] = n; }
      }
    }
    areas.push(a); next++;
  }
  const max = Math.max(...areas), keep = areas.map(a => a >= max * 0.04);
  for (let i = 0; i < N; i++) {
    if (data[i * 4 + 3] < 25) { data[i * 4 + 3] = 0; continue; }
    if (lab[i] && !keep[lab[i]]) data[i * 4 + 3] = 0;
  }
  return areas.length - 1;
}

// полупрозрачная дымка вдали от плотной области — в ноль
function dropHaze(data, W2, H2, R = 8) {
  const N = W2 * H2, solid = new Uint8Array(N), tmp = new Uint8Array(N), dil = new Uint8Array(N);
  for (let i = 0; i < N; i++) solid[i] = data[i * 4 + 3] > 140 ? 1 : 0;
  for (let y = 0; y < H2; y++) {
    let run = -1e9; for (let x = 0; x < W2; x++) { if (solid[y * W2 + x]) run = x; tmp[y * W2 + x] = x - run <= R ? 1 : 0; }
    run = 1e9; for (let x = W2 - 1; x >= 0; x--) { if (solid[y * W2 + x]) run = x; if (run - x <= R) tmp[y * W2 + x] = 1; }
  }
  for (let x = 0; x < W2; x++) {
    let run = -1e9; for (let y = 0; y < H2; y++) { if (tmp[y * W2 + x]) run = y; dil[y * W2 + x] = y - run <= R ? 1 : 0; }
    run = 1e9; for (let y = H2 - 1; y >= 0; y--) { if (tmp[y * W2 + x]) run = y; if (run - y <= R) dil[y * W2 + x] = 1; }
  }
  for (let i = 0; i < N; i++) if (!dil[i] && data[i * 4 + 3]) data[i * 4 + 3] = 0;
}

(async () => {
  for (const d of ['src-png', 'raw-cut', 'clean-cut', 'cutouts']) fs.mkdirSync(A(d), { recursive: true });

  if (STEP === 'prep') {
    for (const x of list) {
      const srcPng = A('src-png/' + x.id + '.png');
      if (fs.existsSync(srcPng)) continue;
      let im = sharp(x.src).rotate();
      if (x.crop) im = im.extract(x.crop);           // обрезка кадра до вырезки фона (например, убрать руку)
      await im.png().toFile(srcPng);
      console.log('prep', x.id);
    }
    return;
  }

  if (STEP === 'bg') {
    const { removeBackground } = require('@imgly/background-removal-node');
    for (const x of list) {
      const rawCut = A('raw-cut/' + x.id + '.png');
      if (fs.existsSync(rawCut)) continue;
      const t = Date.now();
      const blob = await removeBackground(new Blob([fs.readFileSync(A('src-png/' + x.id + '.png'))], { type: 'image/png' }), { model: 'medium', output: { format: 'image/png' } });
      fs.writeFileSync(rawCut, Buffer.from(await blob.arrayBuffer()));
      console.log('bg', x.id, ((Date.now() - t) / 1000).toFixed(1) + 's');
    }
    return;
  }

  const tiles = [];
  for (const x of list) {
    const t0 = Date.now();
    const rawCut = A('raw-cut/' + x.id + '.png');
    const { data, info } = await sharp(rawCut).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    const comps = keepBig(data, info.width, info.height);
    dropHaze(data, info.width, info.height);
    const cleaned = await sharp(data, { raw: { width: info.width, height: info.height, channels: 4 } }).png().toBuffer();
    fs.writeFileSync(A('clean-cut/' + x.id + '.png'), cleaned);

    const b = await bbox(cleaned);
    const s = Math.min(BOX_W / b.width, BOX_H / b.height);
    const w = Math.round(b.width * s), h = Math.round(b.height * s);
    const bag = await sharp(cleaned).extract(b).resize(w, h, { kernel: 'lanczos3' }).png().toBuffer();
    const out = await sharp({ create: { width: W, height: H, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
      .composite([{ input: bag, left: Math.round((W - w) / 2), top: FLOOR - h }])
      .webp({ quality: 88, alphaQuality: 100, effort: 5 }).toBuffer();
    fs.writeFileSync(A('cutouts/' + x.id + '.webp'), out);
    tiles.push({ id: x.id, jpg: await sharp(out).flatten({ background: '#e8e1d6' }).resize(600, 400).jpeg({ quality: 78 }).toBuffer() });
    console.log(x.id.padEnd(20), 'bag ' + b.width + 'x' + b.height, 'parts ' + comps, Math.round(out.length / 1024) + 'KB', ((Date.now() - t0) / 1000).toFixed(1) + 's');
  }
  const cols = 3, rows = Math.ceil(tiles.length / cols);
  await sharp({ create: { width: cols * 600, height: rows * 400, channels: 3, background: '#e8e1d6' } })
    .composite(tiles.map((t, i) => ({ input: t.jpg, left: (i % cols) * 600, top: Math.floor(i / cols) * 400 })))
    .jpeg({ quality: 80 }).toFile(A('review-new.jpg'));
  console.log('review:', A('review-new.jpg'), '\norder:', tiles.map(t => t.id).join(', '));
})().catch(e => { console.error(e); process.exit(1); });
