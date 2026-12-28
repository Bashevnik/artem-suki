// Веб-версии для концепта: вырезанные сумки 1600x1067, лайфстайл до 1920px, фактуры
const sharp = require('sharp'); sharp.cache(false);
const fs = require('fs'), path = require('path');
const SRC = 'C:/Users/alexbashevnik/OneDrive/Desktop/artem_suki/Кож изделия';
const OUT = '../concept/img';
const life = {
  'life-cambridge-stairs': ['Сумка дорожная/Кембридж (DS + доп ремешок + больше)/шоколад1.jpg', 1920],
  'life-bison-suit': ['../саит Сумки фото/саит Сумки фото/Бизон/Табак/табак4.jpg', 1280], // из присылки 28.12
  'life-sheffield-shoes': ['Сумка дорожная/Шефилд (Sport_Gym)/10син.jpg', 1280],
  'life-everyday': ['Сумка мессенджер/Эвридэй/виски1.jpg', 1800],
  'life-california': ['Рюкзак/Рюкзак Калифорния (почти обычный рюкзак)/a3.jpg', 1588],
  'tex-crazyhorse': ['Сумка дорожная/Бизон(самая здоровая 3 кармана)/табак4.jpg', 1800],
  'tex-saffiano': ['Сумка дорожная/Кембридж (DS + доп ремешок + больше)/стр2.jpg', 1280],
  'tex-kentucky': ['Рюкзак/рюкзак Рим (Более широкий, унисекс)/бордо9.jpg', 1280],
  'tex-engrave': ['Сумка мессенджер/Сумка Роджер/гравировка табак/13табак.jpg', 1280],
};
(async () => {
  let total = 0;
  for (const f of fs.readdirSync('../assets/cutouts')) {
    const buf = await sharp(path.join('../assets/cutouts', f)).resize(1600, 1067).webp({ quality: 84, alphaQuality: 90, effort: 6 }).toBuffer();
    fs.writeFileSync(path.join(OUT, f), buf); total += buf.length;
  }
  for (const [id, [f, max]] of Object.entries(life)) {
    const buf = await sharp(path.join(SRC, f)).rotate().resize(max, max, { fit: 'inside' }).webp({ quality: 78, effort: 6 }).toBuffer();
    fs.writeFileSync(path.join(OUT, id + '.webp'), buf); total += buf.length;
  }
  console.log('files', fs.readdirSync(OUT).length, 'total', (total / 1048576).toFixed(1) + ' MB');
})();
