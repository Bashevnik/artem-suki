// Выкладка на GitHub Pages: ветка gh-pages = содержимое concept/ без служебных файлов.
// Запуск: node tools/deploy.js   (перед этим: node tools/build-index.js и коммит в main)
const fs = require('fs'), os = require('os'), path = require('path');
const { execFileSync } = require('child_process');
const root = path.join(__dirname, '..'), src = path.join(root, 'concept');
const SKIP = new Set(['page.html', 'options.html']); // исходник сборки и рабочая страница — на сайте им не место
const run = (cwd, ...a) => execFileSync('git', a, { cwd, stdio: ['ignore', 'pipe', 'inherit'] }).toString().trim();

const remote = run(root, 'remote', 'get-url', 'origin');
const name = run(root, 'config', 'user.name') || 'deploy', mail = run(root, 'config', 'user.email') || 'deploy@localhost';
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'abs-deploy-'));
(function copy(from, to) {
  fs.mkdirSync(to, { recursive: true });
  for (const n of fs.readdirSync(from)) {
    const f = path.join(from, n), t = path.join(to, n);
    if (from === src && SKIP.has(n)) continue;
    fs.statSync(f).isDirectory() ? copy(f, t) : fs.copyFileSync(f, t);
  }
})(src, tmp);
fs.writeFileSync(path.join(tmp, '.nojekyll'), '');
run(tmp, 'init', '-q', '-b', 'gh-pages');
run(tmp, 'config', 'core.autocrlf', 'false');
run(tmp, 'add', '-A');
run(tmp, '-c', 'user.name=' + name, '-c', 'user.email=' + mail, 'commit', '-q', '-m', 'Deploy ' + run(root, 'rev-parse', '--short', 'HEAD'));
run(tmp, 'push', '-f', remote, 'gh-pages');
fs.rmSync(tmp, { recursive: true, force: true });
console.log('gh-pages обновлена из concept/ (без ' + [...SKIP].join(', ') + ')');
