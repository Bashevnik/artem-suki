// Данные каталога. Цены — колонка «продажа РОН» из прайса; размеры, характеристики и сроки — из описаний производителя.
window.SITE = (() => {
  const RATE = 5.24;            // кросс-курс € → лей из листа «просчет» прайса
  // Адрес сервера оплаты (Cloudflare Worker, папка worker/). Без него сайт не собирается.
  const CHECKOUT_URL = 'https://abs-checkout.abs-checkout.workers.dev';
  const ENGRAVE = { s: 10, m: 12, l: 15, logo: 15 }; // € — ответ работодателя: «10–15 € в зависимости от гравировки»

  // Палитра кожи (из картинки «Choose your color» в материалах)
  const PALETTE = [
    { k: 'black', n: 'Black', c: '#1E1F21', img: 'img/sw/black.webp', lab: [16, 0, -1, 12] },
    { k: 'chocolate', n: 'Chocolate', c: '#3A2620', img: 'img/sw/chocolate.webp', lab: [24, 12, 10, 12] },
    { k: 'olive', n: 'Olive', c: '#6E5A45', img: 'img/sw/olive.webp', lab: [35, 6, 16, 11] },
    { k: 'tobacco', n: 'Tobacco', c: '#8A4E2E', img: 'img/sw/tobacco.webp', lab: [36, 20, 26, 13] },
    { k: 'whiskey', n: 'Whiskey', c: '#9A4430', img: 'img/sw/whiskey.webp', lab: [32, 24, 20, 13] },
    { k: 'caramel', n: 'Caramel', c: '#C8743E', img: 'img/sw/caramel.webp', lab: [46, 25, 34, 13] },
    { k: 'lightcaramel', n: 'Light caramel', c: '#C09866', img: 'img/sw/lightcaramel.webp', lab: [60, 11, 30, 12] },
    { k: 'wine', n: 'Wine', c: '#4A2340', img: 'img/sw/wine.webp', lab: [22, 20, -3, 11] },
    { k: 'green', n: 'Dark green', c: '#22423A', img: 'img/sw/green.webp', lab: [27, -14, 3, 11] },
    { k: 'denim', n: 'Denim', c: '#1F3F42', img: 'img/sw/denim.webp', lab: [25, -8, -6, 10] },
    { k: 'navy', n: 'Navy blue', c: '#23283A', img: 'img/sw/navy.webp', lab: [19, 1, -10, 11] },
    { k: 'red', n: 'Red', c: '#8E2F27', img: 'img/sw/red.webp', lab: [30, 36, 24, 10] },
  ];

  // Вырезанные кадры: модель, основной/доп. цвет из палитры, тон сцены и светлый тон карточки
  const BAGS = {
    'bison-green':      { model: 'bison',      main: 'green',    second: null,        dark: '#1C3226', tint: '#C9D3C7' },
    'bison-tobacco':    { model: 'bison',      main: 'tobacco',  second: null,        dark: '#5A3218', tint: '#DFCDBA' },
    'bison-wine':       { model: 'bison',      main: 'wine',     second: null,        dark: '#381622', tint: '#D8C8CE' },
    'bison-chocolate':  { model: 'bison',      main: 'chocolate',second: null,        dark: '#2A1C16', tint: '#D5CCC6' },
    'cambridge-black':  { model: 'cambridge',  main: 'black',    second: null,        dark: '#1A1A1B', tint: '#D2D1CD', leather: 'Saffiano' },
    'cambridge-chocolate': { model: 'cambridge', main: 'chocolate', second: null,     dark: '#2A1C16', tint: '#D5CCC6' },
    'ds-black':         { model: 'ds',         main: 'black',    second: null,        dark: '#1A1A1B', tint: '#D2D1CD', leather: 'Saffiano' },
    'ds-olive':         { model: 'ds',         main: 'olive',    second: 'black',     dark: '#34331E', tint: '#D4D2C1', split: true },
    'safari-tobacco':   { model: 'safari',     main: 'tobacco',  second: 'navy', dark: '#2A1C16', tint: '#D5D2CA', split: true },
    'safari-whiskey':   { model: 'safari',     main: 'whiskey',  second: 'green',     dark: '#4A2A1C', tint: '#D9D3C2', split: true },
    'sheffield-navy':   { model: 'sheffield',  main: 'navy',     second: null,        dark: '#182436', tint: '#CAD0DA' },
    'transformer-navy': { model: 'transformer', main: 'navy',     second: 'tobacco',   dark: '#182134', tint: '#CBD0D8', split: true },
    'jacob-olive':      { model: 'jacob',      main: 'olive',    second: null,        dark: '#34331E', tint: '#D4D2C1' },
    'jacob-black':      { model: 'jacob',      main: 'black',    second: null,        dark: '#1C1D20', tint: '#D1D1CF' },
    'jacob-green':      { model: 'jacob',      main: 'green',    second: null,        dark: '#1C3226', tint: '#C9D3C7' },
    'california-navy':  { model: 'california', main: 'navy',     second: 'black',     dark: '#182134', tint: '#CBD0D8' },
    'california-wine':  { model: 'california', main: 'wine',     second: 'denim',     dark: '#381826', tint: '#D7CAD0', split: true },
    'california-caramel': { model: 'california', main: 'caramel', second: null,        dark: '#5A3315', tint: '#E0CEBA' },
    'rome-brown':       { model: 'rome',       main: 'chocolate',second: null,        dark: '#401E0E', tint: '#DBCABE' },
    'rome-wine':        { model: 'rome',       main: 'wine',     second: null,        dark: '#381622', tint: '#D8C8CE' },
    'salvador-black':   { model: 'salvador',   main: 'black',    second: null,        dark: '#1A1A1B', tint: '#D2D1CD', leather: 'Kentucky' },
    'salvador-tobacco': { model: 'salvador',   main: 'tobacco',  second: null,        dark: '#5A3218', tint: '#DFCDBA' },
    'salvador-chocolate': { model: 'salvador', main: 'chocolate',second: null,        dark: '#2A1C16', tint: '#D5CCC6' },
    'buffett-whiskey':  { model: 'buffett',    main: 'whiskey',  second: null,        dark: '#482513', tint: '#DDCBBC' },
    'buffett-chocolate':{ model: 'buffett',    main: 'chocolate',second: null,        dark: '#2A1C16', tint: '#D5CCC6' },
    'bronx-green':      { model: 'bronx',      main: 'green',    second: 'chocolate', dark: '#1C3226', tint: '#C9D3C7', split: true },
    'bronx-navy':       { model: 'bronx',      main: 'navy',     second: null,        dark: '#182134', tint: '#CBD0D8' },
    'bronx-caramel':    { model: 'bronx',      main: 'caramel',  second: null,        dark: '#5A3315', tint: '#E0CEBA' },
    'bronx-whiskey':    { model: 'bronx',      main: 'whiskey',  second: 'wine',      dark: '#3A1A28', tint: '#DCCDBC', split: true },
    'roger-tobacco':    { model: 'roger',      main: 'tobacco',  second: null,        dark: '#5A3218', tint: '#DFCDBA' },
    'roger-chocolate':  { model: 'roger',      main: 'chocolate',second: null,        dark: '#2A1C16', tint: '#D5CCC6' },
    'practic-green':    { model: 'praktik',    main: 'green',    second: null,        dark: '#1C3226', tint: '#C9D3C7' },
    'practic-wine':     { model: 'praktik',    main: 'wine',     second: null,        dark: '#361426', tint: '#D8C8D1' },
    'satchel-whiskey':  { model: 'satchel',    main: 'whiskey',  second: 'chocolate', dark: '#4C2616', tint: '#DECCBE', split: true },
    'satchel-chocolate':{ model: 'satchel',    main: 'chocolate',second: 'black',     dark: '#2A1C16', tint: '#D5CCC6', split: true },
    'stylemen-whiskey': { model: 'stylemen',   main: 'whiskey',  second: 'chocolate', dark: '#4C2616', tint: '#DECCBE', split: true },
    'everyday-green':   { model: 'everyday',   main: 'green',    second: null,        dark: '#1C3226', tint: '#C9D3C7' },
    'everyday-tobacco': { model: 'everyday',   main: 'tobacco',  second: null,        dark: '#5A3218', tint: '#DFCDBA' },
  };

  // Размеры: у каждой сумки Mini / Midi / Maxi + «Custom size» (ответ работодателя 13.11).
  // Цены и габариты Mini/Maxi пришлёт производитель — пока add: null («цена по запросу»).
  // add — доля к базовой цене; base — какой размер выбран по умолчанию и стоит базовую цену.
  // 16.12 (лист «Таски Саня», п. 27): везде остаётся один размер Standard, остальное — кнопка «Custom size»
  const SZ = std => [
    { label: 'Standard', dims: std, add: 0, base: true },
  ];
  // Мессенджеры: размеры из описаний производителя (13,5″ / 15,5″ +10% / 17″ +20%)
  const MSG_SIZES = (h17 = 33, d = 10) => [
    { label: 'Standard', dims: `13.5″ · A4 · 38 × 27 × ${d} cm`, add: 0, base: true },
  ];
  // Срок пошива — ответ производителя 12.11: 10–14 дней для всех моделей
  const LEAD = '10–14 days';
  // Доставка: на сайте «бесплатно», а в цену заложено +20 € для Европы и +40 € для остальных стран (лист «Таски Саня», п. 11)
  const SHIP = { eu: 20, world: 40 };

  const MODELS = [
    { id: 'bison', shots: true, name: 'Bison', cat: 'travel', type: 'Travel bag', leather: 'Crazy Horse leather', lk: ['crazy-horse', 'saffiano', 'kentucky'], price: 1200, lead: LEAD, w: 55,
      sizes: SZ('55 × Ø30 cm · 43 L · 3.5 kg'),
      features: ['Genuine vintage Crazy Horse leather, 1.4–1.6 mm thick', 'Cattle leather, handmade', 'Scuffs give the bag an individual look in the Western style', 'Width 55 cm, diameter 30 cm, volume 43 L, weight 3.5 kg', 'Colour combinations are possible'],
      colors: ['bison-chocolate', 'bison-green', 'bison-tobacco', 'bison-wine'] },
    { id: 'cambridge', shots: true, name: 'Cambridge', cat: 'travel', type: 'Travel bag', leather: 'Crazy Horse or Saffiano leather', lk: ['crazy-horse', 'saffiano', 'kentucky'], price: 1100, lead: LEAD, w: 48,
      sizes: SZ('48 × 27 × 27 cm · 3 kg'),
      features: ['Dimensions meet international carry-on standards', 'Vintage leather, 1.5–1.7 mm thick', 'Ergonomic, adjustable handles', 'Adjustable shoulder strap with a double-layer leather overlay', 'Strap for securing the bag to a rolling suitcase', 'External open pocket for quick access', 'Internal leather zippered pocket for documents and valuables', 'Corners reinforced with additional patches', 'Rigid bottom with metal feet'],
      colors: ['cambridge-chocolate', 'cambridge-black'] },
    { id: 'ds', shots: true, name: 'DS', cat: 'travel', type: 'Travel bag', leather: 'Crazy Horse or Saffiano leather', lk: ['crazy-horse', 'saffiano', 'kentucky'], price: 1000, lead: LEAD, w: 48,
      sizes: SZ('48 × 27 × 27 cm · 3 kg'),
      features: ['Vintage Crazy Horse leather, 1.4–1.6 mm thick', 'Handles sewn around the circumference of the bag', 'Internal pocket for tickets, phone, documents or a gym pass', 'Adjustable shoulder strap made of two layers of leather', 'Metal hardware in matching colours', 'Metal feet protect the bottom from wear', 'Closes along its entire length with a metal zipper'],
      colors: ['ds-olive', 'ds-black'] },
    { id: 'safari', shots: true, name: 'Safari', cat: 'travel', type: 'Travel bag', leather: 'Crazy Horse leather and canvas', lk: ['crazy-horse', 'saffiano', 'kentucky'], price: 900, lead: LEAD, w: 50,
      sizes: SZ('50 × 28 × 25 cm · 2.5 kg'),
      features: ['Genuine Crazy Horse leather combined with heavy canvas', 'Full-size travel bag', 'Adjustable double-layer leather strap with a shoulder pad', 'External zippered pocket for quick access', 'Internal zippered pocket', 'Corners reinforced with leather patches', 'Thick, soft-touch lining', 'Solid bottom'],
      colors: ['safari-whiskey', 'safari-tobacco'] },
    { id: 'sheffield', shots: true, name: 'Sheffield', cat: 'travel', type: 'Gym bag', leather: 'Calfskin', lk: ['crazy-horse', 'saffiano', 'kentucky'], price: 1000, lead: LEAD, w: 48,
      sizes: SZ('48 × 25 × 26 cm'),
      features: ['Separate shoe compartment', 'Wide flap for easy access to the main compartment', 'Calfskin, 1.5–1.7 mm thick', 'Adjustable shoulder strap with a two-layer leather overlay', 'External open pocket for quick access', 'Reinforced carabiners', 'Solid bottom with metal feet'],
      colors: ['sheffield-navy'] },
    { id: 'transformer', shots: true, name: 'Transformer', cat: 'travel', type: 'Travel bag', leather: 'Crazy Horse leather', lk: ['crazy-horse', 'saffiano', 'kentucky'], price: 1000, lead: LEAD, w: 47,
      sizes: SZ('47 × 26 × 20 cm · 3 kg'),
      features: ['Calfskin with a vintage effect', 'Turns into a backpack: just move the straps', 'Carry it by the handles, on the shoulder or on your back', 'Two side pockets: a flap pocket with a buckle and an open one with a magnetic snap', 'Rigid bottom with metal feet', 'Zip with wide polished teeth that will not scratch your hands or belongings'],
      colors: ['transformer-navy'] },
    { id: 'jacob', name: 'Jacob', cat: 'backpack', type: 'Backpack', leather: 'Crazy Horse leather', lk: ['crazy-horse', 'saffiano', 'kentucky'], price: 800, lead: LEAD, w: 29,
      sizes: SZ('29 × 42 × 15 cm · 19 L · 1.5 kg'),
      features: ['Natural vintage Crazy Horse leather, 1.4–1.6 mm thick', 'Five front pockets: two zippered, three with briefcase locks and buckles', 'Two side pockets on the straps with snaps', 'Inside: a 15″ laptop pocket and a small pocket for phone, passport and keys', 'Adjustable straps with padded shoulders', 'Carry loop for one hand', 'Size meets carry-on standards'],
      colors: ['jacob-green', 'jacob-olive', 'jacob-black'] },
    { id: 'california', shots: true, name: 'California', cat: 'backpack', type: 'Backpack', leather: 'Crazy Horse leather', lk: ['crazy-horse', 'saffiano', 'kentucky'], price: 770, lead: LEAD, w: 29,
      sizes: SZ('29 × 40 × 15 cm'),
      features: ['Genuine vintage Crazy Horse leather, 1.4–1.6 mm thick', 'Holds a 15.6″ laptop', 'One large zippered compartment with internal pockets for documents and a laptop', 'External flap pocket on two briefcase locks, 22 × 26 × 4 cm', 'Metal zipper', 'Adjustable shoulder straps with pads', 'Carry loop for one hand'],
      colors: ['california-wine', 'california-navy'] },
    { id: 'rome', shots: true, name: 'Rome', cat: 'backpack', type: 'Backpack', leather: 'Kentucky leather', lk: ['crazy-horse', 'saffiano', 'kentucky'], price: 750, lead: LEAD, w: 33,
      sizes: SZ('33 × 43 × 13 cm'),
      extra: { label: 'Red lining', eur: 3 },
      features: ['Shiny Kentucky leather', 'Separate compartment for a tablet or 15.6″ laptop', 'Exterior zippered pocket, 16 × 17 × 3.5 cm', 'Zippered pocket for phone and documents', 'Adjustable shoulder straps', 'Lining in calico, a natural cotton fabric', 'Metal hardware'],
      colors: ['rome-wine'] },
    { id: 'salvador', shots: true, name: 'Salvador', cat: 'backpack', type: 'Backpack', leather: 'Crazy Horse leather', lk: ['crazy-horse', 'saffiano', 'kentucky'], price: 750, lead: LEAD, w: 30,
      sizes: SZ('30 × 42 × 17 cm'),
      features: ['Genuine vintage Crazy Horse leather, 1.4–1.6 mm thick', 'Holds essentials and a 15.6″ laptop', 'Front zippered pocket', 'One large zippered compartment with internal pockets', 'Adjustable straps with padded shoulders', 'Carry loop for one hand', 'Lining in calico, a natural cotton fabric'],
      colors: ['salvador-chocolate', 'salvador-tobacco', 'salvador-black'] },
    { id: 'buffett', shots: true, name: 'Buffett', cat: 'messenger', type: 'Laptop bag', leather: 'Crazy Horse leather', lk: ['crazy-horse', 'saffiano', 'kentucky'], price: 770, lead: LEAD, w: 40,
      sizes: SZ('40 × 27 cm · bottom 18 cm, top 10 cm'),
      features: ['Calfskin with a vintage effect', 'Size meets carry-on standards', 'Main compartment, laptop pocket and two small pockets', 'Two front pockets with mini briefcase locks under the buckles', 'Large zippered section above the pockets and a zippered pocket on the back', 'Strap to fix the bag on a suitcase handle', 'All-leather adjustable shoulder strap', 'Antique bronze hardware, full-length metal zipper'],
      colors: ['buffett-chocolate', 'buffett-whiskey'] },
    { id: 'bronx', name: 'Bronx', cat: 'messenger', type: 'Briefcase', leather: 'Crazy Horse leather', lk: ['crazy-horse', 'saffiano', 'kentucky'], price: 770, lead: LEAD, w: 38,
      sizes: MSG_SIZES(33, 11),
      features: ['Vintage Crazy Horse calfskin', 'Flap with two briefcase locks', 'Handle with metal frames on the flap', 'Leather shoulder strap with length adjustment', 'Two zippered pockets on the front, a wide zippered pocket on the back', 'One large compartment with a divider and a pocket for phone and documents', 'Aged bronze hardware'],
      colors: ['bronx-whiskey', 'bronx-green', 'bronx-navy', 'bronx-caramel'] },
    { id: 'roger', shots: true, name: 'Roger', cat: 'messenger', type: 'Briefcase', leather: 'Crazy Horse leather', lk: ['crazy-horse', 'saffiano', 'kentucky'], price: 770, lead: LEAD, w: 38,
      sizes: MSG_SIZES(33, 10),
      features: ['Vintage Crazy Horse calfskin', 'Flap with two briefcase locks', 'Handle with metal frames on the flap', 'Leather shoulder strap with length adjustment', 'Zippered pocket on the front of the flap and another on the back', 'One large compartment with a divider and a pocket for phone and documents', 'Aged bronze hardware'],
      colors: ['roger-tobacco', 'roger-chocolate'] },
    { id: 'praktik', name: 'Praktik', cat: 'messenger', type: 'Messenger bag', leather: 'Crazy Horse leather', lk: ['crazy-horse', 'saffiano', 'kentucky'], price: 500, lead: LEAD, w: 25,
      sizes: SZ('25 × 28 × 10 cm'), noCustom: true, // Практик: размер не меняем (п. 26)
      features: ['Vintage Crazy Horse leather', 'Two main compartments and an internal phone pocket', 'Flap closes on hidden neodymium magnets', 'Fits a 13″ laptop or tablet', 'All-leather adjustable shoulder strap', 'Rigid bottom', 'Long or short flap on request'],
      colors: ['practic-green', 'practic-wine'] },
    { id: 'satchel', shots: true, name: 'Satchel', cat: 'messenger', type: 'Satchel', leather: 'Crazy Horse leather', lk: ['crazy-horse', 'saffiano', 'kentucky'], price: 800, lead: LEAD, w: 40,
      sizes: SZ('40 × 27 cm · bottom 25 cm, top 10 cm'),
      features: ['Vintage Crazy Horse leather, 1.4–1.6 mm thick', 'One large compartment and a 15.6″ laptop compartment', 'Pocket for smartphone, tickets and documents', 'Leather strap with a shoulder pad', 'Hard bottom keeps the shape', 'Metal fittings'],
      colors: ['satchel-whiskey', 'satchel-chocolate'] },
    { id: 'stylemen', shots: true, name: 'StyleMen', cat: 'messenger', type: 'Messenger bag', leather: 'Crazy Horse leather', lk: ['crazy-horse', 'saffiano', 'kentucky'], price: 700, lead: LEAD, w: 38,
      sizes: MSG_SIZES(32, 10),
      features: ['Vintage Crazy Horse leather, 1.5 mm and thicker', 'Large capacity, rigid bottom', 'Adjustable shoulder strap made of two layers of leather', 'Zipper area reinforced with extra strips', 'Inside: double pocket for passport and phone', 'Antique bronze hardware, full-length metal zipper'],
      colors: ['stylemen-whiskey'] },
    { id: 'everyday', shots: true, name: 'EveryDay', cat: 'messenger', type: 'Briefcase', leather: 'Crazy Horse leather', lk: ['crazy-horse', 'saffiano', 'kentucky'], price: 750, lead: LEAD, w: 38,
      sizes: MSG_SIZES(35, 10, null),
      features: ['Genuine vintage Crazy Horse leather', 'Stitched with an external seam', 'Two front pockets with faux buckles over mini briefcase locks', 'Soft divider splits the inside into two compartments', 'Internal phone pocket, zippered pocket on the back', 'Rigid bottom, antique bronze hardware', 'Lining in calico, a natural cotton fabric'],
      colors: ['everyday-green', 'everyday-tobacco'] },
  ];
  // Скрытый товар для проверки оплаты: 1 €, страница bag-test, нигде не показывается и не в sitemap. Убрать после проверки.
  const HIDDEN = [
    { id: 'test', gal: 'praktik', test: true, name: 'Test', cat: 'messenger', type: 'Payment', leather: 'Crazy Horse leather', lk: ['crazy-horse'], price: RATE, lead: LEAD, w: 25,
      sizes: SZ('Test item, 1 EUR'), noCustom: true, features: ['Test item for checking online payment'], colors: ['practic-green'] },
  ];

  const CATS = {
    travel: { route: 'travel-bags', name: 'Travel Bags' },
    backpack: { route: 'backpacks', name: 'Backpacks' },
    messenger: { route: 'messenger-bags', name: 'Messenger Bags' },
  };

  // 10 шрифтов гравировки — по таблице производителя (шрифт.JPG), номера совпадают.
  // Это ближайшие аналоги из Google Fonts; настоящие файлы шрифтов заменят их один к одному.
  const FONTS = [
    { n: '1', f: "'Open Sans', Arial, sans-serif", k: 0.78 },
    { n: '2', f: "'Pathway Gothic One', 'Arial Narrow', sans-serif", k: 0.95 },
    { n: '3', f: "'Alfa Slab One', Georgia, serif", k: 0.72 },
    { n: '4', f: "'Big Shoulders Stencil Display', 'Arial Narrow', sans-serif", k: 0.9, u: true },
    { n: '5', f: "'Kaushan Script', cursive", k: 0.85 },
    { n: '6', f: "'Quicksand', Arial, sans-serif", k: 0.78 },
    { n: '7', f: "'Libre Baskerville', Georgia, serif", k: 0.74 },
    { n: '8', f: "'Lobster', cursive", k: 0.85 },
    { n: '9', f: "'Stardos Stencil', Georgia, serif", k: 0.78, u: true },
    { n: '10', f: "'Pacifico', cursive", k: 0.75 },
  ];
  const FONTS_CSS = 'https://fonts.googleapis.com/css2?family=Open+Sans:wght@400&family=Pathway+Gothic+One&family=Alfa+Slab+One&family=Big+Shoulders+Stencil+Display:wght@700&family=Kaushan+Script&family=Quicksand:wght@400&family=Libre+Baskerville&family=Lobster&family=Stardos+Stencil:wght@700&family=Pacifico&display=swap';

  // 6 мест под гравировку — по схеме производителя (лого номера.jpg), в долях габарита сумки на кадре.
  // Для дорожных сумок точки сняты со схемы; для рюкзаков и мессенджеров — те же зоны по смыслу, уточнить у производителя.
  const SPOTS = {
    travel:    [[0.48, 0.54], [0.58, 0.71], [0.20, 0.86], [0.41, 0.92], [0.59, 0.92], [0.77, 0.86]],
    messenger: [[0.50, 0.30], [0.68, 0.46], [0.22, 0.78], [0.40, 0.84], [0.60, 0.84], [0.78, 0.78]],
    backpack:  [[0.50, 0.20], [0.50, 0.40], [0.26, 0.64], [0.40, 0.80], [0.60, 0.80], [0.74, 0.64]],
  };
  const LEATHERS = [['crazy-horse', 'Crazy Horse'], ['saffiano', 'Saffiano'], ['kentucky', 'Kentucky']];

  // Порядок кадров «видео» на первом экране главной
  const HERO = ['bison-chocolate', 'california-caramel', 'practic-wine', 'jacob-green', 'ds-olive', 'everyday-tobacco', 'rome-wine', 'bronx-whiskey', 'stylemen-whiskey', 'safari-whiskey', 'cambridge-chocolate', 'salvador-chocolate', 'sheffield-navy', 'buffett-chocolate', 'satchel-whiskey'];

  // Видео к товарам (от работодателя 13.11). Ключ — id модели.
  const VIDEOS = { bison: ['video/bison-1.mp4'], cambridge: ['video/cambridge-1.mp4'], jacob: ['video/jacob-1.mp4', 'video/jacob-2.mp4'], sheffield: ['video/sheffield-1.mp4'], buffett: ['video/buffett-1.mp4'], stylemen: ['video/stylemen-1.mp4'], roger: ['video/roger-1.mp4'], satchel: ['video/satchel-1.mp4'], salvador: ['video/salvador-1.mp4'], california: ['video/california-1.mp4', 'video/california-2.mp4'], rome: ['video/rome-1.mp4', 'video/rome-2.mp4'] };

  // Примеры гравировок: сначала рисунки и логотипы, чтобы было видно, что гравируем не только буквы
  const EXAMPLES = [
    { f: 'tennis', alt: 'Tennis rackets and initials DV laser-engraved on dark leather' },
    { f: 'lac', alt: 'Caduceus and initials L.A.C. engraved on an olive bag with wine handles' },
    { f: 'anarchy', alt: 'Round custom logo engraved on a black leather bag' },
    { f: '6', alt: 'Bear head engraved on a navy leather bag' },
    { f: '3', alt: 'Monogram engraved on a caramel messenger bag' },
    { f: '4', alt: 'Initials LD engraved on a pocket of a light brown bag' },
    { f: '5', alt: 'Initials DD engraved on a black leather tag' },
    { f: '8', alt: 'Initials RC engraved on a brown leather bag' },
  ];

  return { CHECKOUT_URL, RATE, ENGRAVE, SHIP, PALETTE, BAGS, MODELS, HIDDEN, CATS, FONTS, FONTS_CSS, SPOTS, LEATHERS, HERO, VIDEOS, EXAMPLES };
})();
