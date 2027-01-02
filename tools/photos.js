// Галереи из фото производителя (папка artem_suki): по расцветкам, в порядке от лучшего кадра к худшему.
// Порядок = порядок в списке. Поменяли список — запустить `node tools/photos.js`, затем `node tools/build-index.js`.
// Пишет concept/img/g/<модель>-<цвет>-<место>.webp (до 1600 px), g/m/ (до 900 px, телефоны),
// img/t/ (миниатюры 240 px) и tools/photos.json с размерами — по нему render.js строит галерею.
const sharp = require(process.env.SHARP || 'sharp'); sharp.cache(false);
const fs = require('fs'), path = require('path'), tags = require('./tags'); // бирки с тиснением затираются
const SRC = process.env.PHOTOS_SRC || 'C:/Users/alexbashevnik/OneDrive/Desktop/artem_suki';
const ZIP = 'саит Сумки фото/саит Сумки фото/'; // первый архив: Бизон и Кембридж
const twice = d => `${d}/${d}`; // новые папки распакованы «папка в папке»
const SALV = 'Кож изделия/Рюкзак/рюкзак Сальвадор (обычный + карман)';
const CAL = 'Кож изделия/Рюкзак/Рюкзак Калифорния (почти обычный рюкзак)';
const NEW = d => `30-12/Рюкзак ${d}`; // архивы из Telegram 29–30.12
const NEW31 = d => `31-12/${d}`; // архивы из Telegram 30–31.12
const NEW0201 = d => `02-01/${d}`; // архивы из Telegram 02.01.2027
const EVERY = 'Кож изделия/Сумка мессенджер/Эвридэй';
const IMG = path.join(__dirname, '../concept/img');

