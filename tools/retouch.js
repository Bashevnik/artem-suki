// Ретушь готовых вырезок: убрать остатки фона и вытисненный логотип производителя.
// Запуск: node retouch.js   (правит assets/cutouts/*.webp на месте)
const sharp = require('sharp'); sharp.cache(false);
const fs = require('fs'), path = require('path');
const A = p => path.join(__dirname, '..', 'assets', p);

// Bison шоколад: над сумкой остались куски ступеней. Выше линии корпуса оставляем
// только тёмную кожу ручек, светлый/серый фон гасим.
async function cleanAbove(id, { below, maxL = 255, minSat = 0.22 }) {
  const { data, info } = await sharp(A('cutouts/' + id + '.webp')).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  let k = 0;
  for (let y = 0; y < below; y++) for (let x = 0; x < info.width; x++) {
    const i = (y * info.width + x) * 4;
    if (!data[i + 3]) continue;
    const r = data[i], g = data[i + 1], b = data[i + 2];
    const mx = Math.max(r, g, b), mn = Math.min(r, g, b);
    const sat = mx ? (mx - mn) / mx : 0;
    if (mx > maxL || sat <= minSat) { data[i + 3] = 0; k++; }
  }
  await sharp(data, { raw: { width: info.width, height: info.height, channels: 4 } })
    .webp({ quality: 88, alphaQuality: 100, effort: 5 }).toFile(A('cutouts/' + id + '.webp'));
  console.log(id, 'очищено над корпусом:', k, 'px');
}

// Дымка фона в просвете между ручками остаётся полупрозрачной, сама кожа — плотная.
// Поэтому выше линии корпуса гасим всё, что не плотное, и сглаживаем край.
async function dropSemi(src, out, { below, min = 190 }) {
  const { data, info } = await sharp(A('cutouts/' + src + '.webp')).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  let k = 0;
  for (let y = 0; y < below; y++) for (let x = 0; x < info.width; x++) {
    const i = (y * info.width + x) * 4 + 3;
    if (data[i] && data[i] < min) { data[i] = 0; k++; }
  }
  const png = await sharp(data, { raw: { width: info.width, height: info.height, channels: 4 } }).png().toBuffer();
  const alpha = await sharp(png).extractChannel(3).blur(0.7).toBuffer();
  await sharp(png).removeAlpha().joinChannel(alpha)
    .webp({ quality: 88, alphaQuality: 100, effort: 5 }).toFile(A('cutouts/' + out + '.webp'));
  console.log(out, 'снята дымка:', k, 'px');
}

// Практик: вытиснен логотип SharkyFriends — переносим на его место чистый участок кожи рядом,
// с мягкими краями, чтобы шов не был виден.
async function patch(id, { x, y, w, h, fromX, fromY, feather = 14 }) {
  const f = A('cutouts/' + id + '.webp');
  const { data, info } = await sharp(f).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const W = info.width;
  const src = new Uint8ClampedArray(data);
  for (let dy = 0; dy < h; dy++) for (let dx = 0; dx < w; dx++) {
    const ti = ((y + dy) * W + x + dx) * 4, si = ((fromY + dy) * W + fromX + dx) * 4;
    if (!src[si + 3]) continue;
    const e = Math.min(dx, dy, w - 1 - dx, h - 1 - dy);
    const a = Math.min(1, e / feather);                   // 0 по краю заплатки, 1 в середине
    for (let c = 0; c < 3; c++) data[ti + c] = src[ti + c] * (1 - a) + src[si + c] * a;
  }
  await sharp(data, { raw: { width: W, height: info.height, channels: 4 } })
    .webp({ quality: 88, alphaQuality: 100, effort: 5 }).toFile(f);
  console.log(id, 'логотип закрыт заплаткой', w + 'x' + h);
}

(async () => {
  const job = process.argv[2];
  if (job === 'patch') { const [,,,id,x,y,w,h,fx,fy,fe] = process.argv; await patch(id,{x:+x,y:+y,w:+w,h:+h,fromX:+fx,fromY:+fy,feather:fe?+fe:14}); return; }
  // ВНИМАНИЕ: cleanAbove режет по абсолютной координате холста. После пересборки сумки
  // (upscale2) она стоит иначе, и прежний рез уничтожал верх сумки. Сейчас не нужен:
  // clean-cut бизона чистый. Запускать только осознанно: node retouch.js bison-above
  if (job === 'bison-above') await cleanAbove('bison-chocolate', { below: 760, maxL: 120 });
  if (job === 'bison-tobacco') await patch('bison-tobacco', { x: 1050, y: 1105, w: 165, h: 150, fromX: 1050, fromY: 1020 });
  if (!job || job === 'practic') await patch('practic-wine', { x: 795, y: 850, w: 150, h: 150, fromX: 795, fromY: 660 });
})().catch(e => { console.error(e); process.exit(1); });
