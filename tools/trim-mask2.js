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
const OUT = (process.env.SP || require('os').tmpdir()) + '/trim/';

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
  const out = new Uint8Array(W * H);
  // подсчёт по окну через интегральное изображение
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
// Делим кожу по ОТТЕНКУ (a,b), не по светлоте: светлота — это свет и тень, а не материал.
// Зелёный корпус и коричневая отделка расходятся по a; однотонная сумка даёт маленький
// разброс, и тогда вызывающий код уходит на геометрию.
function twoTone(lab, bag, W, H) {
  // Гистограмма цветности 2x2 в Lab(a,b). Две кожи дают два сгустка; длинный хвост
  // насыщенного цвета (блики, расфокус) сгустком не становится и центр не утягивает.
  const LO = -60, HI = 60, BIN = 2, G = ((HI - LO) / BIN) | 0;
  const hist = new Float32Array(G * G);
  let total = 0;
  for (let i = 0; i < W * H; i++) {
    if (!bag[i] || lab[i * 3] !== lab[i * 3]) continue;
    const ia = ((lab[i * 3 + 1] - LO) / BIN) | 0, ib = ((lab[i * 3 + 2] - LO) / BIN) | 0;
    if (ia < 0 || ib < 0 || ia >= G || ib >= G) continue;
    hist[ib * G + ia]++; total++;
  }
  if (total < 500) return null;
  // сглаживание 5x5, чтобы шум не давал ложных мод
  const sm = new Float32Array(G * G);
  for (let y = 0; y < G; y++) for (let x = 0; x < G; x++) {
    let s = 0;
    for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
      const yy = y + dy, xx = x + dx; if (yy < 0 || xx < 0 || yy >= G || xx >= G) continue;
      s += hist[yy * G + xx];
    }
    sm[y * G + x] = s;
  }
  // локальные максимумы
  const peaks = [];
  for (let y = 1; y < G - 1; y++) for (let x = 1; x < G - 1; x++) {
    const v = sm[y * G + x]; if (v < total * 0.01) continue;
    let top = true;
    for (let dy = -1; dy <= 1 && top; dy++) for (let dx = -1; dx <= 1; dx++)
      if (sm[(y + dy) * G + x + dx] > v) { top = false; break; }
    if (top) peaks.push({ a: LO + (x + 0.5) * BIN, b: LO + (y + 0.5) * BIN, v });
  }
  if (!peaks.length) return null;
  peaks.sort((p, q) => q.v - p.v);
  const p0 = peaks[0];
  const p1 = peaks.find(p => Math.hypot(p.a - p0.a, p.b - p0.b) >= 7);
  if (!p1) return null;
  const c = [[p0.a, p0.b], [p1.a, p1.b]];
  // Делим по ТОНУ, а не по расстоянию: тень рядом с ремнём теряет насыщенность и по
  // расстоянию уходит к тёмной коже, хотя тон у неё прежний — от этого маска пухла.
  const hu = c.map(p => Math.atan2(p[1], p[0]));
  const dang = (h, k) => { let d = Math.abs(h - hu[k]); if (d > Math.PI) d = 2 * Math.PI - d; return d; };
  const deuc = (i, k) => (lab[i * 3 + 1] - c[k][0]) ** 2 + (lab[i * 3 + 2] - c[k][1]) ** 2;
  const side = new Uint8Array(W * H);
  let n0 = 0, n1 = 0, cnt = 0;
  for (let i = 0; i < W * H; i++) {
    if (!bag[i] || lab[i * 3] !== lab[i * 3]) continue;
    const a = lab[i * 3 + 1], b = lab[i * 3 + 2], ch = Math.hypot(a, b);
    let k;
    if (ch >= 4) { const h = Math.atan2(b, a); k = dang(h, 1) < dang(h, 0) ? 1 : 0; }
    else k = deuc(i, 1) < deuc(i, 0) ? 1 : 0;
    side[i] = k; k ? n1++ : n0++; cnt++;
  }
  return { side, de: Math.hypot(c[0][0] - c[1][0], c[0][1] - c[1][1]), n: [n0, n1], centres: c, total: cnt };
}

