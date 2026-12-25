// Проверочная копия сайта с включённой оплатой: node tools/serve-pay.js [порт]. Сам concept/ не меняется.
// CHECKOUT_URL=https://… — другой адрес сервера оплаты (по умолчанию локальный wrangler dev).
const fs = require('fs'), os = require('os'), path = require('path'), http = require('http');
const { execFileSync } = require('child_process');
const src = path.join(__dirname, '..', 'concept'), tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'abs-pay-'));
const port = +process.argv[2] || 8766, api = process.env.CHECKOUT_URL || 'http://localhost:8787';
for (const f of fs.readdirSync(src)) if (/\.(html|js|css|ico)$/.test(f)) fs.copyFileSync(path.join(src, f), path.join(tmp, f));
fs.mkdirSync(path.join(tmp, 'img')); // папки языков и lang/ сборщик создаёт сам
const d = path.join(tmp, 'data.js'), was = fs.readFileSync(d, 'utf8'), now = was.replace(/const CHECKOUT_URL = '[^']*'/, `const CHECKOUT_URL = '${api}'`);
if (!now.includes(api)) throw new Error('CHECKOUT_URL не найден в data.js');
fs.writeFileSync(d, now);
execFileSync(process.execPath, [path.join(__dirname, 'build-index.js')], { env: { ...process.env, CONCEPT_DIR: tmp }, stdio: 'inherit' });
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.webp': 'image/webp', '.png': 'image/png', '.ico': 'image/x-icon', '.mp4': 'video/mp4' };
http.createServer((q, r) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p.endsWith('/')) p += 'index.html';
  if (!path.extname(p)) p += '.html';
  const f = [tmp, src].map(x => path.join(x, p)).find(x => (x.startsWith(tmp) || x.startsWith(src)) && fs.existsSync(x) && fs.statSync(x).isFile());
  if (!f) { r.writeHead(404); return r.end('nf'); }
  r.writeHead(200, { 'Content-Type': types[path.extname(f)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
  fs.createReadStream(f).pipe(r);
}).listen(port, 'localhost', () => console.log(`сайт с оплатой: http://localhost:${port}/ → ${api}`));
process.on('exit', () => fs.rmSync(tmp, { recursive: true, force: true }));
for (const s of ['SIGINT', 'SIGTERM']) process.on(s, () => process.exit());
