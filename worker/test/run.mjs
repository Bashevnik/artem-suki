// Все проверки: node test/run.mjs (из worker/), NO_TG=1 — без настроенного Telegram. Поднимает имитацию Stripe, почты, Telegram, настоящий Worker, копию сайта и браузер.
import { spawn, execFileSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, rmSync, readdirSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { start, startImap } from './mock.mjs';
const tmp = mkdtempSync(join(tmpdir(), 'abs-test-')), kids = [];
const run = (cmd, args, o = {}) => { const k = spawn(cmd, args, { stdio: ['ignore', 'pipe', 'pipe'], ...o }); k.log = ''; for (const s of [k.stdout, k.stderr]) s.on('data', d => { k.log += d; }); kids.push(k); return k; };
const ready = async (url, k) => { for (let i = 0; i < 300; i++) { if (k.exitCode !== null) break; try { await fetch(url); return; } catch { await new Promise(r => setTimeout(r, 200)); } } throw new Error('не поднялось: ' + url + '\n' + k.log.slice(-3000)); };
let fail = 0;
const srv = await start(), imap = await startImap();
try {
  writeFileSync(join(tmp, 'vars'), 'STRIPE_SECRET_KEY=sk_test_mock\nSTRIPE_WEBHOOK_SECRET=whsec_mock\nRESEND_API_KEY=re_mock\nORDER_EMAIL=seller@example.com\n' + (process.env.NO_TG ? '' : 'TELEGRAM_BOT_TOKEN=1:mock\nTELEGRAM_CHAT_ID=111,222\nIMAP_USER=shop@example.com\nIMAP_PASSWORD=app pass\n'));
  const vars = { PAYMENTS_MODE: 'test', SITE_URL: 'http://localhost:8766', ALLOWED_ORIGINS: 'http://localhost:8766', PUBLIC_URL: 'http://localhost:8787', STRIPE_API: 'http://localhost:8790', RESEND_API: 'http://localhost:8790', RETRY_MINUTE_MS: '300', TELEGRAM_API: 'http://localhost:8790', IMAP_HOST: 'localhost', IMAP_PORT: '8793', MAIL_FROM: 'Orders <orders@mail.ab-and-sons.com>' };
  const w = run(process.execPath, ['node_modules/wrangler/bin/wrangler.js', 'dev', '--test-scheduled', '--port', '8787', '--ip', 'localhost', '--persist-to', join(tmp, 'state'), '--env-file', join(tmp, 'vars'), ...Object.entries(vars).flatMap(([k, v]) => ['--var', `${k}:${v}`])], { env: { ...process.env, WRANGLER_SEND_METRICS: 'false' } });
  const site = run(process.execPath, ['../tools/serve-pay.js', '8766']);
  const pw = process.env.CHROME_DIR || join(process.env.LOCALAPPDATA || '', 'ms-playwright');
  const ver = existsSync(pw) && readdirSync(pw).filter(x => x.startsWith('chromium_headless_shell')).pop();
  const ch = ver && run(join(pw, ver, 'chrome-headless-shell-win64', 'chrome-headless-shell.exe'), ['--remote-debugging-address=127.0.0.1', '--remote-debugging-port=9377', '--user-data-dir=' + join(tmp, 'prof'), '--window-size=1440,900', '--disable-gpu', 'about:blank']);
  await Promise.all([ready('http://localhost:8787/', w), ready('http://localhost:8766/', site), ch && ready('http://127.0.0.1:9377/json/version', ch)]);
  fail += await (await import('./api.mjs')).default();
  if (!process.env.NO_TG) fail += await (await import('./bot.mjs')).default();
  if (ch) fail += await (await import('./browser.mjs')).default(resolve('..')); else { console.log('Браузера нет: проверка страниц пропущена'); fail++; }
  if (process.env.SHOW_LOG) console.log(w.log.slice(-4000));
} catch (e) { fail++; console.error(e); }
for (const k of kids) { try { process.platform === 'win32' ? execFileSync('taskkill', ['/PID', k.pid, '/T', '/F'], { stdio: 'ignore' }) : k.kill(); } catch { /* уже закрыт */ } }
srv.closeAllConnections(); srv.close(); imap.close();
try { rmSync(tmp, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); } catch { /* файлы ещё заняты */ }
console.log(fail ? `\nПРОВАЛЕНО: ${fail}` : '\nВСЁ ПРОШЛО');
process.exit(fail ? 1 : 0);
