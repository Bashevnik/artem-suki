// Убирает холодные (сине-зелёные) заплаты, которые шаг `fill` когда-то залил
// внутри силуэта: у коричневой кожи R > B всегда, так что цвет их выдаёт.
const sharp = require('sharp'); sharp.cache(false);
const fs = require('fs'), path = require('path');
const A = p => path.join(__dirname, '..', 'assets', p);
const TH = 14;
(async () => {
  for (const id of process.argv.slice(2)) {
    const f = A('clean-cut/' + id + '.png');
    const { data, info } = await sharp(f).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    const W = info.width, H = info.height, N = W * H;
    const kill = new Uint8Array(N);
    let n = 0;
    for (let i = 0; i < N; i++) {
      if (data[i * 4 + 3] < 20) continue;
      const r = data[i * 4], g = data[i * 4 + 1], b = data[i * 4 + 2];
      if (b - r > TH && g >= r) { kill[i] = 1; n++; }
    }
    // расширяем на 2 пикселя, чтобы не осталось холодной каймы
    const out = Buffer.from(data);
    const R = 2;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      let hit = 0;
      for (let dy = -R; dy <= R && !hit; dy++) for (let dx = -R; dx <= R; dx++) {
        const yy = y + dy, xx = x + dx; if (yy < 0 || xx < 0 || yy >= H || xx >= W) continue;
        if (kill[yy * W + xx]) { hit = 1; break; }
      }
      if (hit) out[(y * W + x) * 4 + 3] = 0;
    }
    await sharp(out, { raw: { width: W, height: H, channels: 4 } }).png().toFile(f);
    console.log(id.padEnd(20), 'снято холодных пикселей', n);
  }
})();
