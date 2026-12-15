// Места гравировки внутри силуэта каждой сумки → concept/spots.js (window.SPOTXY).
// Номинальные доли схемы (SPOTS в data.js, доли габарита сумки) сдвигаются к ближайшей точке,
// которая лежит внутри силуэта с отступом от края и не слипается с соседними местами.
// Запускать после любой смены вырезок:  node tools/spots-xy.js
const sharp = require('sharp'); sharp.cache(false);
const fs = require('fs'), path = require('path'), vm = require('vm');
const C = p => path.join(__dirname, '..', 'concept', p);
const win = {}; vm.runInNewContext(fs.readFileSync(C('data.js'), 'utf8'), { window: win, document: {}, navigator: {}, localStorage: {}, Intl });
const { BAGS, MODELS, SPOTS } = win.SITE;
const catOf = {}; MODELS.forEach(m => catOf[m.id] = m.cat);
const W = 400, H = 267;

function dist(m) { // чамферное расстояние до края силуэта, в пикселях сетки
  const D = new Float32Array(W * H), a = 1, b = 1.414;
  for (let i = 0; i < W * H; i++) D[i] = m[i] ? 1e9 : 0;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = y * W + x; if (!D[i]) continue; let v = D[i];
    if (x) v = Math.min(v, D[i - 1] + a); if (y) v = Math.min(v, D[i - W] + a);
    if (x && y) v = Math.min(v, D[i - W - 1] + b); if (x < W - 1 && y) v = Math.min(v, D[i - W + 1] + b); D[i] = v; }
  for (let y = H - 1; y >= 0; y--) for (let x = W - 1; x >= 0; x--) { const i = y * W + x; if (!D[i]) continue; let v = D[i];
    if (x < W - 1) v = Math.min(v, D[i + 1] + a); if (y < H - 1) v = Math.min(v, D[i + W] + a);
    if (x < W - 1 && y < H - 1) v = Math.min(v, D[i + W + 1] + b); if (x && y < H - 1) v = Math.min(v, D[i + W - 1] + b); D[i] = v; }
  return D;
}

(async () => {
  const out = {};
  for (const id of Object.keys(BAGS)) {
    const { data } = await sharp(C('img/' + id + '.webp')).resize(W, H, { fit: 'fill' }).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    const m = new Uint8Array(W * H); let x0 = W, y0 = H, x1 = 0, y1 = 0;
    for (let i = 0; i < W * H; i++) if (data[i * 4 + 3] > 120) { m[i] = 1; const x = i % W, y = (i / W) | 0; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    const bw = x1 - x0 + 1, bh = y1 - y0 + 1, D = dist(m);
    const maxD = Math.max(...D);
    const margin = Math.min(0.05 * bw, maxD * 0.6), sep = 0.1 * bw;
    const cat = catOf[BAGS[id].model] || 'travel', placed = [], res = [];
    for (const f of SPOTS[cat]) {
      const tx = x0 + f[0] * bw, ty = y0 + f[1] * bh;
      let best = null, bd = 1e9;
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
        if (D[y * W + x] < margin) continue;
        if (placed.some(p => Math.hypot(p[0] - x, p[1] - y) < sep)) continue;
        const d = Math.hypot(x - tx, y - ty); if (d < bd) { bd = d; best = [x, y]; }
      }
      if (!best) best = [Math.round(tx), Math.round(ty)];
      placed.push(best); res.push([Math.round(best[0] / W * 1e4) / 1e4, Math.round(best[1] / H * 1e4) / 1e4]);
    }
    out[id] = res;
    const moved = SPOTS[cat].map((f, k) => Math.hypot(placed[k][0] - (x0 + f[0] * bw), placed[k][1] - (y0 + f[1] * bh)) / bw);
    console.log(id.padEnd(22), 'сдвиг max', Math.max(...moved).toFixed(2));
  }
  fs.writeFileSync(C('spots.js'), '// Места гравировки внутри силуэта сумки (доли кадра x, y) — tools/spots-xy.js\nwindow.SPOTXY = ' + JSON.stringify(out) + ';\n');
})();
