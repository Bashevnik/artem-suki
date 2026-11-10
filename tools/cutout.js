// Удаление фона: исходник -> PNG с прозрачностью (assets/raw-cut)
const { removeBackground } = require('@imgly/background-removal-node');
const fs = require('fs'), path = require('path');
const SRC = 'C:/Users/alexbashevnik/OneDrive/Desktop/artem_suki/Кож изделия';
const OUT = 'C:/progects/artem-suki/assets/raw-cut';
const list = require('./selection.json');
(async () => {
  for (const x of list) {
    const out = path.join(OUT, x.id + '.png');
    if (fs.existsSync(out)) continue;
    const t = Date.now();
    const png = fs.readFileSync(path.join('../assets/src-png', x.id + '.png'));
    const blob = await removeBackground(new Blob([png], { type: 'image/png' }), { model: 'medium', output: { format: 'image/png' } });
    fs.writeFileSync(out, Buffer.from(await blob.arrayBuffer()));
    console.log(x.id, ((Date.now() - t) / 1000).toFixed(1) + 's');
  }
})().catch(e => { console.error(e); process.exit(1); });
