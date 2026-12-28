// Картинки Telegram-бота в стиле сайта: баннеры уведомлений (worker/src/art/), аватар и картинка описания (tools/tg-art/).
// Запуск из tools/: node tg-art.js. Нужны сеть (шрифты Google) и headless Chromium из ms-playwright.
const fs = require('fs'), path = require('path'), os = require('os');
const { execFileSync } = require('child_process');
const { pathToFileURL } = require('url');
const sharp = require('sharp');

const ROOT = path.resolve(__dirname, '..');
const ART = path.join(ROOT, 'worker', 'src', 'art'), PROFILE = path.join(__dirname, 'tg-art');
const PW = process.env.CHROME_DIR || path.join(process.env.LOCALAPPDATA, 'ms-playwright');
const SHELL = path.join(PW, fs.readdirSync(PW).filter(x => x.startsWith('chromium_headless_shell')).sort().pop(), 'chrome-headless-shell-win64', 'chrome-headless-shell.exe');
const url = p => pathToFileURL(path.join(ROOT, p)).href;

const HEAD = `<meta charset="utf-8">
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Sofia+Sans+Extra+Condensed:wght@800;900&family=Manrope:wght@500;700&display=block">
<style>
  :root{--ink:#16140F;--cream:#F4F1EA;--brass:#D2B47B;--stitch:#B4432F;--d:"Sofia Sans Extra Condensed",sans-serif;--f:"Manrope",sans-serif}
  *{margin:0;padding:0;box-sizing:border-box}
  body{overflow:hidden;background:var(--ink);color:var(--cream);font-family:var(--f);-webkit-font-smoothing:antialiased}
</style>`;

const banner = ({ stage, glow, bag, title, sub }) => `<!doctype html>${HEAD}<style>
  body{width:1280px;height:480px;position:relative;background:
    radial-gradient(58% 90% at 73% 46%, ${glow} 0%, ${stage} 55%, transparent 100%),
    linear-gradient(100deg, var(--ink) 18%, ${stage} 100%)}
  .stitch{position:absolute;inset:20px;border:3px dashed var(--stitch);border-radius:14px;opacity:.85}
  .brand{position:absolute;left:72px;top:64px;font:700 22px var(--f);letter-spacing:.24em;color:var(--brass)}
  h1{position:absolute;left:68px;top:130px;font:900 184px/.86 var(--d);text-transform:uppercase;letter-spacing:.002em;white-space:nowrap;z-index:2;text-shadow:0 6px 30px rgba(0,0,0,.35)}
  p{position:absolute;left:72px;bottom:70px;font:500 30px var(--f);color:rgba(244,241,234,.82)}
  p::before{content:"";display:block;width:64px;height:3px;background:var(--brass);margin-bottom:20px}
  img{position:absolute;right:-28px;top:8px;width:696px;height:464px;object-fit:contain;filter:drop-shadow(0 26px 24px rgba(0,0,0,.55))}
</style>
<img src="${url('assets/cutouts/' + bag + '.webp')}"><div class="stitch"></div>
<div class="brand">A.B. &amp; SONS LEATHER</div><h1>${title}</h1><p>${sub}</p>`;

const avatar = `<!doctype html>${HEAD}<style>
  body{width:640px;height:640px;display:grid;place-items:center;background:radial-gradient(circle at 50% 38%,#3A2A1C,var(--ink) 70%)}
  svg{position:absolute;inset:0}
  img{width:420px;height:420px;border-radius:26px;box-shadow:0 26px 50px rgba(0,0,0,.6)}
</style>
<svg width="640" height="640"><circle cx="320" cy="320" r="306" fill="none" stroke="#B4432F" stroke-width="5" stroke-dasharray="17 11"/></svg>
<img src="${url('assets/logo/patch.png')}">`;

const welcome = `<!doctype html>${HEAD}<style>
  body{width:640px;height:360px;position:relative;background:linear-gradient(120deg,var(--ink) 30%,#2E2117)}
  .stitch{position:absolute;inset:12px;border:2px dashed var(--stitch);border-radius:10px}
  img{position:absolute;right:42px;top:74px;width:212px;height:212px;border-radius:14px;box-shadow:0 18px 34px rgba(0,0,0,.6);transform:rotate(3deg)}
  h1{position:absolute;left:44px;top:62px;font:900 88px/.9 var(--d);text-transform:uppercase}
  p{position:absolute;left:46px;top:256px;font:500 17px/1.6 var(--f);color:rgba(244,241,234,.8)}
  p b{display:block;font-weight:700;letter-spacing:.2em;font-size:12px;color:var(--brass)}
</style>
<div class="stitch"></div><h1>Заказы<br>и письма</h1><p><b>A.B. &amp; SONS LEATHER</b>Всё новое с сайта, сразу в чат</p>
<img src="${url('assets/logo/patch.png')}">`;

const BANNERS = {
  order: { stage: '#4A2616', glow: '#7A4527', bag: 'bison-tobacco', title: 'Новый заказ', sub: 'Оплачен на сайте' },
  message: { stage: '#16302A', glow: '#2F574C', bag: 'bison-green', title: 'Сообщение', sub: 'Из формы на сайте' },
  subscribe: { stage: '#33172C', glow: '#5E2F52', bag: 'rome-wine', title: 'Подписчик', sub: 'Новый адрес в рассылке' },
  mail: { stage: '#191E2E', glow: '#38425F', bag: 'sheffield-navy', title: 'Письмо', sub: 'Входящее на почту' },
};

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'tg-art-'));
async function shoot(name, html, w, h, out) {
  const page = path.join(tmp, name + '.html'), png = path.join(tmp, name + '.png');
  fs.writeFileSync(page, html);
  execFileSync(SHELL, ['--headless', '--disable-gpu', '--hide-scrollbars', '--allow-file-access-from-files', '--force-device-scale-factor=1', '--virtual-time-budget=15000', `--window-size=${w},${h}`, `--screenshot=${png}`, '--user-data-dir=' + path.join(tmp, 'prof'), pathToFileURL(page).href], { stdio: 'ignore' });
  const file = path.join(out, name + '.jpg');
  await sharp(png).jpeg({ quality: 88, mozjpeg: true }).toFile(file);
  console.log(path.relative(ROOT, file), Math.round(fs.statSync(file).size / 1024) + ' КБ');
}

(async () => {
  fs.mkdirSync(ART, { recursive: true }); fs.mkdirSync(PROFILE, { recursive: true });
  for (const [k, v] of Object.entries(BANNERS)) await shoot(k, banner(v), 1280, 480, ART);
  await shoot('avatar', avatar, 640, 640, PROFILE);
  await shoot('welcome', welcome, 640, 360, ART); // бот присылает её после Start
  fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
})();
