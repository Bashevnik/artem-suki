// Веб-версии для новых фото (правки 22.11) + пересборка concept/bbox.js.
const sharp = require('sharp'); sharp.cache(false);
const fs = require('fs'), path = require('path');
const A = p => path.join(__dirname, '..', 'assets', p);
const C = p => path.join(__dirname, '..', 'concept', p);
const DOC = 'C:/Users/ALEXBA~1/AppData/Local/Temp/claude/3cbd6531112fd0df/5f41baa2-5e05-4145-86ba-2ac348c6759d/scratchpad/docimg/images';
const SRC = 'C:/Users/alexbashevnik/OneDrive/Desktop/artem_suki/Кож изделия';

// 1. новые вырезки -> img/<id>.webp (1600x1067) и img/m/<id>.webp (800x534)
const CUTS = ['bison-chocolate', 'practic-wine', 'rome-wine', 'salvador-chocolate', 'jacob-green', 'california-caramel'];

// 2. фото Артёма, снятые в руках: кладём первым кадром в галерею модели
const GAL = {
  'buffett-1': SRC + '/Сумка мессенджер/Баффет/шок3.jpg',
  'ds-1': SRC + '/Сумка дорожная/Сумка дорожная DS/зел1.jpg',
  'cambridge-1': SRC + '/Сумка дорожная/Кембридж (DS + доп ремешок + больше)/шок6.jpg',
  'stylemen-1': DOC + '/image22.png',
};

(async () => {
  fs.mkdirSync(C('img/m'), { recursive: true });
  for (const id of CUTS) {
    const src = A('cutouts/' + id + '.webp');
    await sharp(src).resize(1600, 1067).webp({ quality: 84, alphaQuality: 90, effort: 6 }).toFile(C('img/' + id + '.webp'));
    await sharp(src).resize(800, 534).webp({ quality: 80, alphaQuality: 88, effort: 6 }).toFile(C('img/m/' + id + '.webp'));
    console.log('cut', id, Math.round(fs.statSync(C('img/' + id + '.webp')).size / 1024) + 'KB');
  }
  for (const [name, f] of Object.entries(GAL)) {
    await sharp(f).rotate().resize(1500, 1500, { fit: 'inside', withoutEnlargement: true }).webp({ quality: 80, effort: 6 }).toFile(C('img/g/' + name + '.webp'));
    await sharp(f).rotate().resize(240, 240, { fit: 'cover' }).webp({ quality: 82 }).toFile(C('img/t/' + name + '.webp'));
    console.log('gallery', name, Math.round(fs.statSync(C('img/g/' + name + '.webp')).size / 1024) + 'KB');
  }
  // 3. фото для пункта About us в меню — фирменная бирка
  await sharp(DOC + '/image21.jpg').rotate().resize(1000, 1000, { fit: 'inside' }).webp({ quality: 72, effort: 6 }).toFile(C('img/menu-about.webp'));
  console.log('menu-about', Math.round(fs.statSync(C('img/menu-about.webp')).size / 1024) + 'KB');

  // 4. bbox.js заново по всем вырезкам
  const box = {};
  for (const f of fs.readdirSync(A('cutouts')).sort()) {
    const id = f.replace(/\.webp$/, '');
    const { data, info } = await sharp(A('cutouts/' + f)).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    let x0 = info.width, y0 = info.height, x1 = 0, y1 = 0;
    for (let y = 0; y < info.height; y++) for (let x = 0; x < info.width; x++) {
      if (data[(y * info.width + x) * 4 + 3] > 40) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    }
    const r = v => Math.round(v * 1e4) / 1e4;
    box[id] = [r(x0 / info.width), r(y0 / info.height), r((x1 + 1) / info.width), r((y1 + 1) / info.height)];
  }
  fs.writeFileSync(C('bbox.js'),
    '// Габариты сумок на вырезанных кадрах (доли кадра: x0, y0, x1, y1) — для ряда «в масштабе»\nwindow.BBOX = '
    + JSON.stringify(box) + ';\n');
  console.log('bbox.js:', Object.keys(box).length, 'кадров');
})().catch(e => { console.error(e); process.exit(1); });
