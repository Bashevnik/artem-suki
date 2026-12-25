// Курсы валют к евро от Европейского центрального банка → concept/rates.js. Запуск перед выкладкой: node tools/rates.js
// Нужны только для показа цен: списываем всегда евро. Лей считается по прайсу (RATE в data.js), не отсюда.
const fs = require('fs'), path = require('path');
const NEED = 'PLN CZK HUF SEK DKK NOK ISK CHF GBP TRY USD CAD AUD NZD JPY KRW HKD SGD ILS MXN BRL ZAR THB MYR INR'.split(' ');
(async () => {
  const j = await (await fetch('https://api.frankfurter.dev/v1/latest?base=EUR')).json();
  const miss = NEED.filter(c => !(j.rates[c] > 0));
  if (miss.length) throw new Error('нет курса: ' + miss.join(', '));
  fs.writeFileSync(path.join(__dirname, '../concept/rates.js'), `// Курс ЕЦБ на ${j.date}, единиц валюты за 1 €. Файл пишет tools/rates.js\nwindow.RATES = { date: '${j.date}', eur: ${JSON.stringify(Object.fromEntries(NEED.map(c => [c, j.rates[c]]))).replace(/"/g, '').replace(/([:,])/g, '$1 ')} };\n`);
  console.log('курсы на ' + j.date);
})();
