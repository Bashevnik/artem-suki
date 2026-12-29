// Вырезки для главной и каталога из фото, присланных Артёмом (28.12, «поменять на те, что я дал»).
// Шаги по отдельности — @imgly и sharp в одном процессе не уживаются:
//   node home-cuts.js prep && node home-cuts.js bg && node home-cuts.js fin   (после шага можно перечислить id)
// потом node upscale2.js <id…> && node web-sharp.js <id…>,
// и node trim-mask2.js <id…> && node spots-xy.js, bbox.js — см. docs/03-photos.md.
// Запускать из tools/ (там @imgly ищет свои модели).
const fs = require('fs'), path = require('path');
const A = p => path.join(__dirname, '..', 'assets', p);
const SRC = 'C:/Users/alexbashevnik/OneDrive/Desktop/artem_suki/';
const ZIP = SRC + 'саит Сумки фото/саит Сумки фото/';
const tags = require('./tags'); // бирки с тиснением затираются до вырезки

const LIST = {
  'bison-chocolate': ZIP + 'Бизон/Шоколад/шоколад1.jpeg',
  'bison-tobacco': ZIP + 'Бизон/Табак/табак1.jpg',
  'ds-olive': SRC + 'DS олива+черни на Креизи/DS олива+черни на Креизи/Олива-черн2.jpg',
  // упор на боковой карман (отсек для обуви) — просьба Артёма
  'sheffield-navy': SRC + 'Кож изделия/Сумка дорожная/Шефилд (Sport_Gym)/1син.jfif',
  'safari-whiskey': SRC + 'Сафари зелен+виски/Сафари зелен+виски/зел+виски1.jpeg',
  'safari-tobacco': SRC + 'Сафари синии+табак/Сафари синии+табак/табак+тс5.jpeg',
  // Трансформер: кадр один с карманом спереди; берём полосу с сумкой
  'roger-chocolate': SRC + '20261229-140854/Роджер шоколад/Роджер шоколад/шок5.jpg',
  'roger-tobacco': SRC + '20261229-140854/Роджер табак/Роджер табак/2табак.jpg',
  'satchel-chocolate': SRC + 'Саквояж шоколад+черн/Саквояж шоколад+черн/шок+черн2.jpg',
  'salvador-tobacco': SRC + 'Кож изделия/Рюкзак/рюкзак Сальвадор (обычный + карман)/рыжик1.jpg',
  'salvador-black': SRC + 'Кож изделия/Рюкзак/рюкзак Сальвадор (обычный + карман)/черн2.jpg', // без рук, на скамейке
  'transformer-navy': [SRC + 'Сумка-Трансформер/Сумка-Трансформер/5синии+табак.JPG', { left: 0, top: 250, width: 800, height: 700 }],
};
const only = process.argv.slice(3), ids = () => Object.keys(LIST).filter(id => !only.length || only.includes(id));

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

const STOOL = [
  [[202, 320], [184, 326], [166, 340], [152, 356], [140, 374], [136, 392], [137, 408], [142, 426], [150, 434], [160, 440], [180, 443], [200, 445], [240, 442], [280, 439], [320, 435], [360, 432], [400, 430], [430, 427], [430, 420], [480, 412], [520, 406], [532, 411], [550, 405], [570, 398], [580, 392], [582, 383], [594, 372], [600, 358], [601, 340], [595, 320], [593, 300], [593, 338], [592, 352], [588, 356], [580, 360], [570, 363], [552, 369], [530, 372], [510, 377], [496, 379], [482, 384], [460, 388], [440, 392], [420, 395], [404, 399], [376, 401], [376, 404], [360, 409], [340, 413], [320, 416], [300, 419], [284, 424], [268, 430], [264, 432], [254, 428], [246, 420], [238, 410], [229, 400], [221, 390], [214, 380], [207, 360], [203, 340]],
  [[176, 458], [200, 461], [280, 460], [360, 459], [400, 459], [420, 462], [440, 458], [480, 452], [520, 447], [532, 440], [552, 430], [564, 417], [572, 415], [580, 402], [588, 392], [600, 385], [608, 376], [614, 368], [615, 356], [613, 340], [610, 328], [604, 312], [594, 296], [594, 258], [592, 240], [589, 205], [590, 150], [800, 150], [800, 533], [170, 533]],
];

