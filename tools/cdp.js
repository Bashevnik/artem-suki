// Минимальный драйвер браузера по протоколу CDP.
// Нужен, потому что agent-browser в этой системе виснет на запуске (и даже при --cdp),
// а расширение Chrome не подключается. Chromium из ms-playwright при этом работает:
// поднимаем его с --remote-debugging-port и говорим с ним напрямую.
//
//   node cdp.js <порт> <скрипт-сценария.js>
// Сценарий получает объект page с методами: goto, eval, click, screenshot, wait, size.
const http = require('http');
const WebSocket = require('ws');

const PORT = +process.argv[2] || 9333;
const PLAN = process.argv[3];

const get = p => new Promise((res, rej) => {
  http.get({ host: '127.0.0.1', port: PORT, path: p }, r => {
    let b = ''; r.on('data', c => b += c); r.on('end', () => res(b));
  }).on('error', rej);
});

async function connect() {
  const targets = JSON.parse(await get('/json/list'));
  let t = targets.find(x => x.type === 'page');
  if (!t) t = JSON.parse(await get('/json/new?about:blank'));
  const ws = new WebSocket(t.webSocketDebuggerUrl, { perMessageDeflate: false, maxPayload: 256 * 1024 * 1024 });
  await new Promise((res, rej) => { ws.once('open', res); ws.once('error', rej); });
  let id = 0; const waiting = new Map(); const events = [];
  ws.on('message', raw => {
    const m = JSON.parse(raw);
    if (m.id && waiting.has(m.id)) { const { res, rej } = waiting.get(m.id); waiting.delete(m.id); m.error ? rej(new Error(m.error.message)) : res(m.result); }
    else if (m.method) events.push(m);
  });
  const send = (method, params = {}) => new Promise((res, rej) => { const i = ++id; waiting.set(i, { res, rej }); ws.send(JSON.stringify({ id: i, method, params })); });
  await send('Page.enable'); await send('Runtime.enable'); await send('Console.enable');
  return { send, events, ws };
}

(async () => {
  const { send, events, ws } = await connect();
  const sleep = ms => new Promise(r => setTimeout(r, ms));

  let geoId = null;
  const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36';
  const page = {
    send,
    async size(w, h) { await send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: w < 700 }); },
    // переход только по якорю страницу не перезагружает, поэтому всегда добиваем reload:
    // иначе приложение остаётся проинициализированным под прежнюю ширину окна
    async goto(url, waitMs = 1800) {
      await send('Page.navigate', { url });
      await sleep(250);
      await send('Page.reload', { ignoreCache: false });
      await sleep(waitMs);
    },
    async eval(expr) {
      const r = await send('Runtime.evaluate', { expression: `(() => { ${expr} })()`, returnByValue: true, awaitPromise: true });
      if (r.exceptionDetails) throw new Error(r.exceptionDetails.text + ' ' + (r.exceptionDetails.exception && r.exceptionDetails.exception.description || ''));
      return r.result.value;
    },
    async click(x, y) {
      for (const type of ['mousePressed', 'mouseReleased'])
        await send('Input.dispatchMouseEvent', { type, x, y, button: 'left', clickCount: 1 });
      await sleep(600);
    },
    async drag(x1, y1, x2, y2, steps = 8) {
      await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: x1, y: y1, button: 'none' });
      await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: x1, y: y1, button: 'left', clickCount: 1 });
      for (let i = 1; i <= steps; i++) { await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: x1 + (x2 - x1) * i / steps, y: y1 + (y2 - y1) * i / steps, button: 'left', buttons: 1 }); await sleep(30); }
      await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: x2, y: y2, button: 'left', clickCount: 1 });
      await sleep(500);
    },
    async rclick(x, y) {
      for (const type of ['mousePressed', 'mouseReleased']) await send('Input.dispatchMouseEvent', { type, x, y, button: 'right', clickCount: 1 });
      await sleep(700);
    },
    async hover(x, y) { await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y, button: 'none' }); await sleep(200); },
    async clickSel(sel) {
      // сначала доводим элемент до центра и ждём, пока плавная прокрутка встанет,
      // и только потом снимаем координаты — иначе клик уходит мимо
      const found = await page.eval(`const e=document.querySelector(${JSON.stringify(sel)}); if(!e) return false; e.scrollIntoView({block:'center'}); return true;`);
      if (!found) throw new Error('нет элемента ' + sel);
      await sleep(1200);
      const box = await page.eval(`const e=document.querySelector(${JSON.stringify(sel)}); const r=e.getBoundingClientRect(); return {x:r.x+r.width/2,y:r.y+r.height/2};`);
      await page.click(box.x, box.y);
      return box;
    },
    async shot(file, full = false) {
      const p = { format: 'jpeg', quality: 80 };
      if (full) p.captureBeyondViewport = true;
      const r = await send('Page.captureScreenshot', p);
      require('fs').writeFileSync(file, Buffer.from(r.data, 'base64'));
      return file;
    },
    // открыть и дождаться загрузки страницы, скриптов и ответа о стране; быстрее, чем goto с паузой
    async open(url, ready = 'true', ms = 12000) {
      await send('Page.navigate', { url });
      for (const t = Date.now(); Date.now() - t < ms;) { await sleep(60); try { if (await page.eval(`return document.readyState==='complete'&&location.href!=='about:blank'&&(${ready})`)) return true; } catch (e) { /* страница меняется */ } }
      return false;
    },
    // ответ «какая это страна»: 'IT', 'RO'… или null — сервис не отвечает. Настоящий адрес из проверок не дёргаем.
    async geo(cc) {
      if (geoId) await send('Page.removeScriptToEvaluateOnNewDocument', { identifier: geoId });
      geoId = (await send('Page.addScriptToEvaluateOnNewDocument', { source: `(()=>{const f=window.fetch;window.fetch=(u,o)=>/cdn-cgi\\/trace/.test(String(u))?${cc ? `Promise.resolve(new Response('ip=0\\nloc=${cc}\\nwarp=off\\n'))` : "Promise.reject(new TypeError('нет сети'))"}:f.call(window,u,o)})()` })).identifier;
    },
    async tz(id) { await send('Emulation.setTimezoneOverride', { timezoneId: id }); },
    async agent(ua, langs = 'en-US,en') { await send('Emulation.setUserAgentOverride', { userAgent: ua || UA, acceptLanguage: langs }); },
    async clean(url) { await send('Storage.clearDataForOrigin', { origin: new URL(url).origin, storageTypes: 'local_storage,session_storage' }); },
    async wait(ms) { await sleep(ms); },
    errors() { return events.filter(e => e.method === 'Runtime.exceptionThrown').map(e => e.params.exceptionDetails.text + ' ' + (e.params.exceptionDetails.exception?.description || '')); },
    logs() { return events.filter(e => e.method === 'Console.messageAdded' && e.params.message.level === 'error').map(e => e.params.message.text); },
  };

  try {
    await page.geo('IE'); // Ирландия: английский язык и евро — всё остаётся как на основной версии
    await require(PLAN)(page);
  } catch (e) {
    console.error('СЦЕНАРИЙ УПАЛ:', e.message);
    process.exitCode = 1;
  }
  ws.close();
})();
