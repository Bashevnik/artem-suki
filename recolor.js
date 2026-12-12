// Перекраска вырезанной сумки в выбранный основной / дополнительный цвет.
// Работает в браузере (canvas) и в node (для проверки). Пиксели переводятся в Lab,
// у области кожи заменяется средний цвет на цвет из палитры, а светлота и фактура сохраняются.
(function (root) {
  // таблицы вместо Math.pow на каждый пиксель: sRGB → линейный (точно, 256 значений) и обратно (8192 шага, ошибка < 1/255)
  const LIN = new Float32Array(256);
  for (let i = 0; i < 256; i++) { const c = i / 255; LIN[i] = c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); }
  const GN = 8191, GAM = new Uint8Array(GN + 1);
  for (let i = 0; i <= GN; i++) { const c = i / GN, v = c <= 0.0031308 ? 12.92 * c : 1.055 * Math.pow(c, 1 / 2.4) - 0.055; GAM[i] = Math.round(Math.min(1, Math.max(0, v)) * 255); }
  const lin = c => LIN[c];
  const gam = c => c <= 0 ? 0 : c >= 1 ? 255 : GAM[(c * GN + 0.5) | 0];
  const f = t => t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116;
  const fi = t => { const c = t * t * t; return c > 0.008856 ? c : (t - 16 / 116) / 7.787; };

  // data: RGBA пиксели → Lab (Float32Array, NaN для прозрачных)
  function toLab(data) {
    const n = data.length / 4, out = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      if (data[i * 4 + 3] < 40) { out[i * 3] = NaN; continue; }
      const r = lin(data[i * 4]), g = lin(data[i * 4 + 1]), b = lin(data[i * 4 + 2]);
      const x = f((r * 0.4124 + g * 0.3576 + b * 0.1805) / 0.95047), y = f(r * 0.2126 + g * 0.7152 + b * 0.0722), z = f((r * 0.0193 + g * 0.1192 + b * 0.9505) / 1.08883);
      out[i * 3] = 116 * y - 16; out[i * 3 + 1] = 500 * (x - y); out[i * 3 + 2] = 200 * (y - z);
    }
    return out;
  }

  // Делит сумку на две области по цвету (основная кожа / вторая кожа или ткань).
  // seeds — примерные Lab двух цветов из палитры; для однотонной сумки маска вся = 0.
  function segment(lab, seeds) {
    const n = lab.length / 3, mask = new Uint8Array(n);
    if (!seeds || seeds.length < 2) return mask;
    let c = seeds.map(s => [s[0], s[1], s[2]]);
    const near = (L, a, b) => (0.25 * (L - c[1][0]) ** 2 + (a - c[1][1]) ** 2 + (b - c[1][2]) ** 2 < 0.25 * (L - c[0][0]) ** 2 + (a - c[0][1]) ** 2 + (b - c[0][2]) ** 2 ? 1 : 0);
    for (let it = 0; it < 10; it++) {
      const acc = [[0, 0, 0, 0], [0, 0, 0, 0]];
      for (let i = 0; i < n; i += 4) {
        const L = lab[i * 3]; if (L !== L) continue;
        const a = lab[i * 3 + 1], b = lab[i * 3 + 2];
        const k = near(L, a, b);
        acc[k][0] += L; acc[k][1] += a; acc[k][2] += b; acc[k][3]++;
      }
      c = acc.map((s, k) => s[3] ? [s[0] / s[3], s[1] / s[3], s[2] / s[3]] : c[k]);
    }
    for (let i = 0; i < n; i++) { const L = lab[i * 3]; if (L === L) mask[i] = near(L, lab[i * 3 + 1], lab[i * 3 + 2]); }
    return mask;
  }

  function stats(lab, mask, want) {
    let n = 0; const s = [0, 0, 0], q = [0, 0, 0];
    for (let i = 0; i < lab.length / 3; i++) {
      const L = lab[i * 3]; if (L !== L || mask[i] !== want) continue;
      n++;
      for (let k = 0; k < 3; k++) { const v = lab[i * 3 + k]; s[k] += v; q[k] += v * v; }
    }
    if (!n) return null;
    const m = s.map(v => v / n);
    return { m, sd: q.map((v, k) => Math.sqrt(Math.max(1, v / n - m[k] * m[k]))), n };
  }

  // targets: [Lab основного или null (не менять), Lab дополнительного или null]
  function paint(data, lab, mask, src, targets) {
    const out = new Uint8ClampedArray(data);
    const prm = [0, 1].map(k => {
      const t = targets[k], s = src[k];
      if (!t || !s) return null;
      const tsd = Math.max(t[3] || 12, 11);
      return { t, s, kL: Math.min(1.35, Math.max(0.55, tsd / s.sd[0])), hue: Math.atan2(s.m[2], s.m[1]), chroma: Math.hypot(s.m[1], s.m[2]) };
    });
    for (let i = 0; i < lab.length / 3; i++) {
      const L = lab[i * 3]; if (L !== L) continue;
      const p = prm[mask[i]]; if (!p) continue;
      const a = lab[i * 3 + 1], b = lab[i * 3 + 2];
      // латунная фурнитура и блики: яркие, насыщенные и другого оттенка — не трогаем
      const ch = Math.hypot(a, b);
      if (L > 48 && ch > 22) {
        let dh = Math.abs(Math.atan2(b, a) - p.hue); if (dh > Math.PI) dh = 2 * Math.PI - dh;
        if (p.chroma < 12 || dh > 0.45) continue;
      }
      let nL = p.t[0] + (L - p.s.m[0]) * p.kL;
      nL = nL < 1 ? 1 : nL > 96 ? 96 : nL;
      const na = p.t[1] + (a - p.s.m[1]) * 0.45, nb = p.t[2] + (b - p.s.m[2]) * 0.45;
      let y = (nL + 16) / 116, x = na / 500 + y, z = y - nb / 200;
      x = fi(x) * 0.95047; y = fi(y); z = fi(z) * 1.08883;
      out[i * 4] = gam(x * 3.2406 - y * 1.5372 - z * 0.4986);
      out[i * 4 + 1] = gam(-x * 0.9689 + y * 1.8758 + z * 0.0415);
      out[i * 4 + 2] = gam(x * 0.0557 - y * 0.2040 + z * 1.0570);
    }
    return out;
  }

  // Чамферное расстояние до ближайшего нуля маски (приближение евклидова, ошибка ~2%).
  function distance(m, W, H) {
    const BIG = 1e9, D = new Float32Array(W * H), a = 0.95509, b = 1.36930;
    for (let i = 0; i < W * H; i++) D[i] = m[i] ? BIG : 0;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const i = y * W + x; if (!D[i]) continue;
      let v = D[i];
      if (x > 0) v = Math.min(v, D[i - 1] + a);
      if (y > 0) v = Math.min(v, D[i - W] + a);
      if (x > 0 && y > 0) v = Math.min(v, D[i - W - 1] + b);
      if (x < W - 1 && y > 0) v = Math.min(v, D[i - W + 1] + b);
      D[i] = v;
    }
    for (let y = H - 1; y >= 0; y--) for (let x = W - 1; x >= 0; x--) {
      const i = y * W + x; if (!D[i]) continue;
      let v = D[i];
      if (x < W - 1) v = Math.min(v, D[i + 1] + a);
      if (y < H - 1) v = Math.min(v, D[i + W] + a);
      if (x < W - 1 && y < H - 1) v = Math.min(v, D[i + W + 1] + b);
      if (x > 0 && y < H - 1) v = Math.min(v, D[i + W - 1] + b);
      D[i] = v;
    }
    return D;
  }

  // Отделка на однотонном фото: по цвету её не отделить, поэтому берём геометрию силуэта.
  // Размыкание диском радиуса r убирает всё тонкое — ручки, плечевой ремень, стяжки;
  // корпус толстый и остаётся. Если ремень лежит на корпусе и силуэт его не выдаёт,
  // тонких частей почти нет — тогда вторым цветом идёт кант по краю, это тоже отделка.
  function trim(data, W, H) {
    const N = W * H, m = new Uint8Array(N);
    let y0 = H, y1 = 0, area = 0;
    for (let i = 0; i < N; i++) {
      if (data[i * 4 + 3] <= 60) continue;
      m[i] = 1; area++;
      const y = (i / W) | 0;
      if (y < y0) y0 = y; if (y > y1) y1 = y;
    }
    const out = new Uint8Array(N);
    if (!area) return out;
    const r = Math.max(4, Math.round((y1 - y0 + 1) * 0.045));
    const D = distance(m, W, H), core = new Uint8Array(N);
    for (let i = 0; i < N; i++) core[i] = D[i] >= r ? 0 : 1;
    const D2 = distance(core, W, H);
    let n = 0;
    for (let i = 0; i < N; i++) { out[i] = m[i] && D2[i] > r ? 1 : 0; n += out[i]; }
    if (n / area < 0.05) {
      const e = Math.max(2, r * 0.22);
      for (let i = 0; i < N; i++) if (m[i] && D[i] <= e) out[i] = 1;
    }
    return out;
  }

  // Маска отделки посчитана заранее (tools/trim-mask2.js) и лежит в img/k/<id>.webp:
  // край там ровный, по шву. Старые segment/trim остаются запасным путём, если маска не загрузилась.
  function prepare(data, seeds, W, H, ready) {
    const lab = toLab(data);
    const mask = ready || (seeds && seeds.length > 1 ? segment(lab, seeds) : trim(data, W, H));
    return { lab, mask, src: [stats(lab, mask, 0), stats(lab, mask, 1)] };
  }

  root.Recolor = { toLab, segment, stats, paint, prepare, trim };
  if (typeof module !== 'undefined') module.exports = root.Recolor;
})(typeof window !== 'undefined' ? window : globalThis);
