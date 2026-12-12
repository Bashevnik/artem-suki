// Веб-версии вырезок 1600x1067 и 800x534 с повышением резкости.
// Половина сумок снята на 800x533, и при подгонке под холст 2040px их растягивает втрое —
// после такого апскейла нерезкая маска возвращает заметную часть детали. Силу подбираем
// по измеренной резкости самой вырезки: мягким кадрам больше, уже резким — минимум.
const sharp = require('sharp'); sharp.cache(false);
const fs = require('fs'), path = require('path');
const A = p => path.join(__dirname, '..', 'assets', p);
const C = p => path.join(__dirname, '..', 'concept', p);

async function sharpness(file) {
  const { data, info } = await sharp(file).ensureAlpha().resize({ width: 1200, fit: 'inside' }).raw().toBuffer({ resolveWithObject: true });
  const W = info.width, H = info.height, g = p => 0.299 * data[p] + 0.587 * data[p + 1] + 0.114 * data[p + 2];
  let s = 0, n = 0;
  for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
    const i = (y * W + x) * 4;
    if (data[i + 3] < 200 || data[i - 4 + 3] < 200 || data[i + 4 + 3] < 200 || data[i - W * 4 + 3] < 200 || data[i + W * 4 + 3] < 200) continue;
    s += Math.abs(4 * g(i) - g(i - 4) - g(i + 4) - g(i - W * 4) - g(i + W * 4)); n++;
  }
  return s / Math.max(1, n);
}
const level = s => s < 5 ? { sigma: 1.1, m1: 0.35, m2: 1.4 } : s < 9 ? { sigma: 0.9, m1: 0.3, m2: 1.0 } : { sigma: 0.7, m1: 0.25, m2: 0.6 };

(async () => {
  let total = 0;
  const only = process.argv.slice(2); // без аргументов — все сумки
  for (const f of fs.readdirSync(A('cutouts')).sort()) {
    if (only.length && !only.includes(f.replace(/.webp$/, ''))) continue;
    const id = f.replace(/\.webp$/, ''), src = A('cutouts/' + f);
    const s = await sharpness(src), k = level(s);
    const big = await sharp(src).resize(1600, 1067, { kernel: 'lanczos3' }).sharpen(k).webp({ quality: 88, alphaQuality: 92, effort: 6 }).toBuffer();
    const sml = await sharp(src).resize(800, 534, { kernel: 'lanczos3' }).sharpen({ sigma: k.sigma * 0.8, m1: k.m1, m2: k.m2 * 0.8 }).webp({ quality: 82, alphaQuality: 90, effort: 6 }).toBuffer();
    fs.writeFileSync(C('img/' + f), big); fs.writeFileSync(C('img/m/' + f), sml);
    total += big.length + sml.length;
    console.log(id.padEnd(20), 'резкость ' + s.toFixed(1).padStart(5), 'σ' + k.sigma, Math.round(big.length / 1024) + '+' + Math.round(sml.length / 1024) + 'KB');
  }
  console.log('итого', (total / 1048576).toFixed(2) + ' MB на 32 сумки');
})();
