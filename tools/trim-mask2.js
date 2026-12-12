// Маска отделки: какие части сумки красятся дополнительным цветом.
//
// Раньше маску считал браузер прямо на лету: двухцветные фото делил k-means по цвету,
// однотонные — геометрией силуэта. Край выходил рваный, «ёлочкой». Теперь маска
// считается здесь, один раз, аккуратно, и кладётся рядом с фото: concept/img/k/<id>.webp.
//
// Решение дизайнера (одинаковое для всех моделей):
//   основной цвет  — корпус: большие панели, клапан, карманы, боковины, задняя стенка;
//   дополнительный — вся «обвязка»: ручки, плечевой ремень, канты и окантовка,
//                    донные накладки и уголки, хлястики, шлёвки, язычки.
// Где фото двухцветное, обе части видны по цвету. Где кожа одна, отделку выдаёт
// геометрия: ручки и ремни тонкие, корпус толстый.
//
// Запуск:  node trim-mask2.js [id…]      без аргументов — все сумки
//          node trim-mask2.js --sheet    ещё и контрольные листы в scratchpad

const sharp = require('sharp'); sharp.cache(false);
const fs = require('fs'), path = require('path');
const C = p => path.join(__dirname, '..', 'concept', p);
const CFG = path.join(__dirname, 'trim.json');
const cfg = fs.existsSync(CFG) ? JSON.parse(fs.readFileSync(CFG, 'utf8')) : {};
const SHEET = process.argv.includes('--sheet');
const OUT = 'C:/Users/alexbashevnik/AppData/Local/Temp/claude/3cbd6531112fd0df/5f41baa2-5e05-4145-86ba-2ac348c6759d/scratchpad/trim/';

/* ---------- цвет ---------- */
const LIN = new Float32Array(256);
for (let i = 0; i < 256; i++) { const c = i / 255; LIN[i] = c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); }
const fl = t => t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116;
function toLab(data) {
  const n = data.length / 4, out = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    if (data[i * 4 + 3] < 40) { out[i * 3] = NaN; continue; }
    const r = LIN[data[i * 4]], g = LIN[data[i * 4 + 1]], b = LIN[data[i * 4 + 2]];
    const x = fl((r * 0.4124 + g * 0.3576 + b * 0.1805) / 0.95047), y = fl(r * 0.2126 + g * 0.7152 + b * 0.0722), z = fl((r * 0.0193 + g * 0.1192 + b * 0.9505) / 1.08883);
    out[i * 3] = 116 * y - 16; out[i * 3 + 1] = 500 * (x - y); out[i * 3 + 2] = 200 * (y - z);
  }
  return out;
}

/* ---------- морфология и связность ---------- */
function box(src, W, H, r, cmp) {    // cmp: 'min' эрозия, 'max' дилатация, число — порог большинства
  const tmp = new Uint8Array(W * H), out = new Uint8Array(W * H);
  const pass = (a, b, stride, n, len) => {
    for (let o = 0; o < n; o++) {
      let s = 0;
      for (let i = 0; i <= r && i < len; i++) s += a[o * (stride === 1 ? len : 1) + i * stride];
      for (let i = 0; i < len; i++) {
        const base = stride === 1 ? o * len : o;
        if (i + r < len) { if (i > 0) s += a[base + (i + r) * stride]; }
        if (i - r - 1 >= 0) s -= a[base + (i - r - 1) * stride];
        b[base + i * stride] = s;
      }
    }
  };
  // честнее и проще: прямой подсчёт по окну через интегральное изображение
  const I = new Int32Array((W + 1) * (H + 1));
  for (let y = 0; y < H; y++) { let row = 0; for (let x = 0; x < W; x++) { row += src[y * W + x]; I[(y + 1) * (W + 1) + x + 1] = I[y * (W + 1) + x + 1] + row; } }
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const x0 = Math.max(0, x - r), y0 = Math.max(0, y - r), x1 = Math.min(W - 1, x + r), y1 = Math.min(H - 1, y + r);
    const n = (x1 - x0 + 1) * (y1 - y0 + 1);
    const s = I[(y1 + 1) * (W + 1) + x1 + 1] - I[y0 * (W + 1) + x1 + 1] - I[(y1 + 1) * (W + 1) + x0] + I[y0 * (W + 1) + x0];
    out[y * W + x] = cmp === 'max' ? (s > 0 ? 1 : 0) : cmp === 'min' ? (s === n ? 1 : 0) : (s * 2 > n ? 1 : 0);
  }
  return out;
}
const open = (m, W, H, r) => box(box(m, W, H, r, 'min'), W, H, r, 'max');
const close = (m, W, H, r) => box(box(m, W, H, r, 'max'), W, H, r, 'min');

