// Формы «Contact us» и подписка до письма продавцу. Запускается из worker/test (npm test), сайт на 8766 с имитацией почты.
const B = 'http://localhost:8766/';
module.exports = async page => {
  let bad = 0; const say = (c, t, x) => { if (!c) bad++; console.log((c ? '  OK  ' : ' FAIL ') + t + (c ? '' : ' ' + JSON.stringify(x))); };
  const note = async (id, re) => { let s; for (let i = 0; i < 60; i++) { s = await page.eval(`return document.querySelector('${id}').textContent`); if (re.test(s)) break; await page.wait(100); } return s; };
  const fill = o => page.eval(`for (const [k, v] of Object.entries(${JSON.stringify(o)})) { const e = document.querySelector(k); if (e.type === 'checkbox') e.checked = v; else e.value = v; }`);
  const submit = id => page.eval(`document.querySelector('${id}').requestSubmit()`);
  await page.size(1280, 800); await page.open(B + 'bag-bison', '!!window.ABS');
  await page.eval(`document.querySelector('[data-contact]').click()`);
  await fill({ '#ct-name': 'Form Test', '#ct-email': 'client@example.com', '#ct-msg': 'Line one\nLine two' }); await submit('#ct-form');
  let s = await note('#ct-note', /Thank you|Not sent/); say(/Thank you/.test(s), 'сообщение отправлено', s);
  say(await page.eval(`return document.querySelector('#ct-msg').value === ''`), 'поля очищены');
  await page.eval(`document.querySelector('#contact [data-pop-close]').click()`);
  await fill({ '#news-email': 'nope' }); await submit('#news-form');
  s = await note('#news-note', /example/); say(/example/.test(s), 'неверная почта не уходит', s);
  await page.open(B + 'it/about', '!!window.ABS');
  await fill({ '#news-email': 'news@example.com' }); await submit('#news-form');
  s = await note('#news-note', /Grazie|WhatsApp/); say(/Grazie/.test(s), 'подписка в подвале', s);
  await page.eval(`document.querySelector('[data-open-pop]').click()`);
  await fill({ '#pop-name': 'Pop Test', '#pop-email': 'pop@example.com', '#pop-phone': '+39 333 1234567' }); await submit('#pop-form');
  s = await note('#pop-note', /privacy/); say(/privacy/.test(s), 'без согласия подписка не уходит', s);
  await fill({ '#pop-form [name=consent]': true }); await submit('#pop-form');
  s = await note('#pop-note', /Grazie|WhatsApp/); say(/Grazie/.test(s), 'подписка в окне', s);
  say(!page.errors().length, 'ошибок в консоли нет', page.errors());
  if (bad) process.exitCode = 1;
};