// [папка, начало имени, номера по местам, конец имени]. Номер '' — файл без цифры.
// Если у расцветки кадры из двух папок — список из таких троек, по порядку.
const SETS = {
  bison: {
    chocolate: [ZIP + 'Бизон/Шоколад', 'шоколад', [1, 2, 5, 6, 4, 3, 7]],
    wine: [ZIP + 'Бизон/Бордо (Burgundy)', 'Бордо', [1, 2, 3, 4]],
    green: [ZIP + 'Бизон/Зеленыи', 'зеленая', ['', 1, 3, 5, 2, 4]],
    tobacco: [ZIP + 'Бизон/Табак', 'табак', [1, 2, 4, 6, 3, 5]],
    olive: [ZIP + 'Бизон/Оливковыи', 'олива', [4, 2, 11, 13]],
  },
  cambridge: {
    chocolate: [ZIP + 'Кэмбридж/Кэмбридж шокол КреизиХорс', 'шок', [3, 6, 5, 1, 4, 2, 8, 7]],
    black: [ZIP + 'Кэмбридж/Кэмбридж черн Сафьяно', ['саф', 'стр'], [2, 1, 4, 6, 7, 3, 5]],
  },
  ds: {
    green: [twice('DS зеленыи+шоколад Креизи'), 'зел', [1, 3, 5, 2, 4]],
    // чёрных в новых папках нет — кадры из прежней присылки
    black: ['Кож изделия/Сумка дорожная/Сумка дорожная DS', 'черная', [4, 1, 2, 5, 3]],
    whiskey: [
      [twice('DS виски+шоколад Креизи'), 'виски+шок', [1, 2, 3, 5, 4]], // Crazy Horse, студийные
      [twice('DS виски на Кентуки'), 'лак', [2, 1, 3, 5, 4]],           // Kentucky, из мастерской
    ],
    olive: [twice('DS олива+черни на Креизи'), 'Олива-черн', [1, 2, 4, 3]],
  },
  safari: {
    // имя папки у Артёма: кожа+канвас; набор берётся по цвету кожи
    whiskey: [twice('Сафари зелен+виски'), 'зел+виски', [1, 3, 2, 6, 7, 4, 5]],
    tobacco: [twice('Сафари синии+табак'), 'табак+тс', [5, 1, 4, 3, 8, 7, 6]],
    black: [twice('Сафари черныи'), 'черная', [1, 2, 3, 6, 7, 4, 5]],
    chocolate: [twice('Сафари черныи+шоколад'), 'шок+черн', [2, 1, 3]],
  },
  roger: {
    tobacco: ['20261229-140854/' + twice('Роджер табак'), '', [2, 1, 3, 4, 5], 'табак'],
    chocolate: ['20261229-140854/' + twice('Роджер шоколад'), 'шок', [5, 1, 3, 4, 2]],
  },
  sheffield: {
    navy: [twice('Шефилд синии'), '', [1, 3, 6, 4, 2, 5], 'син'], // первым — открытый боковой отсек
  },
  transformer: {
    navy: [twice('Сумка-Трансформер'), '', [5, 3, 2, 1, 4], 'синии+табак'],
  },
  buffett: {
    chocolate: [twice('Баффет шоколад'), 'шок', [3, 1, 2, 4, 5]],
    whiskey: [
      [twice('Баффет виски'), 'виски', [1, 2, 3, 5, 4]],
      ['30-12/Баффет виски на Кентуки', '', [1, 2, 3, 4, 5, 6]], // Kentucky
    ],
    black: [twice('Баффет черныи'), 'черный', [4, 3, 1, 2, 5, 6, 7]],
    tobacco: [twice('Баффет табак'), 'табак', [6, 3, 1, 2, 5, 4]],
  },
  california: {
    // три двухцветных архива совпадают байт в байт с файлами из «Кож изделия», берём оттуда
    wine: [CAL, 'бордо+шокол', [1, 2, 3, 4, 5]],
    whiskey: [NEW('Калифорния виски'), 'виски', [1, 2, 3, 4, 5, 6]],
    black: [
      [NEW('Калифорния черныи'), 'черн', [1, 2, 3, 4, 5]],
      [NEW('Калифорния черныи+оливковыи'), 'черн+хаки', [1, 2, 3, 4]],
    ],
    green: [[CAL, 'зел +корич', [0]], [CAL, 'зел+корич', [3, 1, 4, 2]]],
    navy: [
      [CAL, 'син+черн', [4, 1, 3, 5, 9, 8]],
      [NEW('Калифорния синии+табак'), 'синий+табак', [1, 2, 3, 4, 5]],
    ],
  },
  rome: { // всё на Kentucky
    wine: [NEW('Рим бордо Кентуки'), 'бордо', [1, 2, 3, 4, 5]],
    green: [NEW('Рим зеленыи Кентуки'), '', [1, 2, 3, 4, 5], 'зел'],
    tobacco: [NEW('Рим табак Кентуки'), '', [1, 2, 3, 4, 5, 6], 'табак'],
  },
  jacob: {
    green: [NEW31('Рюкзак Jacob зеленыи'), 'зел', [1, 2, 3, 4, 5]],
    black: [NEW31('Рюкзак Jacob черныи'), 'черн', [1, 2, 3, 4, 5, 6]],
    whiskey: [NEW31('Рюкзак Jacob виски'), 'виски', [1, 2, 3, 4, 5, 6]],
    chocolate: [NEW31('Рюкзак Jacob шоколад'), 'шоколад', [1, 2, 3, 4, 5]], // «шоколад6» — это байт в байт «черн6»
    tobacco: [NEW31('Рюкзак Jacob табак'), 'табак', [1, 2, 3, 4, 5, 6]],
    navy: [NEW31('Рюкзак Jacob синии'), 'синий', [1, 2, 3]],
  },
  praktik: {
    wine: [NEW31('Практик бордо'), 'бордо', [1, 2, 3, 4, 5]],
    chocolate: [NEW31('Практик шоколад'), 'шок', [1, 2, 3, 4, 5, 6]],
    olive: [NEW31('Практик олива'), 'олива', [1, 2, 3, 4, 5]],
    navy: [NEW31('Практик синии'), 'синий', [1, 2, 3, 4, 5]],
  },
  bronx: {
    green: [NEW31('Портфель Бронкс зеленыи+шоколад'), 'зел+шок', [1, 2, 3, 4]],
    whiskey: [
      [NEW0201('Портфель Бронкс виски'), 'виски', [2, 1, 3, 4, 5]],
      [NEW31('Портфель Бронкс виски+синии'), ['виски+синий', 'виск+синий'], [1, 2, 3, 4, 5, 6, 7]], // первый файл назван «Виск+Синий1»
    ],
    chocolate: [NEW0201('Портфель Бронкс шоколад'), 'шоколад', [3, 1, 2, 4, 7, 5, 6]],
    black: [NEW0201('Портфель Бронкс черныи'), 'черный', [1, 2, 3, 4, 5]],
    navy: [NEW0201('Портфель Бронкс синии+шоколад'), 'синий+шокол', [3, 1, 2, 4, 5, 6]],
  },
  salvador: {
    chocolate: [[SALV, 'шок', [3]], [SALV, 'корич', [7, 12, 4, 16]]],
    tobacco: [SALV, 'рыжик', [1, 4, 12, 8, 9, 10]],
    black: [SALV, 'черн', [1, 5, 7, 12, 9]], // кожа Kentucky
  },
  satchel: {
    // кадр 7 с надписью поверх фото и мелкий кадр 1 не берём
    whiskey: ['Кож изделия/Сумка мессенджер/Саквояж', 'виски-шок', [6, 2, 3, 5, 4, 8, 9]],
    chocolate: [twice('Саквояж шоколад+черн'), 'шок+черн', [2, 1, 3, 4]],
  },
  stylemen: {
    whiskey: [twice('Стильмен виски+шоколад'), 'виски+шоколад', [3, 1, 2, 4, 5]],
    chocolate: [twice('Стильмен шоколад'), 'шок', [5, 1, 3, 2, 4]],
    wine: [twice('Стильмен бордо+черн'), 'бордо', [1, 2, 3]],
    green: [twice('Стильмен зеленыи+черныи'), 'зел+ч ', [3, 2, 6, 4, 5]], // «зел+ч 1» всего 310×430 — не берём
    olive: [twice('Стильмен олива+шоколад'), 'олива+шок', [2, 1, 3]],
  },
  everyday: {
    whiskey: [twice('Эвридеи виски'), 'виски', [2, 1, 4, 3, 5, 6]],
    navy: [twice('Эвридеи синии'), 'синий', [1, 6, 2, 4, 3, 5]],
    chocolate: [twice('Эвридеи шоколад'), 'корич', [1, 2, 3, 4, 5]],
    // зелёного, табачного и оливкового в новой присылке нет — кадры из прежней, чтобы расцветки сайта не остались без фото
    green: [EVERY, 'зеленый', [1, 2, 3]],
    tobacco: [EVERY, 'табак', [4]],
    olive: [EVERY, 'олива', [2]],
  },
};

