const sharp = require('sharp'), fs = require('fs'), path = require('path');
(async () => {
  for (const x of require('./selection.json')) {
    const { data, info } = await sharp(path.join('../assets/clean-cut', x.id + '.png')).ensureAlpha().raw().toBuffer({ resolveWithObject: true }).catch(async () =>
      sharp(path.join('../assets/raw-cut', x.id + '.png')).ensureAlpha().raw().toBuffer({ resolveWithObject: true }));
    const W = info.width, H = info.height, R = 8;
    const solid = new Uint8Array(W * H);
    for (let i = 0; i < W * H; i++) solid[i] = data[i * 4 + 3] > 140 ? 1 : 0;
    // separable dilation
    const tmp = new Uint8Array(W * H), dil = new Uint8Array(W * H);
    for (let y = 0; y < H; y++) { let run = -1e9; for (let x2 = 0; x2 < W; x2++) { if (solid[y*W+x2]) run = x2; tmp[y*W+x2] = x2 - run <= R ? 1 : 0; } run = 1e9; for (let x2 = W-1; x2 >= 0; x2--) { if (solid[y*W+x2]) run = x2; if (run - x2 <= R) tmp[y*W+x2] = 1; } }
    for (let x2 = 0; x2 < W; x2++) { let run = -1e9; for (let y = 0; y < H; y++) { if (tmp[y*W+x2]) run = y; dil[y*W+x2] = y - run <= R ? 1 : 0; } run = 1e9; for (let y = H-1; y >= 0; y--) { if (tmp[y*W+x2]) run = y; if (run - y <= R) dil[y*W+x2] = 1; } }
    let k = 0;
    for (let i = 0; i < W * H; i++) {
      if (!dil[i] && data[i*4+3]) { data[i*4+3] = 0; k++; }
      if (x.id === 'salvador-caramel') { const r = data[i*4], g = data[i*4+1], b = data[i*4+2]; if (g > r + 8 && g > b + 8) { data[i*4+3] = 0; k++; } }
    }
    await sharp(data, { raw: { width: W, height: H, channels: 4 } }).png().toFile(path.join('../assets/clean-cut', x.id + '.png'));
    console.log(x.id.padEnd(18), 'cleared', k);
  }
})();
