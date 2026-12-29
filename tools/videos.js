// Ролики товаров из папки «саит Сумки фото» → concept/video/*.mp4 (H.264, без звука, faststart) и обложки img/v/.
// Нужен ffmpeg: FFMPEG=<путь к ffmpeg.exe> node tools/videos.js
const { execFileSync } = require('child_process'), fs = require('fs'), path = require('path');
const sharp = require(process.env.SHARP || 'sharp'); sharp.cache(false);
const FF = process.env.FFMPEG || 'ffmpeg';
const SRC = process.env.PHOTOS_SRC || 'C:/Users/alexbashevnik/OneDrive/Desktop/artem_suki/саит Сумки фото/саит Сумки фото';
const C = path.join(__dirname, '../concept');

const LIST = {
  // cut — вырезанный кусок в секундах: там крупно виден кожаный ярлык с тиснением производителя (его на сайте не показываем)
  'bison-1': { src: 'Бизон/Шоколад/Сумка_дорожная_Бизон_шоколад_ETSY_xm8e3g.mp4', cut: [9.98, 11.81], crf: 27 },
  'cambridge-1': { src: 'Кэмбридж/Кэмбридж черн Сафьяно/Сафьяно черн.MOV', crf: 28 },
  // 29.12: ролики из папок, присланных отдельно (путь от artem_suki)
  'roger-1': { src: '../../20261229-140854/Роджер табак/Роджер табак/видео.MOV', crf: 28 },
  'salvador-1': { src: '../../Кож изделия/Рюкзак/рюкзак Сальвадор (обычный + карман)/1кор.MOV', crf: 28 },
  'satchel-1': { src: '../../Кож изделия/Сумка мессенджер/Саквояж/Саквояж_СтильМен_Табак_шоклад_knpbop.mp4', crf: 28 },
  'sheffield-1': { src: '../../Шефилд синии/Шефилд синии/видео син.MOV', crf: 28 },
  'buffett-1': { src: '../../Баффет шоколад/Баффет шоколад/шок видео1.MOV', crf: 28 },
  'stylemen-1': { src: '../../Стильмен шоколад/Стильмен шоколад/шок видео.MOV', crf: 28 },
};

(async () => {
  const only = process.argv.slice(2); // без аргументов — все ролики
  for (const [id, v] of Object.entries(LIST)) {
    if (only.length && !only.includes(id)) continue;
    const src = path.join(SRC, v.src), out = path.join(C, `video/${id}.mp4`);
    const filter = v.cut
      ? `[0:v]trim=end=${v.cut[0]},setpts=PTS-STARTPTS[a];[0:v]trim=start=${v.cut[1]},setpts=PTS-STARTPTS[b];[a][b]concat=n=2:v=1,fps=30[v]`
      : '[0:v]fps=30[v]';
    execFileSync(FF, ['-hide_banner', '-loglevel', 'error', '-y', '-i', src, '-filter_complex', filter, '-map', '[v]', '-an',
      '-c:v', 'libx264', '-preset', 'veryslow', '-crf', String(v.crf), '-profile:v', 'high', '-pix_fmt', 'yuv420p', '-map_metadata', '-1', '-movflags', '+faststart', out]);
    const frame = execFileSync(FF, ['-hide_banner', '-loglevel', 'error', '-ss', '0.2', '-i', out, '-frames:v', '1', '-f', 'image2pipe', '-c:v', 'png', '-'], { maxBuffer: 1 << 26 });
    await sharp(frame).webp({ quality: 76, effort: 6 }).toFile(path.join(C, `img/v/${id}.webp`));
    await sharp(frame).resize(240, 240, { fit: 'cover' }).webp({ quality: 74, effort: 6 }).toFile(path.join(C, `img/v/${id}-t.webp`));
    console.log(id, `${(fs.statSync(src).size / 1048576).toFixed(1)} → ${(fs.statSync(out).size / 1048576).toFixed(1)} МБ`);
  }
})();
