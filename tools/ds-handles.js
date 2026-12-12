// Ручки DS (зелёная) лежали на почти чёрной куртке, и вырезание съело часть ручек,
// а часть куртки оставило. Здесь область ручек классифицируем заново по цвету:
// класс «кожа» берём с уцелевших участков ручки, класс «фон» — с того, что уже вырезано.
const sharp = require('sharp'); sharp.cache(false);
const fs = require('fs'), path = require('path');
const SRC = path.join(__dirname, '..', 'assets', 'src-png', 'ds-green.png'); // кадр из ТЗ, именно по нему делалась вырезка
const CUT = path.join(__dirname, '..', 'assets', 'clean-cut', 'ds-green.png');
const ROI = { x0: 180, y0: 468, x1: 565, y1: 652 };
const DEBUG = process.argv.includes('--debug');

const mean = a => a.reduce((s, v) => s + v, 0) / Math.max(1, a.length);

(async () => {
  const photo = await sharp(SRC).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const cut = await sharp(CUT).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const W = cut.info.width, H = cut.info.height;
  if (photo.info.width !== W || photo.info.height !== H) throw new Error('размеры не совпали: ' + photo.info.width + 'x' + photo.info.height);
  const P = photo.data, C = cut.data;

  // обучающие выборки внутри области
  const leather = [], back = [];
  for (let y = ROI.y0; y <= ROI.y1; y++) for (let x = ROI.x0; x <= ROI.x1; x++) {
    const i = (y * W + x) * 4, a = C[i + 3];
    const px = [P[i], P[i + 1], P[i + 2]];
    if (a > 240) leather.push(px); else if (a < 10) back.push(px);
  }
  const stat = s => {
    const m = [0, 1, 2].map(k => mean(s.map(p => p[k])));
    const v = [0, 1, 2].map(k => Math.max(36, mean(s.map(p => (p[k] - m[k]) ** 2))));
    return { m, v };
  };
  const L = stat(leather), B = stat(back);
  console.log('кожа', L.m.map(Math.round).join(','), 'фон', B.m.map(Math.round).join(','), 'точек', leather.length, back.length);
  const d2 = (px, s) => [0, 1, 2].reduce((t, k) => t + (px[k] - s.m[k]) ** 2 / s.v[k], 0);

  // 1. первичная классификация
  const w = ROI.x1 - ROI.x0 + 1, h = ROI.y1 - ROI.y0 + 1, N = w * h;
  const m = new Uint8Array(N);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    // усредняем 3x3: иначе шум тёмного кадра рвёт край на зубцы
    const px = [0, 1, 2].map(k => {
      let t = 0, n = 0;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { t += P[((y + ROI.y0 + dy) * W + x + ROI.x0 + dx) * 4 + k]; n++; }
      return t / n;
    });
    // кожа ручки тёплая (R>=B), куртка холодная (B>R) — различимо даже в тени;
    // зелёная кожа сумки тоже «холодная», её бережёт проверка на перевес зелёного
    const lum = 0.3 * px[0] + 0.59 * px[1] + 0.11 * px[2];
    const warm = px[0] - px[2] >= 2 && px[0] >= px[1] - 3;
    const coat = px[2] - px[0] >= 3 && px[1] - Math.max(px[0], px[2]) < 10 && lum < 90;
    const had = C[((y + ROI.y0) * W + x + ROI.x0) * 4 + 3] >= 200;
    m[y * w + x] = warm || (had && !coat) ? 1 : 0;
  }
  // 2. чистка: открытие, затем закрытие 1 пиксель
  const morph = (src, keep, r) => {
    const out = new Uint8Array(N);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      let n = 0, t = 0;
      for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
        const yy = y + dy, xx = x + dx; if (yy < 0 || xx < 0 || yy >= h || xx >= w) continue;
        t++; n += src[yy * w + xx];
      }
      out[y * w + x] = keep === 'open' ? (n === t ? 1 : 0) : (n > 0 ? 1 : 0);
    }
    return out;
  };
  let mm = morph(morph(m, 'open', 1), 'close', 3);
  mm = morph(mm, 'open', 2);
  mm = morph(mm, 'close', 1);
  // 3. оставляем только куски, которые касаются уже вырезанной сумки или крупные
  const lab = new Int32Array(N).fill(-1); let comps = [];
  for (let s = 0; s < N; s++) {
    if (!mm[s] || lab[s] >= 0) continue;
    const id = comps.length, st = [s]; lab[s] = id; let size = 0, touch = false;
    while (st.length) {
      const p = st.pop(); size++;
      const x = p % w, y = (p / w) | 0;
      if (C[((y + ROI.y0) * W + x + ROI.x0) * 4 + 3] > 200) touch = true;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const xx = x + dx, yy = y + dy; if (xx < 0 || yy < 0 || xx >= w || yy >= h) continue;
        const q = yy * w + xx; if (mm[q] && lab[q] < 0) { lab[q] = id; st.push(q); }
      }
    }
    comps.push({ size, touch });
  }
  for (let p = 0; p < N; p++) { const c = comps[lab[p]]; if (lab[p] >= 0 && !(c.touch && c.size > 60 || c.size > 4000)) mm[p] = 0; }
  console.log('кусков', comps.length, 'оставлено', comps.filter(c => c.touch || c.size > 1500).length);

  mm = morph(mm, 'open', 2); // снимаем тёмную кайму куртки по краю ручки
  // 4. мягкий край: альфа = 255 внутри, плавно к 0 на границе
  const out = Buffer.from(C);
  const blur = new Float32Array(N);
  const R = 3;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let n = 0, t = 0;
    for (let dy = -R; dy <= R; dy++) for (let dx = -R; dx <= R; dx++) {
      const yy = y + dy, xx = x + dx; if (yy < 0 || xx < 0 || yy >= h || xx >= w) continue;
      t++; n += mm[yy * w + xx];
    }
    blur[y * w + x] = n / t;
  }
  let changed = 0;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = ((y + ROI.y0) * W + x + ROI.x0) * 4;
    // растягиваем средние значения, чтобы край был мягким, но не размазанным
    const a = Math.round(255 * Math.min(1, Math.max(0, (blur[y * w + x] - 0.28) / 0.44)));
    if (Math.abs(a - C[i + 3]) > 8) changed++;
    // цвет берём из фотографии только там, где пиксель добавили: в остальном
    // остаётся уже вычищенный цвет вырезки, иначе видно прямоугольник области
    if (C[i + 3] < 200) { out[i] = P[i]; out[i + 1] = P[i + 1]; out[i + 2] = P[i + 2]; }
    out[i + 3] = a;
  }
  // остаток молнии куртки между ручками
  for (let y = 588; y < 646; y++) for (let x = 262; x < 282; x++) out[(y * W + x) * 4 + 3] = 0;
  console.log('перекрашено пикселей', changed);
  const file = DEBUG ? path.join(__dirname, '..', 'assets', 'clean-cut', '_ds-green.test.png') : CUT;
  await sharp(out, { raw: { width: W, height: H, channels: 4 } }).png().toFile(file);
  console.log('записано', file);
})();
