// Шаг 2.5: убираем мусор — оставляем крупные связные области альфа-маски, гасим полупрозрачную дымку
const sharp = require('sharp'), fs = require('fs'), path = require('path');
const list = require('./selection.json');
(async () => {
  fs.mkdirSync('../assets/clean-cut', { recursive: true });
  for (const x of list) {
    const { data, info } = await sharp(path.join('../assets/raw-cut', x.id + '.png')).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    const W = info.width, H = info.height, N = W * H;
    const lab = new Int32Array(N); const areas = [0]; const q = new Int32Array(N);
    let next = 1;
    for (let i = 0; i < N; i++) {
      if (lab[i] || data[i * 4 + 3] <= 60) continue;
      let h = 0, t = 0; q[t++] = i; lab[i] = next; let a = 0;
      while (h < t) {
        const p = q[h++]; a++; const px = p % W, py = (p / W) | 0;
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
          const nx = px + dx, ny = py + dy; if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
          const n = ny * W + nx; if (!lab[n] && data[n * 4 + 3] > 60) { lab[n] = next; q[t++] = n; }
        }
      }
      areas.push(a); next++;
    }
    const max = Math.max(...areas);
    const keep = areas.map(a => a >= max * 0.04);
    let removed = 0;
    for (let i = 0; i < N; i++) {
      const al = data[i * 4 + 3];
      if (al <= 60) { if (al > 0) data[i * 4 + 3] = al < 25 ? 0 : al; if (al < 25) continue; }
      // полупрозрачные пиксели оставляем, только если рядом с сохранённой областью — упрощённо: по метке ближайшего соседа не считаем
      if (lab[i] && !keep[lab[i]]) { data[i * 4 + 3] = 0; removed++; }
    }
    await sharp(data, { raw: { width: W, height: H, channels: 4 } }).png().toFile(path.join('../assets/clean-cut', x.id + '.png'));
    console.log(x.id.padEnd(18), 'components', areas.length - 1, 'removed px', removed);
  }
})();
