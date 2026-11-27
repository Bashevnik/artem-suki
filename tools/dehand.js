// Убрать руку/рукав с вырезки. Рукав — светло-серая связная область, выходящая за верхний
// край кадра; блики на коже такие же по цвету, но отдельными пятнами, поэтому идём по связности.
// Запуск: node dehand.js <id>
const sharp = require('sharp'); sharp.cache(false);
const fs = require('fs'), path = require('path');
const A = p => path.join(__dirname, '..', 'assets', p);
const W2 = 2400, H2 = 1600, BOX_W = 2040, BOX_H = 1340, FLOOR = 1500;

const id = process.argv[2];
if (!id) throw new Error('нужен id, например cambridge-chocolate');

(async () => {
  const src = A('clean-cut/' + id + '.png');
  if (!fs.existsSync(A('clean-cut/_' + id + '.orig.png'))) fs.copyFileSync(src, A('clean-cut/_' + id + '.orig.png'));
  const { data, info } = await sharp(A('clean-cut/_' + id + '.orig.png')).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const W = info.width, H = info.height, N = W * H;

  // 1. маска «ткань»: кожа тёплая (красного заметно больше синего), ткань нейтральная или холодная.
  // Берём именно это, а не светлоту: в тени рукав тёмный, но всё равно нейтральный.
  // Теплоту нормируем на яркость: в тени у кожи абсолютная разница мала, а доля остаётся большой.
  const WARM = +(process.argv[3] || 0.12);
  const fabric = new Uint8Array(N);
  for (let i = 0; i < N; i++) {
    if (!data[i * 4 + 3]) continue;
    const r = data[i * 4], g = data[i * 4 + 1], b = data[i * 4 + 2];
    const mx = Math.max(r, g, b);
    if (mx > 24 && (r - b) / mx <= WARM) fabric[i] = 1;
  }

  // 2. связные области маски; удаляем те, что выходят за верхний край кадра — это и есть рука
  const lab = new Int32Array(N), q = new Int32Array(N);
  let next = 1; const touchTop = [false], area = [0];
  for (let i = 0; i < N; i++) {
    if (lab[i] || !fabric[i]) continue;
    let h = 0, t = 0; q[t++] = i; lab[i] = next;
    let a = 0, top = false;
    while (h < t) {
      const p = q[h++]; a++;
      const px = p % W, py = (p / W) | 0;
      if (py <= 1) top = true;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const nx = px + dx, ny = py + dy;
        if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
        const n2 = ny * W + nx;
        if (!lab[n2] && fabric[n2]) { lab[n2] = next; q[t++] = n2; }
      }
    }
    area.push(a); touchTop.push(top); next++;
  }
  const kill = new Uint8Array(next);
  for (let k = 1; k < next; k++) if (touchTop[k] && area[k] > 500) kill[k] = 1;
  const killed = area.reduce((s, a, k) => s + (kill[k] ? a : 0), 0);

  // 3. гасим область руки и расширяем на 3 px, чтобы снять серую кайму по краю
  const del = new Uint8Array(N);
  for (let i = 0; i < N; i++) if (lab[i] && kill[lab[i]]) del[i] = 1;
  const R = 3, tmp = new Uint8Array(N), dil = new Uint8Array(N);
  for (let y = 0; y < H; y++) {
    let run = -1e9; for (let x = 0; x < W; x++) { if (del[y * W + x]) run = x; tmp[y * W + x] = x - run <= R ? 1 : 0; }
    run = 1e9; for (let x = W - 1; x >= 0; x--) { if (del[y * W + x]) run = x; if (run - x <= R) tmp[y * W + x] = 1; }
  }
  for (let x = 0; x < W; x++) {
    let run = -1e9; for (let y = 0; y < H; y++) { if (tmp[y * W + x]) run = y; dil[y * W + x] = y - run <= R ? 1 : 0; }
    run = 1e9; for (let y = H - 1; y >= 0; y--) { if (tmp[y * W + x]) run = y; if (run - y <= R) dil[y * W + x] = 1; }
  }
  for (let i = 0; i < N; i++) if (dil[i]) data[i * 4 + 3] = 0;

  // 3б. после удаления руки остаются мелкие ошмётки — оставляем только крупные связные области
  const lab2 = new Int32Array(N), areas2 = [0];
  let next2 = 1;
  for (let i = 0; i < N; i++) {
    if (lab2[i] || data[i * 4 + 3] <= 60) continue;
    let h = 0, t = 0; q[t++] = i; lab2[i] = next2; let a = 0;
    while (h < t) {
      const p = q[h++]; a++;
      const px = p % W, py = (p / W) | 0;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const nx = px + dx, ny = py + dy;
        if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
        const n2 = ny * W + nx;
        if (!lab2[n2] && data[n2 * 4 + 3] > 60) { lab2[n2] = next2; q[t++] = n2; }
      }
    }
    areas2.push(a); next2++;
  }
  const big = Math.max(...areas2);
  let specks = 0;
  for (let i = 0; i < N; i++) {
    if (data[i * 4 + 3] < 25) { data[i * 4 + 3] = 0; continue; }
    if (lab2[i] && areas2[lab2[i]] < big * 0.04) { data[i * 4 + 3] = 0; specks++; }
  }
  console.log('  ошмётков убрано:', specks, 'px, областей было', next2 - 1);

  const png = await sharp(data, { raw: { width: W, height: H, channels: 4 } }).png().toBuffer();
  fs.writeFileSync(src, png);

  // 4. заново вписываем в холст 2400x1600
  const { data: d2 } = await sharp(png).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  let x0 = W, y0 = H, x1 = 0, y1 = 0;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    if (d2[(y * W + x) * 4 + 3] > 40) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  }
  const box = { left: x0, top: y0, width: x1 - x0 + 1, height: y1 - y0 + 1 };
  const s = Math.min(BOX_W / box.width, BOX_H / box.height);
  const w = Math.round(box.width * s), h = Math.round(box.height * s);
  const bag = await sharp(png).extract(box).resize(w, h, { kernel: 'lanczos3' }).png().toBuffer();
  const out = await sharp({ create: { width: W2, height: H2, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
    .composite([{ input: bag, left: Math.round((W2 - w) / 2), top: FLOOR - h }])
    .webp({ quality: 88, alphaQuality: 100, effort: 5 }).toBuffer();
  fs.writeFileSync(A('cutouts/' + id + '.webp'), out);

  console.log(id, '| областей ткани:', next - 1, '| удалено пикселей руки:', killed,
    '| сумка на кадре:', box.width + 'x' + box.height, '|', Math.round(out.length / 1024) + 'KB');
})().catch(e => { console.error(e); process.exit(1); });