// кусок круглой ручки по кривой Безье: кожа берётся с видимого участка той же ручки (ref), так что тень и зерно свои
function tube(d, W, orig, [p0, c1, c2, p3], r, ref) {
  const bez = t => [0, 1].map(k => (1 - t) ** 3 * p0[k] + 3 * (1 - t) ** 2 * t * c1[k] + 3 * (1 - t) * t * t * c2[k] + t ** 3 * p3[k]);
  const pts = Array.from({ length: 241 }, (_, i) => bez(i / 240)), len = [0];
  for (let i = 1; i < pts.length; i++) len.push(len[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  const rl = Math.hypot(ref[1][0] - ref[0][0], ref[1][1] - ref[0][1]), u = [(ref[1][0] - ref[0][0]) / rl, (ref[1][1] - ref[0][1]) / rl];
  const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]);
  // ширина самой кожи на образце в каждой точке: брать только из неё, иначе по краю лезет мусор из прозрачных пикселей
  const at0 = along => [ref[0][0] + u[0] * along, ref[0][1] + u[1] * along];
  const span = Array.from({ length: Math.floor(rl) + 1 }, (_, i) => {
    const [cx, cy] = at0(i), solid = t => orig[(Math.round(cy + u[0] * t) * W + Math.round(cx - u[1] * t)) * 4 + 3] >= 250;
    let lo = 0, hi = 0;
    while (lo > -14 && solid(lo - 1)) lo--;
    while (hi < 14 && solid(hi + 1)) hi++;
    return [(lo + hi) / 2, Math.max(0, (hi - lo) / 2 - 1.5)];
  });
  each(Math.floor(Math.min(...xs) - r - 1), Math.floor(Math.min(...ys) - r - 1), Math.ceil(Math.max(...xs) + r + 1), Math.ceil(Math.max(...ys) + r + 1), W, (p, x, y) => {
    let best = 1e9, at = 0;
    for (let i = 0; i < pts.length; i++) { const q = (x - pts[i][0]) ** 2 + (y - pts[i][1]) ** 2; if (q < best) { best = q; at = i; } }
    const dist = Math.sqrt(best), a = Math.max(0, Math.min(1, r + 0.5 - dist));
    if (!a) return;
    const n = pts[Math.min(240, at + 1)], m = pts[Math.max(0, at - 1)];
    let along = len[at] % (2 * rl); if (along > rl) along = 2 * rl - along;
    const [mid, half] = span[Math.floor(along)];
    const t = mid + Math.sign((n[0] - m[0]) * (y - pts[at][1]) - (n[1] - m[1]) * (x - pts[at][0])) * Math.min(1, dist / r) * half;
    const sx = Math.round(ref[0][0] + u[0] * along - u[1] * t), sy = Math.round(ref[0][1] + u[1] * along + u[0] * t), q = (sy * W + sx) * 4;
    const old = d[p + 3] / 255, out = a + old * (1 - a);
    for (let c = 0; c < 3; c++) d[p + c] = Math.round((orig[q + c] * a + d[p + c] * old * (1 - a)) / out);
    d[p + 3] = Math.round(out * 255);
  });
}

