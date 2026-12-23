// Данные каталога. Цены — колонка «продажа РОН» из прайса; размеры, характеристики и сроки — из описаний производителя.
window.SITE = (() => {
  const RATE = 5.24;            // кросс-курс € → лей из листа «просчет» прайса
  // Куда отправлять заказы (POST, JSON). Пока пусто: заказ сохраняется в браузере и показывается как «данные для менеджера».
  const ORDER_URL = '';
  // Адрес сервера оплаты (Cloudflare Worker, папка worker/). Пусто — корзины и оплаты на сайте нет, всё работает как раньше.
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
    'ds-green':         { model: 'ds',         main: 'green',    second: 'chocolate', dark: '#1C3226', tint: '#C9D3C7', split: true },
    'safari-tobacco':   { model: 'safari',     main: 'tobacco',  second: 'chocolate', dark: '#2A1C16', tint: '#D5D2CA', split: true },
    'safari-whiskey':   { model: 'safari',     main: 'whiskey',  second: 'green',     dark: '#4A2A1C', tint: '#D9D3C2', split: true },
    'sheffield-navy':   { model: 'sheffield',  main: 'navy',     second: null,        dark: '#182436', tint: '#CAD0DA' },
    'jacob-olive':      { model: 'jacob',      main: 'olive',    second: null,        dark: '#34331E', tint: '#D4D2C1' },
    'jacob-black':      { model: 'jacob',      main: 'black',    second: null,        dark: '#1C1D20', tint: '#D1D1CF' },
    'jacob-green':      { model: 'jacob',      main: 'green',    second: null,        dark: '#1C3226', tint: '#C9D3C7' },
    'california-navy':  { model: 'california', main: 'navy',     second: 'black',     dark: '#182134', tint: '#CBD0D8' },
    'california-wine':  { model: 'california', main: 'wine',     second: 'denim',     dark: '#381826', tint: '#D7CAD0', split: true },
    'california-caramel': { model: 'california', main: 'caramel', second: null,        dark: '#5A3315', tint: '#E0CEBA' },
    'rome-brown':       { model: 'rome',       main: 'chocolate',second: null,        dark: '#401E0E', tint: '#DBCABE' },
    'rome-wine':        { model: 'rome',       main: 'wine',     second: null,        dark: '#381622', tint: '#D8C8CE' },
    'salvador-caramel': { model: 'salvador',   main: 'caramel',  second: null,        dark: '#653A17', tint: '#E2D0BB' },
    'salvador-chocolate': { model: 'salvador', main: 'chocolate',second: null,        dark: '#2A1C16', tint: '#D5CCC6' },
    'buffett-whiskey':  { model: 'buffett',    main: 'whiskey',  second: null,        dark: '#482513', tint: '#DDCBBC' },
    'buffett-chocolate':{ model: 'buffett',    main: 'chocolate',second: null,        dark: '#2A1C16', tint: '#D5CCC6' },
    'bronx-green':      { model: 'bronx',      main: 'green',    second: 'chocolate', dark: '#1C3226', tint: '#C9D3C7', split: true },
    'bronx-navy':       { model: 'bronx',      main: 'navy',     second: null,        dark: '#182134', tint: '#CBD0D8' },
    'bronx-caramel':    { model: 'bronx',      main: 'caramel',  second: null,        dark: '#5A3315', tint: '#E0CEBA' },
    'bronx-whiskey':    { model: 'bronx',      main: 'whiskey',  second: 'wine',      dark: '#3A1A28', tint: '#DCCDBC', split: true },
    'practic-green':    { model: 'praktik',    main: 'green',    second: null,        dark: '#1C3226', tint: '#C9D3C7' },
    'practic-wine':     { model: 'praktik',    main: 'wine',     second: null,        dark: '#361426', tint: '#D8C8D1' },
    'satchel-whiskey':  { model: 'satchel',    main: 'whiskey',  second: 'chocolate', dark: '#4C2616', tint: '#DECCBE', split: true },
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
    { id: 'bison', name: 'Bison', cat: 'travel', type: 'Travel bag', leather: 'Crazy Horse leather', lk: ['crazy-horse', 'saffiano', 'kentucky'], price: 1200, lead: LEAD, w: 55,
      sizes: SZ('55 × Ø30 cm · 43 L · 3.5 kg'),
      features: ['Genuine vintage Crazy Horse leather, 1.4–1.6 mm thick', 'Cattle leather, handmade', 'Scuffs give the bag an individual look in the Western style', 'Width 55 cm, diameter 30 cm, volume 43 L, weight 3.5 kg', 'Colour combinations are possible'],
      colors: ['bison-chocolate', 'bison-green', 'bison-tobacco', 'bison-wine'] },
    { id: 'cambridge', name: 'Cambridge', cat: 'travel', type: 'Travel bag', leather: 'Crazy Horse or Saffiano leather', lk: ['crazy-horse', 'saffiano', 'kentucky'], price: 1100, lead: LEAD, w: 48,
      sizes: SZ('48 × 27 × 27 cm · 3 kg'),
      features: ['Dimensions meet international carry-on standards', 'Vintage leather, 1.5–1.7 mm thick', 'Ergonomic, adjustable handles', 'Adjustable shoulder strap with a double-layer leather overlay', 'Strap for securing the bag to a rolling suitcase', 'External open pocket for quick access', 'Internal leather zippered pocket for documents and valuables', 'Corners reinforced with additional patches', 'Rigid bottom with metal feet'],
      colors: ['cambridge-chocolate', 'cambridge-black'] },
    { id: 'ds', name: 'DS', cat: 'travel', type: 'Travel bag', leather: 'Crazy Horse or Saffiano leather', lk: ['crazy-horse', 'saffiano', 'kentucky'], price: 1000, lead: LEAD, w: 48,
      sizes: SZ('48 × 27 × 27 cm · 3 kg'),
      features: ['Vintage Crazy Horse leather, 1.4–1.6 mm thick', 'Handles sewn around the circumference of the bag', 'Internal pocket for tickets, phone, documents or a gym pass', 'Adjustable shoulder strap made of two layers of leather', 'Metal hardware in matching colours', 'Metal feet protect the bottom from wear', 'Closes along its entire length with a metal zipper'],
      colors: ['ds-green', 'ds-black'] },
    { id: 'safari', name: 'Safari', cat: 'travel', type: 'Travel bag', leather: 'Crazy Horse leather and canvas', lk: ['crazy-horse', 'saffiano', 'kentucky'], price: 900, lead: LEAD, w: 50,
      sizes: SZ('50 × 28 × 25 cm · 2.5 kg'),
      features: ['Genuine Crazy Horse leather combined with heavy canvas', 'Full-size travel bag', 'Adjustable double-layer leather strap with a shoulder pad', 'External zippered pocket for quick access', 'Internal zippered pocket', 'Corners reinforced with leather patches', 'Thick, soft-touch lining', 'Solid bottom'],
      colors: ['safari-whiskey', 'safari-tobacco'] },
    { id: 'sheffield', name: 'Sheffield', cat: 'travel', type: 'Gym bag', leather: 'Calfskin', lk: ['crazy-horse', 'saffiano', 'kentucky'], price: 1000, lead: LEAD, w: 48,
      sizes: SZ('48 × 25 × 26 cm'),
      features: ['Separate shoe compartment', 'Wide flap for easy access to the main compartment', 'Calfskin, 1.5–1.7 mm thick', 'Adjustable shoulder strap with a two-layer leather overlay', 'External open pocket for quick access', 'Reinforced carabiners', 'Solid bottom with metal feet'],
      colors: ['sheffield-navy'] },
    { id: 'jacob', name: 'Jacob', cat: 'backpack', type: 'Backpack', leather: 'Crazy Horse leather', lk: ['crazy-horse', 'saffiano', 'kentucky'], price: 800, lead: LEAD, w: 29,
      sizes: SZ('29 × 42 × 15 cm · 19 L · 1.5 kg'),
      features: ['Natural vintage Crazy Horse leather, 1.4–1.6 mm thick', 'Five front pockets: two zippered, three with briefcase locks and buckles', 'Two side pockets on the straps with snaps', 'Inside: a 15″ laptop pocket and a small pocket for phone, passport and keys', 'Adjustable straps with padded shoulders', 'Carry loop for one hand', 'Size meets carry-on standards'],
      colors: ['jacob-green', 'jacob-olive', 'jacob-black'] },
    { id: 'california', name: 'California', cat: 'backpack', type: 'Backpack', leather: 'Crazy Horse leather', lk: ['crazy-horse', 'saffiano', 'kentucky'], price: 770, lead: LEAD, w: 29,
      sizes: SZ('29 × 40 × 15 cm'),
      features: ['Genuine vintage Crazy Horse leather, 1.4–1.6 mm thick', 'Holds a 15.6″ laptop', 'One large zippered compartment with internal pockets for documents and a laptop', 'External flap pocket on two briefcase locks, 22 × 26 × 4 cm', 'Metal zipper', 'Adjustable shoulder straps with pads', 'Carry loop for one hand'],
      colors: ['california-caramel', 'california-navy', 'california-wine'] },
    { id: 'rome', name: 'Rome', cat: 'backpack', type: 'Backpack', leather: 'Kentucky leather', lk: ['crazy-horse', 'saffiano', 'kentucky'], price: 750, lead: LEAD, w: 33,
      sizes: SZ('33 × 43 × 13 cm'),
      extra: { label: 'Red lining', eur: 3 },
      features: ['Shiny Kentucky leather', 'Separate compartment for a tablet or 15.6″ laptop', 'Exterior zippered pocket, 16 × 17 × 3.5 cm', 'Zippered pocket for phone and documents', 'Adjustable shoulder straps', 'Lining in calico, a natural cotton fabric', 'Metal hardware'],
      colors: ['rome-wine', 'rome-brown'] },
    { id: 'salvador', name: 'Salvador', cat: 'backpack', type: 'Backpack', leather: 'Crazy Horse leather', lk: ['crazy-horse', 'saffiano', 'kentucky'], price: 750, lead: LEAD, w: 30,
      sizes: SZ('30 × 42 × 17 cm'),
      features: ['Genuine vintage Crazy Horse leather, 1.4–1.6 mm thick', 'Holds essentials and a 15.6″ laptop', 'Front zippered pocket', 'One large zippered compartment with internal pockets', 'Adjustable straps with padded shoulders', 'Carry loop for one hand', 'Lining in calico, a natural cotton fabric'],
      colors: ['salvador-chocolate', 'salvador-caramel'] },
    { id: 'buffett', name: 'Buffett', cat: 'messenger', type: 'Laptop bag', leather: 'Crazy Horse leather', lk: ['crazy-horse', 'saffiano', 'kentucky'], price: 770, lead: LEAD, w: 40,
      sizes: SZ('40 × 27 cm · bottom 18 cm, top 10 cm'),
      features: ['Calfskin with a vintage effect', 'Size meets carry-on standards', 'Main compartment, laptop pocket and two small pockets', 'Two front pockets with mini briefcase locks under the buckles', 'Large zippered section above the pockets and a zippered pocket on the back', 'Strap to fix the bag on a suitcase handle', 'All-leather adjustable shoulder strap', 'Antique bronze hardware, full-length metal zipper'],
      colors: ['buffett-chocolate', 'buffett-whiskey'] },
    { id: 'bronx', name: 'Bronx', cat: 'messenger', type: 'Briefcase', leather: 'Crazy Horse leather', lk: ['crazy-horse', 'saffiano', 'kentucky'], price: 770, lead: LEAD, w: 38,
      sizes: MSG_SIZES(33, 11),
      features: ['Vintage Crazy Horse calfskin', 'Flap with two briefcase locks', 'Handle with metal frames on the flap', 'Leather shoulder strap with length adjustment', 'Two zippered pockets on the front, a wide zippered pocket on the back', 'One large compartment with a divider and a pocket for phone and documents', 'Aged bronze hardware'],
      colors: ['bronx-whiskey', 'bronx-green', 'bronx-navy', 'bronx-caramel'] },
    { id: 'praktik', name: 'Praktik', cat: 'messenger', type: 'Messenger bag', leather: 'Crazy Horse leather', lk: ['crazy-horse', 'saffiano', 'kentucky'], price: 500, lead: LEAD, w: 25,
      sizes: SZ('25 × 28 × 10 cm'), noCustom: true, // Практик: размер не меняем (п. 26)
      features: ['Vintage Crazy Horse leather', 'Two main compartments and an internal phone pocket', 'Flap closes on hidden neodymium magnets', 'Fits a 13″ laptop or tablet', 'All-leather adjustable shoulder strap', 'Rigid bottom', 'Long or short flap on request'],
      colors: ['practic-green', 'practic-wine'] },
    { id: 'satchel', name: 'Satchel', cat: 'messenger', type: 'Satchel', leather: 'Crazy Horse leather', lk: ['crazy-horse', 'saffiano', 'kentucky'], price: 800, lead: LEAD, w: 40,
      sizes: SZ('40 × 27 cm · bottom 25 cm, top 10 cm'),
      features: ['Vintage Crazy Horse leather, 1.4–1.6 mm thick', 'One large compartment and a 15.6″ laptop compartment', 'Pocket for smartphone, tickets and documents', 'Leather strap with a shoulder pad', 'Hard bottom keeps the shape', 'Metal fittings'],
      colors: ['satchel-whiskey'] },
    { id: 'stylemen', name: 'StyleMen', cat: 'messenger', type: 'Messenger bag', leather: 'Crazy Horse leather', lk: ['crazy-horse', 'saffiano', 'kentucky'], price: 700, lead: LEAD, w: 38,
      sizes: MSG_SIZES(32, 10),
      features: ['Vintage Crazy Horse leather, 1.5 mm and thicker', 'Large capacity, rigid bottom', 'Adjustable shoulder strap made of two layers of leather', 'Zipper area reinforced with extra strips', 'Inside: double pocket for passport and phone', 'Antique bronze hardware, full-length metal zipper'],
      colors: ['stylemen-whiskey'] },
    { id: 'everyday', name: 'EveryDay', cat: 'messenger', type: 'Briefcase', leather: 'Crazy Horse leather', lk: ['crazy-horse', 'saffiano', 'kentucky'], price: 750, lead: LEAD, w: 38,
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

  // Title и Description страниц — дословно из ТЗ
  const META = {
    home: ['Premium Leather Bags & Handmade Messengers | Leather Duffle Bag', 'Shop premium genuine leather bags, including handmade leather duffle bags for men. Explore Crazy Horse & Saffiano styles. Find your perfect travel bag and shop today!'],
    catalogue: ['Leather Computer Bag & Accessories | Best Laptop Bags for Men', 'Explore our premium bag leather catalogue. Shop leather messenger bags, leather backpacks, and the best laptop bags for men. Find your perfect style and shop today!'],
    'travel-bags': ['Leather Duffle Bag & Travel Gear | Premium Duffle Bag for Men', 'Shop our premium leather duffle bag collection. Perfect leather travel bag, weekender, and gym gear. Find the ideal duffle bag for men and upgrade your style today!'],
    backpacks: ['Leather Backpacks for Men & Urban Gear | Leather Laptop Backpack', 'Shop the best leather backpacks for men. Upgrade from canvas to a premium leather laptop backpack, rucksack, or travel bag. Find your style and shop today!'],
    // страница About и юридические — тоже здесь, чтобы сборка и сайт брали текст из одного места
    about: ['Handmade Leather Bags | Our Story in Premium Genuine Leather', 'Discover the story behind our handmade leather bags. We craft premium genuine leather goods, from Crazy Horse to Saffiano. Explore our commitment to quality today!'],
    privacy: ['Privacy Policy | A.B. & Sons', 'How A.B. & Sons collects, uses and protects your personal data.'],
    terms: ['Terms of Sale | A.B. & Sons', 'Terms of sale for handmade leather bags made to order by A.B. & Sons.'],
    cookies: ['Cookie Policy | A.B. & Sons', 'Which cookies and browser storage the A.B. & Sons website uses.'],
    // страницы оплаты: выпускаются, только когда заполнен CHECKOUT_URL; в поиск не идут
    cart: ['Your Bag | A.B. & Sons', 'Review your bag and pay online.'],
    'thank-you': ['Thank You | A.B. & Sons', 'Your order at A.B. & Sons.'],
    'payment-cancelled': ['Payment Cancelled | A.B. & Sons', 'The payment was cancelled. Your bag is saved.'],
    impressum: ['Impressum | A.B. & Sons', 'Legal information about the company behind A.B. & Sons.'],
    'messenger-bags': ['Leather Laptop Bag & Briefcases | Shop Premium Messenger Bags', 'Shop premium leather laptop bags, briefcases, and messenger bags for men. Find the perfect attache case or laptop messenger bag. Upgrade your style and shop today!'],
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
  const HERO = ['bison-chocolate', 'california-caramel', 'practic-wine', 'jacob-green', 'ds-green', 'everyday-tobacco', 'rome-wine', 'bronx-whiskey', 'stylemen-whiskey', 'safari-whiskey', 'cambridge-chocolate', 'salvador-chocolate', 'sheffield-navy', 'buffett-chocolate', 'satchel-whiskey'];

  // Какая шапка по умолчанию: 'menu' (новая, тестируем первой) или 'classic' (старая)
  const HEADER = 'classic'; // 12.12: на десктопе обычное меню, бургер остаётся ниже 1180px

  // Видео к товарам (от работодателя 13.11). Ключ — id модели.
  const VIDEOS = { jacob: ['video/jacob-1.mp4', 'video/jacob-2.mp4'] };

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

  // тайтл и описание страницы товара: одна функция и для сайта, и для сборки статических страниц
  const productMeta = m => [
    `${m.name} Handmade Leather ${m.type.toLowerCase()} | A.B. & Sons`,
    `${m.name}: handmade ${m.leather} ${m.type.toLowerCase()}, made to order in ${m.lead}. Choose colour, leather and laser engraving.`,
  ];

  return { ORDER_URL, CHECKOUT_URL, HEADER, RATE, ENGRAVE, SHIP, PALETTE, BAGS, MODELS, HIDDEN, CATS, META, productMeta, FONTS, FONTS_CSS, SPOTS, LEATHERS, HERO, VIDEOS, EXAMPLES };
})();
