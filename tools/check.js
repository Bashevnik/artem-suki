// Запуск проверок в браузере, параллельно и без ручной подготовки:
//   node tools/check.js check-site check-lang check-menu …   (без имён — все)
// Поднимает сайт и по одному Chromium на проверку (не больше 4 сразу), после себя всё закрывает.
const { spawn } = require('child_process'), fs = require('fs'), os = require('os'), path = require('path'), http = require('http');
const parts = (f, n) => Array.from({ length: n }, (_, i) => `${f}:${i}/${n}`);
const ALL = ['check-site', 'check-lang', 'check-menu', ...parts('check-fit', 8), ...parts('check-urls', 12), 'check-colours:0/3', 'check-colours:1/3', 'check-colours:2/3'];
const list = process.argv.slice(2).length ? process.argv.slice(2) : ALL, LANES = 4, PORT = 8765;
const kids = new Set(), tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'abs-check-'));
const pw = path.join(process.env.LOCALAPPDATA || '', 'ms-playwright'), ver = process.env.CHROME ? '' : fs.readdirSync(pw).filter(x => x.startsWith('chromium_headless_shell')).sort().pop();
const chrome = process.env.CHROME || path.join(pw, ver, fs.readdirSync(path.join(pw, ver)).find(x => x.startsWith('chrome-headless-shell')), 'chrome-headless-shell.exe');
const run = (cmd, args, o) => { const k = spawn(cmd, args, o); kids.add(k); k.on('exit', () => kids.delete(k)); return k; };
const up = url => new Promise((res, rej) => { let n = 0; const go = () => http.get(url, r => { r.resume(); res(); }).on('error', () => ++n > 100 ? rej(new Error('не поднялось ' + url)) : setTimeout(go, 100)); go(); });
const free = url => new Promise(res => http.get(url, r => { r.resume(); res(false); }).on('error', () => res(true)));
(async () => {
  if (await free(`http://127.0.0.1:${PORT}/`)) run(process.execPath, [path.join(__dirname, 'serve.js'), PORT], { stdio: 'ignore' });
  await up(`http://127.0.0.1:${PORT}/`);
  let fail = 0, i = 0;
  const lane = async n => {
    const port = 9340 + n, ch = run(chrome, ['--remote-debugging-address=127.0.0.1', '--remote-debugging-port=' + port, '--user-data-dir=' + path.join(tmp, 'p' + n), '--window-size=1440,900', '--disable-gpu', 'about:blank'], { stdio: 'ignore' });
    await up(`http://127.0.0.1:${port}/json/version`);
    while (i < list.length) {
      const [name, part = ''] = list[i++].split(':'), t = Date.now();
      const file = fs.existsSync(name) ? path.resolve(name) : './' + name;
      const [code, out] = await new Promise(res => { let b = ''; const k = run(process.execPath, ['cdp.js', port, file], { cwd: __dirname, env: { ...process.env, PART: part, SHOTS: process.env.SHOTS || tmp } }); k.stdout.on('data', d => b += d); k.stderr.on('data', d => b += d); k.on('exit', c => res([c, b])); });
      if (code || / БЕДА | FAIL /.test(out)) fail++;
      console.log(`\n===== ${name} ${part} · ${Math.round((Date.now() - t) / 1000)} с\n${process.env.BRIEF ? out.split('\n').filter(x => !/^  OK  /.test(x)).join('\n').trim() : out.trim()}`);
    }
    ch.kill();
  };
  await Promise.all(Array.from({ length: Math.min(LANES, list.length) }, (_, n) => lane(n)));
  for (const k of kids) k.kill();
  setTimeout(() => { try { fs.rmSync(tmp, { recursive: true, force: true }); } catch (e) { /* файлы ещё заняты */ } console.log(fail ? `\nПРОВАЛЕНО ПРОВЕРОК: ${fail}` : '\nВСЕ ПРОВЕРКИ ПРОШЛИ'); process.exit(fail ? 1 : 0); }, 600);
})();