const RETOUCH = {
  'salvador-tobacco': (d, W) => {
    // за сумкой остались угол чёрного журнала у бегунка и лист растения в петле лямки
    const book = [[1267,888],[1275,894],[1290,895],[1299,890],[1303,882],[1305,872],[1315,872],[1315,1000],[1262,1000],[1262,996],[1268,993],[1272,986],[1273,978],[1271,959],[1267,924],[1265,900],[1264,890]];
    const leaf = [[577,744],[618,710],[652,713],[647,738],[642,777],[639,832],[594,798],[585,780],[584,747]];
    erase(d, W, [570, 700, 1320, 1000], (r, g, b, x, y) => inside(book, x + 0.5, y + 0.5) || inside(leaf, x + 0.5, y + 0.5));
  },
  'roger-chocolate': (d, W) => {
    // оставляем только сумку и язычки ремня: руки, куртка и сам ремень остаются за контуром
    const keep = [[95,312],[112,326],[100,350],[130,346],[152,343],[153,337],[179,325],[186,317],[188,305],[195,297],[220,285],[248,278],[280,276],[309,280],[314,288],[313,298],[321,302],[337,298],[345,301],[406,285],[408,270],[401,247],[409,239],[422,255],[423,275],[434,297],[446,352],[456,416],[506,560],[492,578],[138,662],[108,646],[98,576],[88,496],[72,416],[68,370],[80,348],[81,330]];
    const hole = [[195,311],[202,303],[224,294],[248,288],[274,286],[298,287],[304,290],[300,300],[301,309],[260,316],[220,324],[196,329],[192,321]];
    each(0, 0, W - 1, d.length / 4 / W - 1, W, (p, x, y) => {
      let hit = 0;
      for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { const px = x + (i + 0.5) / 4, py = y + (j + 0.5) / 4; if (inside(keep, px, py) && !inside(hole, px, py)) hit++; }
      d[p + 3] = Math.round(d[p + 3] * hit / 16);
    });
  },
  'roger-tobacco': (d, W) => {
    // вырезка сделала полупрозрачной полосу клапана слева от молнии — возвращаем
    const flap = [[140, 700], [228, 640], [228, 1028], [160, 1027], [142, 1012], [136, 960], [134, 800]];
    each(130, 630, 232, 1032, W, (p, x, y) => { if (inside(flap, x + 0.5, y + 0.5)) d[p + 3] = 255; });
    // карабин справа: вырезка съела половину металла и оставила за ним кусок кресла
    const chair = [[906, 505], [940, 505], [940, 548], [906, 548]];
    const clasp = [[908,445],[916,436],[936,434],[949,436],[947,445],[943,449],[942,491],[947,496],[947,513],[958,515],[958,530],[928,540],[926,557],[916,555],[914,526],[924,515],[920,502],[919,493],[913,463],[908,456]];
    // край кресла, видный между клапаном и ручкой
    const rim = [[592,328],[616,335],[666,356],[716,382.5],[682,383.5],[682,372],[678,367],[668,362],[656,357],[618,343],[592,335]];
    const gap = [[620,361],[655,373],[630,376],[623,368]];
    each(590, 326, 720, 386, W, (p, x, y) => { if (inside(rim, x + 0.5, y + 0.5) || inside(gap, x + 0.5, y + 0.5)) d[p + 3] = 0; });
    const strap = [[910,551],[931,531],[960,529],[960,564],[938,590],[910,590]];
    each(905, 430, 960, 592, W, (p, x, y) => {
      if (inside(clasp, x + 0.5, y + 0.5)) d[p + 3] = 255;
      else if (inside(chair, x + 0.5, y + 0.5) && !inside(strap, x + 0.5, y + 0.5)) d[p + 3] = 0;
      else if (inside(strap, x + 0.5, y + 0.5) && d[p + 3] > 90) d[p + 3] = 255;
    });
  },
  'transformer-navy': (d, W) => {
    const orig = Buffer.from(d), cut = poly => erase(d, W, [0, 0, W - 1, 699], (r, g, b, x, y) => inside(poly, x + 0.5, y + 0.5));
    cut([[290, 0], [450, 0], [450, 150], [431, 181], [424, 196], [405, 207], [388, 208], [364, 219], [349, 212], [347, 190], [353, 171], [344, 165], [300, 172]]); // кисть, часы, рукав
    cut([[342, 201], [378, 196], [376, 240], [366, 300], [352, 330], [337, 326], [329, 290], [329, 232], [336, 212]]); // штанина в просвете ручек
    cut([[226, 614], [247, 620], [280, 628], [307, 637], [320, 634], [342, 626], [360, 617], [380, 610], [424, 593], [436, 699], [222, 699]]); // нога под сумкой
    const ref = [[438, 196], [474, 243]];
    tube(d, W, orig, [[413, 224], [406, 180], [366, 158], [341, 188]], 6, ref); // дальняя ручка
    tube(d, W, orig, [[344, 187], [357, 143], [409, 141], [434, 188]], 7.5, ref);
    tube(d, W, orig, [[367, 157], [377, 152], [392, 151], [405, 156]], 10.5, ref); // накладка для ладони
  },
  'safari-whiskey': (d, W) => {
    erase(d, W, [100, 150, W - 1, 532], (r, g, b, x, y) => STOOL.some(poly => inside(poly, x + 0.5, y + 0.5)));
    // верёвки качелей за ручками: серые, кожа — тёплая
    erase(d, W, [428, 116, 448, 151], () => true);
    const gap = [[376, 128], [371, 138], [364, 145], [357, 155], [351, 164], [349, 170], [350, 178], [352, 187], [366, 187], [368, 180], [368, 166], [370, 154], [373, 143], [376, 131]];
    erase(d, W, [345, 125, 378, 188], (r, g, b, x, y) => inside(gap, x + 0.5, y + 0.5));
    erase(d, W, [442, 158, 450, 179], (r, g, b) => r - b < 26 && r < 150);
    // мягче тёплый полумрак кафе, чтобы сумка не проваливалась рядом с другими
    for (let p = 0; p < d.length; p += 4) for (let c = 0; c < 3; c++) d[p + c] = Math.round(255 * Math.pow(d[p + c] / 255, 0.88));
  },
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
  for (const id of ids()) {
    const [file, box] = [].concat(LIST[id]);
    let pic = await tags.load(sharp, file);
    if (box) pic = sharp(await pic.png().toBuffer()).extract(box);
    await pic.resize(2000, 2000, { fit: 'inside', withoutEnlargement: true }).png().toFile(A(`src-png/${id}.png`));
    fs.rmSync(A(`raw-cut/${id}.png`), { force: true });
  }
}
async function bg() {
  const { removeBackground } = require('@imgly/background-removal-node');
  for (const id of ids()) {
    const blob = await removeBackground(new Blob([fs.readFileSync(A(`src-png/${id}.png`))], { type: 'image/png' }), { model: 'medium', output: { format: 'image/png' } });
    fs.writeFileSync(A(`raw-cut/${id}.png`), Buffer.from(await blob.arrayBuffer()));
    console.log('bg', id);
  }
}
// чистка альфы: дымку вокруг ручек убираем, мелкие ошмётки гасим, затем ретушь
// Кадр снят с наклоном — выравниваем готовую вырезку (градусы по часовой)
const TILT = { 'roger-chocolate': 10 };

async function fin() {
  const sharp = require('sharp'); sharp.cache(false);
  fs.mkdirSync(A('clean-cut'), { recursive: true });
  for (const id of ids()) {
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
    await sharp(data, { raw: { width: W, height: H, channels: 4 } }).rotate(TILT[id] || 0, { background: { r: 0, g: 0, b: 0, alpha: 0 } }).png().toFile(A(`clean-cut/${id}.png`));
    console.log('fin', id, W + 'x' + H);
  }
}
({ prep, bg, fin })[process.argv[2]]().catch(e => { console.error(e); process.exit(1); });