function comps(m, W, H) {
  const N = W * H, lab = new Int32Array(N), q = new Int32Array(N), areas = [0];
  let next = 1;
  for (let i = 0; i < N; i++) {
    if (lab[i] || !m[i]) continue;
    let h = 0, t = 0; q[t++] = i; lab[i] = next; let a = 0;
    while (h < t) {
      const p = q[h++]; a++; const px = p % W, py = (p / W) | 0;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const nx = px + dx, ny = py + dy; if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
        const nn = ny * W + nx; if (!lab[nn] && m[nn]) { lab[nn] = next; q[t++] = nn; }
      }
    }
    areas.push(a); next++;
  }
  return { lab, areas };
}
function dropSmall(m, W, H, min) {
  const { lab, areas } = comps(m, W, H), out = new Uint8Array(m);
  for (let i = 0; i < W * H; i++) if (lab[i] && areas[lab[i]] < min) out[i] = 0;
  return out;
}
function fillHoles(m, W, H, min, bag) {
  const inv = new Uint8Array(W * H);
  for (let i = 0; i < W * H; i++) inv[i] = bag[i] && !m[i] ? 1 : 0;
  const { lab, areas } = comps(inv, W, H), out = new Uint8Array(m);
  for (let i = 0; i < W * H; i++) if (lab[i] && areas[lab[i]] < min) out[i] = 1;
  return out;
}

/* ---------- геометрия: тонкие части силуэта ---------- */
function distance(m, W, H) {
  const BIG = 1e9, D = new Float32Array(W * H), a = 0.95509, b = 1.36930;
  for (let i = 0; i < W * H; i++) D[i] = m[i] ? BIG : 0;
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
function thinParts(bag, W, H, bh, k) {
  const r = Math.max(4, Math.round(bh * (k || 0.045)));
  const D = distance(bag, W, H), core = new Uint8Array(W * H);
  for (let i = 0; i < W * H; i++) core[i] = D[i] >= r ? 0 : 1;
  const D2 = distance(core, W, H), out = new Uint8Array(W * H);
  for (let i = 0; i < W * H; i++) out[i] = bag[i] && D2[i] > r ? 1 : 0;
  return out;
}

/* ---------- деление по цвету ---------- */
function twoTone(lab, bag, W, H) {
  const pts = [];
  for (let i = 0; i < W * H; i += 3) if (bag[i] && lab[i * 3] === lab[i * 3]) pts.push(i);
  if (pts.length < 500) return null;
  // старт: самый тёмный и самый светлый дециль
  const Ls = pts.map(i => lab[i * 3]).sort((a, b) => a - b);
  const lo = Ls[(Ls.length * 0.12) | 0], hi = Ls[(Ls.length * 0.88) | 0];
  let c = [[lo, 0, 0], [hi, 0, 0]];
  const dist = (i, k) => 0.6 * (lab[i * 3] - c[k][0]) ** 2 + (lab[i * 3 + 1] - c[k][1]) ** 2 + (lab[i * 3 + 2] - c[k][2]) ** 2;
  for (let it = 0; it < 12; it++) {
    const acc = [[0, 0, 0, 0], [0, 0, 0, 0]];
    for (const i of pts) { const k = dist(i, 1) < dist(i, 0) ? 1 : 0; acc[k][0] += lab[i * 3]; acc[k][1] += lab[i * 3 + 1]; acc[k][2] += lab[i * 3 + 2]; acc[k][3]++; }
    c = acc.map((s, k) => s[3] ? [s[0] / s[3], s[1] / s[3], s[2] / s[3]] : c[k]);
  }
  const de = Math.hypot(c[0][0] - c[1][0], c[0][1] - c[1][1], c[0][2] - c[1][2]);
  const m = new Uint8Array(W * H);
  let dark = 0, all = 0;
  for (let i = 0; i < W * H; i++) {
    if (!bag[i] || lab[i * 3] !== lab[i * 3]) continue;
    all++;
    if (dist(i, 0) < dist(i, 1)) { m[i] = 1; dark++; }   // кластер 0 — тёмный, это отделка
  }
  return { mask: m, de, share: dark / Math.max(1, all), centres: c };
}

/* ---------- притягивание края к настоящей границе кожи ---------- */
// Совместный двусторонний фильтр: усредняем маску по окну, но учитываем только
// соседей похожего цвета. Край маски садится на реальный шов, а не гуляет зубцами.
function snap(mask, data, bag, W, H, r, sigma) {
  const out = new Uint8Array(W * H), s2 = 2 * sigma * sigma;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x;
    if (!bag[i]) continue;
    const cr = data[i * 4], cg = data[i * 4 + 1], cb = data[i * 4 + 2];
    let num = 0, den = 0;
    for (let dy = -r; dy <= r; dy++) {
      const yy = y + dy; if (yy < 0 || yy >= H) continue;
      for (let dx = -r; dx <= r; dx++) {
        const xx = x + dx; if (xx < 0 || xx >= W) continue;
        const j = yy * W + xx; if (!bag[j]) continue;
        const d = (data[j * 4] - cr) ** 2 + (data[j * 4 + 1] - cg) ** 2 + (data[j * 4 + 2] - cb) ** 2;
        const w = Math.exp(-d / s2);
        num += w * mask[j]; den += w;
      }
    }
    out[i] = den && num / den > 0.5 ? 1 : 0;
  }
  return out;
}

