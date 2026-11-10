// Галереи товаров (3 фото на модель) + иллюстрации из ТЗ для страниц категорий
const sharp = require('sharp'); sharp.cache(false);
const fs = require('fs'), path = require('path');
const SRC = 'C:/Users/alexbashevnik/OneDrive/Desktop/artem_suki/Кож изделия';
const OUT = '../concept/img/g';
const D = {
  bison: 'Сумка дорожная/Бизон(самая здоровая 3 кармана)', cambridge: 'Сумка дорожная/Кембридж (DS + доп ремешок + больше)',
  ds: 'Сумка дорожная/Сумка дорожная DS', safari: 'Сумка дорожная/Сумка Safari (канвас + кожа)', sheffield: 'Сумка дорожная/Шефилд (Sport_Gym)',
  jacob: 'Рюкзак/рюкзак Jacob (5 карманов)', california: 'Рюкзак/Рюкзак Калифорния (почти обычный рюкзак)',
  rome: 'Рюкзак/рюкзак Рим (Более широкий, унисекс)', salvador: 'Рюкзак/рюкзак Сальвадор (обычный + карман)',
  buffett: 'Сумка мессенджер/Баффет', bronx: 'Сумка мессенджер/Портфель Бронкс', praktik: 'Сумка мессенджер/Практик',
  satchel: 'Сумка мессенджер/Саквояж', stylemen: 'Сумка мессенджер/Сумка Стильмен', everyday: 'Сумка мессенджер/Эвридэй',
};
const PICK = {
  bison: ['табак14.jpg', 'зеленая3.jpg', 'табак7.jpg'], cambridge: ['шоколад1.jpg', 'стр2.jpg', 'шок3.jpg'],
  ds: ['черная1.jpeg', 'Олива-черн2.jpg', 'черная5.jpeg'], safari: ['табак+тс1.jpeg', 'табак+тс2.jpeg', 'черная5.jpg'],
  sheffield: ['10син.jpg', '2син.jfif', '17син.jpg'], jacob: ['Оливковый10.jpg', 'табак1.jpg', 'шоколад1.jpg'],
  california: ['a3.jpg', 'син+черн2.jpg', 'бордо+корич2.jpeg'], rome: ['язел20.jpg', 'корич7.jpg', 'бордо9.jpg'],
  salvador: ['рыжик8.jpg', 'корич10jpg.jpg', 'черн3.jpg'], buffett: ['виски2.jpg', 'корич2.jpg', 'шок4.jpg'],
  bronx: ['виски+синий12.jpeg', 'зеленый2.jpeg', 'шоколад12.jpg'], praktik: ['Табак1.jpeg', 'олива6.jpeg', 'бордо11.jpg'],
  satchel: ['виски-шок4.jpg', 'виски-шок8.jpg', 'шок+черн4.jpg'], stylemen: ['виски+шоколад6.jpg', 'зел+шок 2.jpg', 'олива+шоколад2.jpg'],
  everyday: ['виски1.jpg', 'табак4.jpg', 'олива2.jpg'],
};
const PAGE = { // иллюстрации, которые ТЗ просит на страницах категорий
  'bp-people': ['rome', 'язел16.jpg'], 'bp-laptop': ['rome', 'корич7.jpg'], 'bp-strap': ['salvador', 'рыжик9.jpg'],
  'ms-walk': ['buffett', 'ВисШок4 muzhskaya-kozhanaya-sumka-ukrainskogo-brenda.1800x1200w.jpg'], 'ms-laptop': ['bronx', 'шоколад11.jpg'], 'ms-strap': ['stylemen', 'виски+шоколад7.jpg'],
  'tr-open': ['bison', 'олива13.jpg'],
};
const norm = s => s.normalize('NFC').toLowerCase();
const find = (dir, name) => fs.readdirSync(path.join(SRC, dir)).find(f => norm(f) === norm(name));
async function out(dir, file, id, max) {
  const m = await sharp(path.join(SRC, dir, file)).metadata();
  await sharp(path.join(SRC, dir, file)).rotate().resize(max, max, { fit: 'inside', withoutEnlargement: true }).webp({ quality: 76, effort: 6 }).toFile(path.join(OUT, id + '.webp'));
  return `${m.width}x${m.height}`;
}
(async () => {
  const report = [];
  for (const [mid, list] of Object.entries(PICK)) {
    let k = 1;
    for (const name of list) {
      const f = find(D[mid], name);
      if (!f) { report.push(`MISSING ${mid}/${name}`); continue; }
      report.push(`${mid}-${k} ${await out(D[mid], f, `${mid}-${k}`, 1500)} ${name}`); k++;
    }
  }
  for (const [id, [mid, name]] of Object.entries(PAGE)) {
    const f = find(D[mid], name);
    if (!f) { report.push(`MISSING page ${id} ${name}`); continue; }
    report.push(`${id} ${await out(D[mid], f, id, 1600)} ${name}`);
  }
  console.log(report.join('\n'));
})();
