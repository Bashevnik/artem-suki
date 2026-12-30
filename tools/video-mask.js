// Знак производителя в ролике: по опорным кадрам (углы бирки) закрашиваем её кожей в каждом кадре.
// Углы — по часовой с левого верхнего, в пикселях кадра шириной 480 (s переводит в пиксели ролика).
// Внутри отрезка положение интерполируется; между отрезками бирки в кадре нет.
const { spawn } = require('child_process'), { blank } = require('./tags');

const quadAt = (segments, n) => {
  for (const seg of segments) {
    if (n < seg[0][0] || n > seg[seg.length - 1][0]) continue;
    const i = Math.max(1, seg.findIndex(k => k[0] >= n));
    const a = seg[i - 1], b = seg[i], t = (n - a[0]) / (b[0] - a[0]);
    return a.slice(1).map((v, k) => v + (b[k + 1] - v) * t);
  }
  return null;
};

exports.encode = (ff, src, out, { w, h, s, grow, segments }, x264) => new Promise((res, rej) => {
  const dec = spawn(ff, ['-hide_banner', '-loglevel', 'error', '-i', src, '-vf', 'fps=30', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], { stdio: ['ignore', 'pipe', 'inherit'] });
  const enc = spawn(ff, ['-hide_banner', '-loglevel', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', `${w}x${h}`, '-r', '30', '-i', '-', ...x264, out], { stdio: ['pipe', 'inherit', 'inherit'] });
  const size = w * h * 3;
  let buf = Buffer.alloc(0), n = 0;
  dec.stdout.on('data', chunk => {
    buf = Buffer.concat([buf, chunk]);
    while (buf.length >= size) {
      const frame = Buffer.from(buf.subarray(0, size));
      buf = buf.subarray(size);
      const q = quadAt(segments, ++n);
      if (q) {
        const p = [0, 2, 4, 6].map(k => [q[k] * s, q[k + 1] * s]);
        const c = [0, 1].map(j => p.reduce((sum, v) => sum + v[j], 0) / 4);
        blank(frame, w, 3, p.map(v => v.map((x, j) => {
          const d = Math.hypot(v[0] - c[0], v[1] - c[1]);
          return Math.max(2, Math.min((j ? h : w) - 3, Math.round(c[j] + (x - c[j]) * (d + grow) / d)));
        })));
      }
      if (!enc.stdin.write(frame)) { dec.stdout.pause(); enc.stdin.once('drain', () => dec.stdout.resume()); }
    }
  });
  dec.stdout.on('end', () => enc.stdin.end());
  dec.on('error', rej); enc.on('error', rej);
  enc.on('close', code => code ? rej(new Error('ffmpeg ' + code)) : res(n));
});
