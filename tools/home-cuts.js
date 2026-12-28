// Вырезки для главной и каталога из фото, присланных Артёмом (28.12, «поменять на те, что я дал»).
// Шаги по отдельности — @imgly и sharp в одном процессе не уживаются:
//   node home-cuts.js prep && node home-cuts.js bg && node home-cuts.js fin
// потом node upscale2.js <id…> && node web-sharp.js <id…>,
// и node trim-mask2.js <id…> && node spots-xy.js, bbox.js — см. docs/03-photos.md.
// Запускать из tools/ (там @imgly ищет свои модели).
const fs = require('fs'), path = require('path');
const A = p => path.join(__dirname, '..', 'assets', p);
const SRC = 'C:/Users/alexbashevnik/OneDrive/Desktop/artem_suki/';
const ZIP = SRC + 'саит Сумки фото/саит Сумки фото/';

const LIST = {
  'bison-chocolate': ZIP + 'Бизон/Шоколад/шоколад1.jpeg',
  'bison-tobacco': ZIP + 'Бизон/Табак/табак1.jpg',
  'ds-olive': SRC + 'DS олива+черни на Креизи/DS олива+черни на Креизи/Олива-черн2.jpg',
  // упор на боковой карман (отсек для обуви) — просьба Артёма
  'sheffield-navy': SRC + 'Кож изделия/Сумка дорожная/Шефилд (Sport_Gym)/1син.jfif',
};

// точечная ретушь в координатах исходника
const inside = (poly, x, y) => {
  let c = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i], [xj, yj] = poly[j];
    if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) c = !c;
  }
  return c;
};
const luma = (d, p) => 0.299 * d[p] + 0.587 * d[p + 1] + 0.114 * d[p + 2];
const each = (x0, y0, x1, y1, W, f) => { for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) f((y * W + x) * 4, x, y); };

// стереть фон, оставшийся в просвете: только пиксели, подходящие под test
const erase = (d, W, [x0, y0, x1, y1], test) => each(x0, y0, x1, y1, W, (p, x, y) => { if (test(d[p], d[p + 1], d[p + 2], x, y)) d[p + 3] = 0; });

// закрасить надпись: маску (буквы) заполняем соседней кожей и возвращаем ей зерно с участка сдвигом (dx, dy)
function inpaint(d, W, [x0, y0, x1, y1], isMark, [dx, dy]) {
  const orig = Buffer.from(d), mask = new Set();
  each(x0, y0, x1, y1, W, (p, x, y) => {
    if (!isMark(orig, p)) return;
    for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) mask.add(((y + j) * W + x + i) * 4);
  });
  for (const p of mask) { let n = 0; const s = [0, 0, 0];
    each(x0, y0, x1, y1, W, q => { if (!mask.has(q) && n < 4000) { n++; for (let c = 0; c < 3; c++) s[c] += orig[q + c]; } });
    for (let c = 0; c < 3; c++) d[p + c] = s[c] / n; }
  for (let it = 0; it < 250; it++) for (const p of mask) for (let c = 0; c < 3; c++) d[p + c] = (d[p - 4 + c] + d[p + 4 + c] + d[p - W * 4 + c] + d[p + W * 4 + c] + 2) >> 2;
  const shift = (dy * W + dx) * 4;
  for (const p of mask) for (let c = 0; c < 3; c++) {
    const q = p + shift;
    let mean = 0;
    for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) mean += orig[q + (j * W + i) * 4 + c];
    d[p + c] = Math.max(0, Math.min(255, d[p + c] + orig[q + c] - mean / 25));
  }
}