const norm = s => s.normalize('NFC').toLowerCase();
function find(dir, prefix, n, tail = '') {
  const names = [].concat(prefix).flatMap(p => ['jpg', 'jpeg', 'png', 'webp'].map(e => norm(`${p}${n}${tail}.${e}`)));
  const f = fs.readdirSync(path.join(SRC, dir)).find(f => names.includes(norm(f)));
  if (!f) throw new Error(`нет кадра ${dir}/${prefix}${n}`);
  return path.join(SRC, dir, f);
}

(async () => {
  fs.mkdirSync(path.join(IMG, 'g/m'), { recursive: true });
  const only = process.argv.slice(2); // node photos.js rome buffett:whiskey — только эти модели или расцветки, остальное берётся из photos.json
  const out = only.length ? JSON.parse(fs.readFileSync(path.join(__dirname, 'photos.json'))) : {};
  let before = 0, after = 0;
  for (const [model, colours] of Object.entries(SETS)) {
    const wanted = colour => !only.length || only.includes(model) || only.includes(`${model}:${colour}`);
    if (!Object.keys(colours).some(wanted)) continue;
    if (!only.length || only.includes(model)) out[model] = {};
    for (const [colour, spec] of Object.entries(colours).filter(([c]) => wanted(c))) {
      out[model][colour] = [];
      const files = (Array.isArray(spec[0]) ? spec : [spec]).flatMap(([dir, prefix, order, tail]) => order.map(n => find(dir, prefix, n, tail)));
      for (let k = 0; k < files.length; k++) {
        const src = files[k], id = `${model}-${colour}-${k + 1}`;
        const pic = await tags.load(sharp, src);
        const save = (file, max, q) => pic.clone().resize(max, max, { fit: 'inside', withoutEnlargement: true }).webp({ quality: q, effort: 6, smartSubsample: true }).toFile(path.join(IMG, file));
        const full = await save(`g/${id}.webp`, 1600, 78);
        const small = Math.max(full.width, full.height) > 900 ? await save(`g/m/${id}.webp`, 900, 76) : null;
        await pic.clone().resize(240, 240, { fit: 'cover' }).webp({ quality: 74, effort: 6 }).toFile(path.join(IMG, `t/${id}.webp`));
        out[model][colour].push({ w: full.width, h: full.height, sw: small ? small.width : 0 });
        before += fs.statSync(src).size; after += full.size;
      }
    }
  }
  fs.writeFileSync(path.join(__dirname, 'photos.json'), JSON.stringify(out) + '\n');
  console.log(Object.entries(out).map(([m, c]) => `${m}: ${Object.entries(c).map(([k, v]) => `${k} ${v.length}`).join(', ')}`).join('\n'));
  console.log(`оригиналы ${(before / 1048576).toFixed(1)} МБ → крупные webp ${(after / 1048576).toFixed(1)} МБ`);
})();
