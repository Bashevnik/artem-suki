// Шаг 3: единый формат. Холст 2400x1600, сумка вписана в 2040x1340, стоит на общей линии y=1500.
const sharp = require('sharp'), path = require('path'), fs = require('fs');
const W = 2400, H = 1600, BOX_W = 2040, BOX_H = 1340, FLOOR = 1500;
const list = require('./selection.json');
async function bbox(buf) {
  const { data, info } = await sharp(buf).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  let x0 = info.width, y0 = info.height, x1 = 0, y1 = 0;
  for (let y = 0; y < info.height; y++) for (let x = 0; x < info.width; x++) {
    if (data[(y * info.width + x) * 4 + 3] > 40) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  }
  return { left: x0, top: y0, width: x1 - x0 + 1, height: y1 - y0 + 1 };
}
(async () => {
  const tiles = [];
  for (const x of list) {
    const raw = fs.readFileSync(path.join('../assets/clean-cut', x.id + '.png'));
    const b = await bbox(raw);
    const s = Math.min(BOX_W / b.width, BOX_H / b.height);
    const w = Math.round(b.width * s), h = Math.round(b.height * s);
    const bag = await sharp(raw).extract(b).resize(w, h, { kernel: 'lanczos3' }).png().toBuffer();
    const canvas = sharp({ create: { width: W, height: H, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
      .composite([{ input: bag, left: Math.round((W - w) / 2), top: FLOOR - h }]);
    const out = await canvas.webp({ quality: 88, alphaQuality: 100, effort: 5 }).toBuffer();
    fs.writeFileSync(path.join('../assets/cutouts', x.id + '.webp'), out);
    tiles.push(await sharp(out).flatten({ background: '#e8e1d6' }).resize(600, 400).jpeg().toBuffer());
    console.log(x.id.padEnd(18), 'src bag', b.width + 'x' + b.height, 'scale', s.toFixed(2), Math.round(out.length / 1024) + 'KB');
  }
  const cols = 5, rows = Math.ceil(tiles.length / cols);
  await sharp({ create: { width: cols * 600, height: rows * 400, channels: 3, background: '#e8e1d6' } })
    .composite(tiles.map((t, i) => ({ input: t, left: (i % cols) * 600, top: Math.floor(i / cols) * 400 })))
    .jpeg({ quality: 80 }).toFile('../assets/review.jpg');
})();