/* ---------- основное ---------- */
async function build(id) {
  const f = C('img/' + id + '.webp');
  const { data, info } = await sharp(f).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const W = info.width, H = info.height, N = W * H;
  const bag = new Uint8Array(N);
  let y0 = H, y1 = 0, x0 = W, x1 = 0, area = 0;
  for (let i = 0; i < N; i++) {
    if (data[i * 4 + 3] <= 60) continue;
    bag[i] = 1; area++;
    const y = (i / W) | 0, x = i % W;
    if (y < y0) y0 = y; if (y > y1) y1 = y; if (x < x0) x0 = x; if (x > x1) x1 = x;
  }
  const bh = y1 - y0 + 1, bw = x1 - x0 + 1;
  const c = cfg[id] || {};
  const lab = toLab(data);
  const tt = twoTone(lab, bag, W, H);

  let method = c.method;
  if (!method) method = tt && tt.de > 13 && tt.share > 0.07 && tt.share < 0.5 ? 'colour' : 'thin';
  let m;
  if (method === 'colour') m = tt.mask;
  else if (method === 'thin') m = thinParts(bag, W, H, bh, c.k);
  else if (method === 'both') {
    m = new Uint8Array(N); const t = thinParts(bag, W, H, bh, c.k);
    for (let i = 0; i < N; i++) m[i] = (tt && tt.mask[i]) || t[i] ? 1 : 0;
  }

  // явные правки по модели: прямоугольники в долях от габарита сумки
  const rect = (R, v) => {
    const ax = x0 + R[0] * bw, ay = y0 + R[1] * bh, bx = x0 + R[2] * bw, by = y0 + R[3] * bh;
    for (let y = Math.max(0, ay | 0); y < Math.min(H, by | 0); y++) for (let x = Math.max(0, ax | 0); x < Math.min(W, bx | 0); x++) if (bag[y * W + x]) m[y * W + x] = v;
  };
  (c.add || []).forEach(R => rect(R, 1));
  (c.drop || []).forEach(R => rect(R, 0));

  // чистка: убрать «ёлочку», мелочь и дырки, затем посадить край на настоящую границу
  const r1 = Math.max(2, Math.round(bh * 0.006));
  m = box(m, W, H, r1, 'maj');
  m = close(m, W, H, r1);
  m = open(m, W, H, r1);
  m = dropSmall(m, W, H, Math.round(area * 0.0015));
  m = fillHoles(m, W, H, Math.round(area * 0.0015), bag);
  m = snap(m, data, bag, W, H, Math.max(3, Math.round(bh * 0.012)), 26);
  m = box(m, W, H, 2, 'maj');

  // мягкий край в один пиксель, чтобы переход не был лесенкой
  const soft = Buffer.alloc(N);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    let s = 0, n = 0;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const yy = y + dy, xx = x + dx; if (yy < 0 || xx < 0 || yy >= H || xx >= W) continue;
      s += m[yy * W + xx]; n++;
    }
    soft[y * W + x] = Math.round(255 * s / n);
  }
  let trimPix = 0;
  for (let i = 0; i < N; i++) if (m[i]) trimPix++;

  fs.mkdirSync(C('img/k'), { recursive: true });
  await sharp(soft, { raw: { width: W, height: H, channels: 1 } })
    .webp({ lossless: true, effort: 5 }).toFile(C('img/k/' + id + '.webp'));

  if (SHEET) {
    fs.mkdirSync(OUT, { recursive: true });
    const vis = Buffer.from(data);
    for (let i = 0; i < N; i++) {
      if (!bag[i]) continue;
      const a = soft[i] / 255;
      vis[i * 4] = vis[i * 4] * (1 - a) + 230 * a;
      vis[i * 4 + 1] = vis[i * 4 + 1] * (1 - a) + 60 * a;
      vis[i * 4 + 2] = vis[i * 4 + 2] * (1 - a) + 160 * a;
    }
    await sharp(vis, { raw: { width: W, height: H, channels: 4 } })
      .flatten({ background: '#efe9e0' }).resize(760).jpeg({ quality: 84 }).toFile(OUT + id + '.jpg');
  }
  return { method, share: (trimPix / area * 100).toFixed(1), de: tt ? tt.de.toFixed(1) : '—', note: c.note || '' };
}

(async () => {
  const args = process.argv.slice(2).filter(a => !a.startsWith('--'));
  const ids = args.length ? args : fs.readdirSync(C('img')).filter(f => f.endsWith('.webp')).map(f => f.replace(/\.webp$/, ''))
    .filter(id => fs.existsSync(path.join(__dirname, '..', 'assets', 'cutouts', id + '.webp')));
  for (const id of ids) {
    const r = await build(id);
    console.log(id.padEnd(20), r.method.padEnd(7), 'отделка ' + r.share + '%', 'ΔE ' + r.de, r.note);
  }
})();