/* ---------- спрямление края ---------- */
// Край после кластеризации идёт «ёлочкой» по пикселям. Обводим границу маски
// ломаной по узлам сетки, упрощаем её (Дуглас–Пекер) и заливаем обратно.
// Ремни и канты превращаются в многоугольники с прямыми сторонами — «по линейке».
function loops(m, W, H) {
  // направленные рёбра вокруг каждого закрашенного пикселя, общие рёбра взаимно гасятся
  const key = (x, y) => y * (W + 1) + x;
  const from = new Map();
  const add = (x1, y1, x2, y2) => { const k = key(x1, y1); (from.get(k) || from.set(k, []).get(k)).push([x2, y2]); };
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    if (!m[y * W + x]) continue;
    if (y === 0 || !m[(y - 1) * W + x]) add(x, y, x + 1, y);
    if (x === W - 1 || !m[y * W + x + 1]) add(x + 1, y, x + 1, y + 1);
    if (y === H - 1 || !m[(y + 1) * W + x]) add(x + 1, y + 1, x, y + 1);
    if (x === 0 || !m[y * W + x - 1]) add(x, y + 1, x, y);
  }
  const out = [];
  for (const [k0, lst0] of from) {
    while (lst0.length) {
      const pts = [];
      let cx = k0 % (W + 1), cy = (k0 / (W + 1)) | 0;
      let guard = 0;
      while (guard++ < 4 * W * H) {
        const lst = from.get(key(cx, cy));
        if (!lst || !lst.length) break;
        const [nx, ny] = lst.pop();
        pts.push([cx, cy]);
        cx = nx; cy = ny;
        if (cx === k0 % (W + 1) && cy === ((k0 / (W + 1)) | 0)) break;
      }
      if (pts.length > 3) out.push(pts);
    }
  }
  return out;
}
function dp(pts, tol) {       // упрощение замкнутой ломаной
  const n = pts.length; if (n < 4) return pts;
  const keep = new Uint8Array(n); keep[0] = 1;
  // вторая опора — самая дальняя от первой, иначе петля схлопывается
  let far = 0, fd = -1;
  for (let i = 1; i < n; i++) { const d = (pts[i][0] - pts[0][0]) ** 2 + (pts[i][1] - pts[0][1]) ** 2; if (d > fd) { fd = d; far = i; } }
  keep[far] = 1;
  const seg = (a, b) => {
    if (b - a < 2) return;
    const [x1, y1] = pts[a], [x2, y2] = pts[b], dx = x2 - x1, dy = y2 - y1, L = Math.hypot(dx, dy) || 1;
    let best = -1, bi = -1;
    for (let i = a + 1; i < b; i++) {
      const d = Math.abs((pts[i][0] - x1) * dy - (pts[i][1] - y1) * dx) / L;
      if (d > best) { best = d; bi = i; }
    }
    if (best > tol) { keep[bi] = 1; seg(a, bi); seg(bi, b); }
  };
  seg(0, far); seg(far, n - 1);
  const o = []; for (let i = 0; i < n; i++) if (keep[i]) o.push(pts[i]);
  return o.length > 2 ? o : pts;
}
function fill(polys, W, H) {  // заливка по правилу «чёт-нечет»
  const out = new Uint8Array(W * H), xs = [];
  for (let y = 0; y < H; y++) {
    const cy = y + 0.5; xs.length = 0;
    for (const p of polys) {
      const n = p.length;
      for (let i = 0; i < n; i++) {
        const [x1, y1] = p[i], [x2, y2] = p[(i + 1) % n];
        if (y1 === y2) continue;
        if ((cy >= y1 && cy < y2) || (cy >= y2 && cy < y1)) xs.push(x1 + (cy - y1) / (y2 - y1) * (x2 - x1));
      }
    }
    xs.sort((a, b) => a - b);
    for (let i = 0; i + 1 < xs.length; i += 2) {
      const a = Math.max(0, Math.ceil(xs[i] - 0.5)), b = Math.min(W - 1, Math.floor(xs[i + 1] - 0.5));
      for (let x = a; x <= b; x++) out[y * W + x] = 1;
    }
  }
  return out;
}
function straighten(m, W, H, tol) {
  const polys = loops(m, W, H).map(p => dp(p, tol)).filter(p => p.length > 2);
  return polys.length ? fill(polys, W, H) : m;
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
const A = p => path.join(__dirname, '..', 'assets', p);
const MW = 800;   // маску считаем на 800 px: точности хватает, а фильтры по окну идут секунды, а не минуты

async function build(id) {
  // берём вырезку 2400x1600 — у неё альфа без потерь; веб-версия сжата и альфа там «мягкая»
  const f = A('cutouts/' + id + '.webp');
  const { data, info } = await sharp(f).ensureAlpha().resize(MW).raw().toBuffer({ resolveWithObject: true });
  const W = info.width, H = info.height, N = W * H;
  const bag = new Uint8Array(N);
  let y0 = H, y1 = 0, x0 = W, x1 = 0, area = 0;
  for (let i = 0; i < N; i++) {
    if (data[i * 4 + 3] <= 128) continue;
    bag[i] = 1; area++;
    const y = (i / W) | 0, x = i % W;
    if (y < y0) y0 = y; if (y > y1) y1 = y; if (x < x0) x0 = x; if (x > x1) x1 = x;
  }
  const bh = y1 - y0 + 1, bw = x1 - x0 + 1;
  const c = cfg[id] || {};
  const lab = toLab(data);
  const tt = twoTone(lab, bag, W, H);

  // отделка — меньшая по площади кожа; если на модели иначе, в trim.json ставится pick
  let pickSmall = c.pick !== 'large';
  let ttMask = null, ttShare = 0;
  if (tt) {
    const k = (tt.n[1] < tt.n[0]) === pickSmall ? 1 : 0;
    ttShare = tt.n[k] / tt.total;
    ttMask = new Uint8Array(W * H);
    for (let i = 0; i < W * H; i++) if (bag[i] && lab[i * 3] === lab[i * 3] && tt.side[i] === k) ttMask[i] = 1;
  }
  let method = c.method;
  if (!method) method = tt && ttShare > 0.06 ? 'colour' : 'thin';
  let m;
  if (method === 'colour') m = ttMask;
  else if (method === 'dark') {   // чёрная отделка на светлом корпусе: по темноте, оттенок тут не помогает
    m = new Uint8Array(N); for (let i = 0; i < N; i++) m[i] = bag[i] && lab[i * 3] < (c.L || 32) && Math.hypot(lab[i * 3 + 1], lab[i * 3 + 2]) < (c.C || 9) ? 1 : 0;
  }
  else if (method === 'thin') m = thinParts(bag, W, H, bh, c.k);
  else if (method === 'both') {
    m = new Uint8Array(N); const t = thinParts(bag, W, H, bh, c.k);
    for (let i = 0; i < N; i++) m[i] = (ttMask && ttMask[i]) || t[i] ? 1 : 0;
  }

  // явные правки по модели: прямоугольники в долях от габарита сумки
  const rect = (R, v) => {
    const ax = x0 + R[0] * bw, ay = y0 + R[1] * bh, bx = x0 + R[2] * bw, by = y0 + R[3] * bh;
    for (let y = Math.max(0, ay | 0); y < Math.min(H, by | 0); y++) for (let x = Math.max(0, ax | 0); x < Math.min(W, bx | 0); x++) if (bag[y * W + x]) m[y * W + x] = v;
  };
  (c.add || []).forEach(R => rect(R, 1));
  (c.drop || []).forEach(R => rect(R, 0));
  // многоугольники: точки в долях габарита сумки, стороны прямые по построению
  const poly = (P, v) => {
    const pts = P.map(([px, py]) => [x0 + px * bw, y0 + py * bh]);
    for (let y = 0; y < H; y++) {
      const cy = y + 0.5, xs = [];
      for (let i = 0; i < pts.length; i++) {
        const [ax, ay] = pts[i], [bx2, by2] = pts[(i + 1) % pts.length];
        if (ay === by2) continue;
        if ((cy >= ay && cy < by2) || (cy >= by2 && cy < ay)) xs.push(ax + (cy - ay) / (by2 - ay) * (bx2 - ax));
      }
      xs.sort((a, b) => a - b);
      for (let i = 0; i + 1 < xs.length; i += 2)
        for (let x = Math.max(0, Math.ceil(xs[i])); x <= Math.min(W - 1, Math.floor(xs[i + 1])); x++)
          if (bag[y * W + x]) m[y * W + x] = v;
    }
  };
  (c.addPoly || []).forEach(P => poly(P, 1));
  (c.dropPoly || []).forEach(P => poly(P, 0));

  // чистка: убрать «ёлочку», мелочь и дырки, затем посадить край на настоящую границу
  const r1 = Math.max(2, Math.round(bh * 0.004));
  m = box(m, W, H, r1, 'maj');
  m = dropSmall(m, W, H, Math.round(area * 0.0015));
  m = fillHoles(m, W, H, Math.round(area * 0.0015), bag);
  m = snap(m, data, bag, W, H, Math.max(3, Math.round(bh * 0.008)), 22);
  // прямые стороны вместо зубцов, и обрезать строго по силуэту
  m = straighten(m, W, H, Math.max(2, bh * (c.tol || 0.009)));
  m = dropSmall(m, W, H, Math.round(area * 0.0015));
  for (let i = 0; i < N; i++) if (!bag[i]) m[i] = 0;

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
  // keepPoly — что не перекрашивать вовсе (чужие вещи в кадре): пишем в зелёный канал, красный там 0
  let out = soft, channels = 1;
  if (c.keepPoly) {
    const keep = new Uint8Array(N), was = m; m = keep; c.keepPoly.forEach(P => poly(P, 1)); m = was;
    channels = 3; out = Buffer.alloc(N * 3);
    for (let i = 0; i < N; i++) { const t = keep[i] ? 0 : soft[i]; out[i * 3] = t; out[i * 3 + 1] = keep[i] ? 255 : t; out[i * 3 + 2] = t; }
  }
  await sharp(out, { raw: { width: W, height: H, channels } })
    .webp({ lossless: true, effort: 5 }).toFile(C('img/k/' + id + '.webp'));

  if (SHEET) {
    fs.mkdirSync(OUT, { recursive: true });
    const vis = Buffer.from(data);
    for (let i = 0; i < N; i++) {
      if (!bag[i]) continue;
      const a = soft[i] / 255 * 0.42;
      vis[i * 4] = vis[i * 4] * (1 - a) + 230 * a;
      vis[i * 4 + 1] = vis[i * 4 + 1] * (1 - a) + 60 * a;
      vis[i * 4 + 2] = vis[i * 4 + 2] * (1 - a) + 160 * a;
    }
    const SW = 760, sc = SW / W;
    let g = '';
    for (let i = 0; i <= 10; i++) {
      const gx = (x0 + bw * i / 10) * sc, gy = (y0 + bh * i / 10) * sc, gx0 = x0 * sc, gy0 = y0 * sc, gx1 = x1 * sc, gy1 = y1 * sc;
      const w = i % 5 ? 0.5 : 1.2;
      g += `<line x1="${gx}" y1="${gy0}" x2="${gx}" y2="${gy1}" stroke="#0af" stroke-width="${w}" opacity="0.8"/>`;
      g += `<line x1="${gx0}" y1="${gy}" x2="${gx1}" y2="${gy}" stroke="#0af" stroke-width="${w}" opacity="0.8"/>`;
      g += `<text x="${gx + 2}" y="${gy0 - 4}" font-size="11" fill="#07a" font-family="sans-serif">${(i / 10).toFixed(1)}</text>`;
      g += `<text x="${gx0 - 26}" y="${gy + 4}" font-size="11" fill="#07a" font-family="sans-serif">${(i / 10).toFixed(1)}</text>`;
    }
    const base = await sharp(vis, { raw: { width: W, height: H, channels: 4 } })
      .flatten({ background: '#efe9e0' }).resize(SW).png().toBuffer();
    const meta = await sharp(base).metadata();
    await sharp(base).composite([{ input: Buffer.from(`<svg width="${meta.width}" height="${meta.height}">${g}</svg>`) }])
      .jpeg({ quality: 86 }).toFile(OUT + id + '.jpg');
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
