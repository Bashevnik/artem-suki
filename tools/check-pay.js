// Корзина и оплата в браузере. Запускается из worker/test/run.mjs (нужны имитация Stripe, Worker и serve-pay.js).
const fs = require('fs'), os = require('os'), path = require('path');
const BASE = 'http://localhost:8766/', shots = process.env.SHOTS;
module.exports = async page => {
  let bad = 0;
  const say = (c, t) => { if (!c) bad++; console.log((c ? '  OK  ' : ' FAIL ') + t); };
  const until = async (expr, ms = 15000) => { for (const t = Date.now(); Date.now() - t < ms;) { try { const v = await page.eval(expr); if (v) return v; } catch (e) { /* страница меняется */ } await page.wait(80); } return null; };
  const shot = async n => { if (shots) await page.shot(path.join(shots, n + '.jpg')); };
  const set = (sel, v) => page.eval(`const e=document.querySelector('${sel}');e.value=${JSON.stringify(v)};e.dispatchEvent(new Event('input',{bubbles:true}));e.dispatchEvent(new Event('change',{bubbles:true}));return 1`);
  const pick = (n, v) => page.eval(`const e=document.querySelector('#pdp-form input[name=${n}][value="${v}"]');e.click();return 1`);
  const click = sel => page.eval(`document.querySelector('${sel}').click();return 1`);
  const open = async (p, sel) => { await page.goto(BASE + p, 100); await until(`return document.readyState==='complete'&&!!document.querySelector('${sel}')`); };
  const add = async () => { await page.eval(`document.querySelector('#pdp-done').innerHTML='';return 1`); await click('#pdp-form button[type=submit]'); return until(`const b=document.querySelector('#pdp-done b');return b&&b.textContent`); };
  const eur = () => page.eval(`localStorage.setItem('abs-cur','EUR');localStorage.setItem('abs-pop','1');return 1`);

  await page.size(1440, 900);
  await open('bag-bison', '#pdp-form'); await eur(); await open('bag-bison', '#pdp-form');
  say(await page.eval(`return !document.querySelector('#a-name')&&document.querySelector('#pdp-form button[type=submit]').textContent.includes('Add to bag')`), 'товар: адрес перенесён в корзину, кнопка Add to bag');
  // цена страницы товара = цена корзины для всех моделей
  const diff = await page.eval(`const S=SITE,P=PRICING,r=v=>v>=100?Math.round(v/5)*5:Math.round(v);return S.MODELS.filter(m=>P.bag({model:m.id,size:0,engraving:null},20).total!==r(m.price/S.RATE)+20).map(m=>m.id).join()`);
  say(diff === '', 'цены 15 моделей сходятся ' + diff);
  await pick('engr', 'text'); say((await add()) === 'Add the engraving text', 'пустой текст гравировки не пускает');
  await set('#engr-text', 'AB 2026'); await pick('esize', 'l'); await pick('main', 'navy');
  const far = await page.eval('return !window.ABS_EU'), p1 = far ? 285 : 265, p2 = far ? 495 : 455; // вне европейского часового пояса сайт сразу показывает +40 € вместо +20 €
  say(await until(`return document.querySelector('#pdp-price').textContent.includes('${p1}')`), `страница товара: ${p1} €`); say((await add()) === 'Added to your bag', 'сумка с текстом добавлена');
  await shot('1-added');
  await open('bag-jacob', '#pdp-form'); await pick('engr', 'logo'); say((await add()) === 'Add your logo', 'логотип без файла не пускает');
  await page.eval(`const b=atob('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=='),d=new DataTransfer();d.items.add(new File([Uint8Array.from(b,c=>c.charCodeAt(0))],'l.png',{type:'image/png'}));const e=document.querySelector('#engr-file');e.files=d.files;e.dispatchEvent(new Event('change',{bubbles:true}));return 1`);
  say((await add()) === 'Added to your bag', 'сумка с логотипом добавлена');
  await click('.hdr__bag'); await until(`return document.querySelectorAll('.cart__item').length===2`);
  let s = JSON.parse(await page.eval(`return JSON.stringify({p:location.pathname,n:document.querySelector('#bag-count').textContent,t:document.querySelector('#cart-total').textContent,h1:document.querySelectorAll('h1').length,r:document.querySelector('meta[name=robots]')?.content})`));
  say(s.p === '/cart' && s.n === '2' && s.t.includes(p2) && s.h1 === 1, `Bag (2) → корзина, итого ${p2} € ` + JSON.stringify(s));
  await page.wait(400); await shot('2-cart');
  await click('#cart-pay'); say(await until(`return /Please fill in: full name/.test(document.querySelector('#cart-note').textContent)`), 'без адреса не пускает');
  for (const [k, v] of Object.entries({ name: 'Ann Test', email: 'ann@example.com', phone: '+49 1', street: 'Weg 1', city: 'Berlin', zip: '10115' })) await set('#c-' + k, v);
  await set('#c-country', 'US'); say(await until(`return /495/.test(document.querySelector('#cart-total').textContent)`), 'страна вне Европы меняет цену: 495 €');
  await set('#c-country', 'DE'); await until(`return /455/.test(document.querySelector('#cart-total').textContent)`);
  await click('#cart-pay'); say(await until(`return /accept the terms/.test(document.querySelector('#cart-note').textContent)`), 'без согласия не пускает');
  await click('#c-terms'); await click('#cart-pay'); say(await until(`return location.port==='8790'&&/45500/.test(document.body.textContent)`), 'переход на оплату, 455 €');
  await click('#no'); await until(`return location.pathname==='/payment-cancelled'`);
  say(await until(`return document.querySelector('#bag-count')?.textContent==='2'&&!document.querySelector('[data-view="payment-cancelled"]').hidden`), 'отмена: страница есть, в корзине по-прежнему 2'); await shot('3-cancelled');
  await click('[data-view="payment-cancelled"] a.btn'); await until(`return document.querySelectorAll('.cart__item').length===2`);
  say(await page.eval(`return document.querySelector('#c-name').value==='Ann Test'&&!document.querySelector('#cart-pay').disabled`), 'адрес после отмены сохранён');
  await page.eval(`const c=document.querySelector('#c-terms');if(!c.checked)c.click();return 1`); await click('#cart-pay'); await until(`return location.port==='8790'&&!!document.querySelector('#ok')`); await click('#ok');
  say(await until(`return location.pathname==='/thank-you'&&/received your payment of 455/.test(document.querySelector('#ty-text').textContent)&&document.querySelector('#bag-count').textContent==='0'`), 'оплата: «Спасибо», корзина пуста'); await page.wait(300); await shot('4-thanks');
  // телефон
  await page.size(390, 800); await open('bag-rome', '#pdp-form'); say((await add()) === 'Added to your bag', 'телефон: сумка добавлена');
  await click('#pdp-done a'); await until(`return document.querySelectorAll('.cart__item').length===1`); await page.wait(400);
  say(await page.eval(`return document.documentElement.scrollWidth<=innerWidth&&[...document.querySelectorAll('#cart-pay,.cart__del')].every(e=>e.getBoundingClientRect().height>=44)`), 'телефон: ничего не вылезает, кнопки от 44 px'); await shot('5-phone');
  await page.eval(`document.querySelector('#cart-form').scrollIntoView();return 1`); await page.wait(400); await shot('6-phone-form');
  await page.eval(`document.querySelector('#c-terms').click();return 1`); await click('#cart-pay'); await until(`return location.port==='8790'&&!!document.querySelector('#ok')`); await click('#ok');
  say(await until(`return location.pathname==='/thank-you'&&/received your payment/.test(document.querySelector('#ty-text').textContent)`), 'телефон: оплата прошла');
  await click('.hdr__bag'); say(await until(`return !document.querySelector('#cart-empty').hidden`), 'пустая корзина');
  const e = page.errors(); say(!e.length, 'ошибок в консоли: ' + e.length + ' ' + e.join().slice(0, 300));
  if (bad) process.exitCode = 1;
};
