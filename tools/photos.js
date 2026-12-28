// Галереи из папки «саит Сумки фото»: по расцветкам, в порядке от лучшего кадра к худшему.
// Порядок = порядок в списке. Поменяли список — запустить `node tools/photos.js`, затем `node tools/build-index.js`.
// Пишет concept/img/g/<модель>-<цвет>-<место>.webp (до 1600 px), g/m/ (до 900 px, телефоны),
// img/t/ (миниатюры 240 px) и tools/photos.json с размерами — по нему render.js строит галерею.
const sharp = require(process.env.SHARP || 'sharp'); sharp.cache(false);
const fs = require('fs'), path = require('path');
const SRC = process.env.PHOTOS_SRC || 'C:/Users/alexbashevnik/OneDrive/Desktop/artem_suki/саит Сумки фото/саит Сумки фото';
const IMG = path.join(__dirname, '../concept/img');

// [папка, начало имени, номера по местам]. Номер '' — файл без цифры.
const SETS = {
  bison: {
    chocolate: ['Бизон/Шоколад', 'шоколад', [1, 2, 5, 6, 4, 3, 7]],
    wine: ['Бизон/Бордо (Burgundy)', 'Бордо', [1, 2, 3, 4]],
    green: ['Бизон/Зеленыи', 'зеленая', ['', 1, 3, 5, 2, 4]],
    tobacco: ['Бизон/Табак', 'табак', [1, 2, 4, 6, 3, 5]],
    olive: ['Бизон/Оливковыи', 'олива', [4, 2, 11, 13]],
  },
  cambridge: {
    chocolate: ['Кэмбридж/Кэмбридж шокол КреизиХорс', 'шок', [3, 6, 5, 1, 4, 2, 8, 7]],
    black: ['Кэмбридж/Кэмбридж черн Сафьяно', ['саф', 'стр'], [2, 1, 4, 6, 7, 3, 5]],
  },
};

const norm = s => s.normalize('NFC').toLowerCase();
function find(dir, prefix, n) {
  const names = [].concat(prefix).flatMap(p => ['jpg', 'jpeg'].map(e => norm(`${p}${n}.${e}`)));
  const f = fs.readdirSync(path.join(SRC, dir)).find(f => names.includes(norm(f)));
  if (!f) throw new Error(`нет кадра ${dir}/${prefix}${n}`);
  return path.join(SRC, dir, f);
}

(async () => {
  fs.mkdirSync(path.join(IMG, 'g/m'), { recursive: true });
  const out = {};
  let before = 0, after = 0;
  for (const [model, colours] of Object.entries(SETS)) {
    out[model] = {};
    for (const [colour, [dir, prefix, order]] of Object.entries(colours)) {
      out[model][colour] = [];
      for (let k = 0; k < order.length; k++) {
        const src = find(dir, prefix, order[k]), id = `${model}-${colour}-${k + 1}`;
        const save = (file, max, q) => sharp(src).rotate().resize(max, max, { fit: 'inside', withoutEnlargement: true }).webp({ quality: q, effort: 6, smartSubsample: true }).toFile(path.join(IMG, file));
        const full = await save(`g/${id}.webp`, 1600, 78);
        const small = Math.max(full.width, full.height) > 900 ? await save(`g/m/${id}.webp`, 900, 76) : null;
        await sharp(src).rotate().resize(240, 240, { fit: 'cover' }).webp({ quality: 74, effort: 6 }).toFile(path.join(IMG, `t/${id}.webp`));
        out[model][colour].push({ w: full.width, h: full.height, sw: small ? small.width : 0 });
        before += fs.statSync(src).size; after += full.size;
      }
    }
  }
  fs.writeFileSync(path.join(__dirname, 'photos.json'), JSON.stringify(out) + '\n');
  console.log(Object.entries(out).map(([m, c]) => `${m}: ${Object.entries(c).map(([k, v]) => `${k} ${v.length}`).join(', ')}`).join('\n'));
  console.log(`оригиналы ${(before / 1048576).toFixed(1)} МБ → крупные webp ${(after / 1048576).toFixed(1)} МБ`);
})();
