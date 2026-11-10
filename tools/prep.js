// Шаг 1: исходники -> PNG (с учётом EXIF-поворота)
const sharp = require('sharp'), path = require('path'), fs = require('fs');
const SRC = 'C:/Users/alexbashevnik/OneDrive/Desktop/artem_suki/Кож изделия';
(async () => {
  for (const x of require('./selection.json')) {
    const out = path.join('../assets/src-png', x.id + '.png');
    if (!fs.existsSync(out)) await sharp(path.join(SRC, x.f)).rotate().png().toFile(out);
  }
  console.log('prep done');
})();