const RETOUCH = {
  'ds-olive': (d, W) => {
    // серый фон в петле ремня справа
    const loop = [[1137, 578], [1152, 590], [1163, 615], [1173, 665], [1173, 697], [1165, 727], [1148, 755], [1118, 760], [1124, 722], [1129, 680], [1133, 640], [1140, 600]];
    erase(d, W, [1115, 575, 1180, 762], (r, g, b, x, y) => inside(loop, x, y) && Math.max(r, g, b) - Math.min(r, g, b) < 45 && Math.max(r, g, b) > 70);
    // смазанная тень под накладкой ремня
    erase(d, W, [685, 801, 975, 830], () => true);
  },
  'sheffield-navy': (d, W) => {
    // дверь, видная под верхней ручкой (кожа синяя, дерево тёплое)
    erase(d, W, [355, 126, 458, 171], (r, g, b) => r >= b + 8);
    // марка на стельках сандалий
    const light = base => (o, p) => luma(o, p) > base;
    inpaint(d, W, [496, 432, 537, 454], light(48), [-4, 16]);
    inpaint(d, W, [578, 408, 617, 432], light(46), [6, 20]);
  },
  'bison-tobacco': (d, W) => {
    // чужая гравировка «JN» на боковом кармане
    inpaint(d, W, [1216, 906, 1294, 972], (o, p) => luma(o, p) < 88, [0, -76]);
  },
};

async function prep() {
  const sharp = require('sharp'); sharp.cache(false);
  for (const d of ['src-png', 'raw-cut']) fs.mkdirSync(A(d), { recursive: true });
  for (const [id, f] of Object.entries(LIST)) {
    await sharp(f).rotate().resize(2000, 2000, { fit: 'inside', withoutEnlargement: true }).png().toFile(A(`src-png/${id}.png`));
    fs.rmSync(A(`raw-cut/${id}.png`), { force: true });
  }
}
async function bg() {
  const { removeBackground } = require('@imgly/background-removal-node');
  for (const id of Object.keys(LIST)) {
    const blob = await removeBackground(new Blob([fs.readFileSync(A(`src-png/${id}.png`))], { type: 'image/png' }), { model: 'medium', output: { format: 'image/png' } });
    fs.writeFileSync(A(`raw-cut/${id}.png`), Buffer.from(await blob.arrayBuffer()));
    console.log('bg', id);
  }
}
// чистка альфы: дымку вокруг ручек убираем, мелкие ошмётки гасим, затем ретушь
async function fin() {
  const sharp = require('sharp'); sharp.cache(false);
  fs.mkdirSync(A('clean-cut'), { recursive: true });
  for (const id of Object.keys(LIST)) {
    const { data, info } = await sharp(A(`raw-cut/${id}.png`)).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    const W = info.width, H = info.height, N = W * H;
    for (let i = 0; i < N; i++) { const a = data[i * 4 + 3]; data[i * 4 + 3] = a < 110 ? 0 : a > 215 ? 255 : Math.round((a - 110) * 255 / 105); }
    if (RETOUCH[id]) RETOUCH[id](data, W);
    const lab = new Int32Array(N), areas = [0], q = new Int32Array(N);
    for (let i = 0; i < N; i++) {
      if (lab[i] || !data[i * 4 + 3]) continue;
      const next = areas.length;
      let h = 0, t = 0; q[t++] = i; lab[i] = next;
      while (h < t) {
        const p = q[h++], x = p % W, y = (p / W) | 0;
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
          const nx = x + dx, ny = y + dy; if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
          const n = ny * W + nx; if (!lab[n] && data[n * 4 + 3]) { lab[n] = next; q[t++] = n; }
        }
      }
      areas.push(t);
    }
    const max = areas.reduce((a, b) => Math.max(a, b), 0);
    for (let i = 0; i < N; i++) if (lab[i] && areas[lab[i]] < max * 0.03) data[i * 4 + 3] = 0;
    await sharp(data, { raw: { width: W, height: H, channels: 4 } }).png().toFile(A(`clean-cut/${id}.png`));
    console.log('fin', id, W + 'x' + H);
  }
}
({ prep, bg, fin })[process.argv[2]]().catch(e => { console.error(e); process.exit(1); });
