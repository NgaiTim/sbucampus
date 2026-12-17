// Small shared helpers. Everything hangs off one global so the game runs from file:// without a build step.
const SBU = {};
(() => {
  const S = SBU;
  S.P = 4;      // pixels per metre on the ground
  S.V = 3.5;    // pixels per metre of height
  S.N = 256;    // chunk size in pixels
  // The alpha byte carries a flag until the lighting pass; the screen always ends up opaque.
  S.F = { SOLID: 255, WINDOW: 254, WATER: 253, BULB: 251 };
  S.clamp = (v, a, b) => v < a ? a : v > b ? b : v;
  S.lerp = (a, b, t) => a + (b - a) * t;
  S.rgb = (r, g, b, a = 255) => ((a << 24) | (S.clamp(b, 0, 255) << 16) | (S.clamp(g, 0, 255) << 8) | S.clamp(r, 0, 255)) >>> 0;
  S.hex = (h, a = 255) => { const n = parseInt(h.slice(1), 16); return S.rgb(n >> 16, n >> 8 & 255, n & 255, a); };
  S.mul = (c, f) => S.rgb((c & 255) * f, (c >> 8 & 255) * f, (c >> 16 & 255) * f, c >>> 24);
  S.hash = (x, y = 0, s = 0) => {
    let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul(s | 0, 2147483647 ^ 0x5bd1e995);
    h = Math.imul(h ^ (h >>> 13), 1274126177); h ^= h >>> 16;
    return (h >>> 0) / 4294967296;
  };
  S.noise = (x, y, s = 0) => {
    const xi = Math.floor(x), yi = Math.floor(y); let u = x - xi, v = y - yi; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v);
    return S.lerp(S.lerp(S.hash(xi, yi, s), S.hash(xi + 1, yi, s), u), S.lerp(S.hash(xi, yi + 1, s), S.hash(xi + 1, yi + 1, s), u), v);
  };
  S.rng = seed => () => { seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  S.bytes = b64 => { const s = atob(b64), a = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) a[i] = s.charCodeAt(i); return a; };
  S.inPoly = (rs, x, y) => {
    let c = false;
    for (const r of rs) for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2)
      if (r[i + 1] > y !== r[j + 1] > y && x < (r[j] - r[i]) * (y - r[i + 1]) / (r[j + 1] - r[i + 1]) + r[i]) c = !c;
    return c;
  };
  S.segDist = (px, py, ax, ay, bx, by) => { const dx = bx - ax, dy = by - ay, t = S.clamp(((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy || 1), 0, 1); return Math.hypot(px - ax - dx * t, py - ay - dy * t); };
  S.polyDist = (rs, x, y) => { if (S.inPoly(rs, x, y)) return 0; let m = 1e9; for (const r of rs) for (let i = 0; i + 3 < r.length; i += 2) m = Math.min(m, S.segDist(x, y, r[i], r[i + 1], r[i + 2], r[i + 3])); return m; };

  // Scanline fill, even-odd, no anti-aliasing. cb(index, ix, iy) for an M x M buffer whose corner is at (ox, oy).
  const xs = [];
  S.fillPoly = (rs, ox, oy, M, cb) => {
    let y0 = 1e9, y1 = -1e9;
    for (const r of rs) for (let i = 1; i < r.length; i += 2) { if (r[i] < y0) y0 = r[i]; if (r[i] > y1) y1 = r[i]; }
    const a = Math.max(0, Math.ceil(y0 - oy - .5)), b = Math.min(M, Math.ceil(y1 - oy - .5));
    for (let iy = a; iy < b; iy++) {
      const yc = iy + oy + .5; xs.length = 0;
      for (const r of rs) for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2)
        if (r[i + 1] > yc !== r[j + 1] > yc) xs.push((r[j] - r[i]) * (yc - r[i + 1]) / (r[j + 1] - r[i + 1]) + r[i]);
      xs.sort((p, q) => p - q);
      for (let k = 0; k + 1 < xs.length; k += 2) {
        const e = Math.min(M, Math.ceil(xs[k + 1] - ox - .5));
        for (let ix = Math.max(0, Math.ceil(xs[k] - ox - .5)); ix < e; ix++) cb(iy * M + ix, ix, iy);
      }
    }
  };
  // Thick polyline. cb(index, along, across) with distances in pixels.
  S.stroke = (p, rad, ox, oy, M, cb) => {
    let run = 0; const r2 = rad * rad;
    for (let i = 0; i + 3 < p.length; i += 2) {
      const ax = p[i] - ox - .5, ay = p[i + 1] - oy - .5, bx = p[i + 2] - ox - .5, by = p[i + 3] - oy - .5, dx = bx - ax, dy = by - ay, L2 = dx * dx + dy * dy, L = Math.sqrt(L2);
      if (!L) continue;
      const x0 = Math.max(0, Math.ceil(Math.min(ax, bx) - rad)), x1 = Math.min(M - 1, Math.floor(Math.max(ax, bx) + rad)), y0 = Math.max(0, Math.ceil(Math.min(ay, by) - rad)), y1 = Math.min(M - 1, Math.floor(Math.max(ay, by) + rad));
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
        const t = ((x - ax) * dx + (y - ay) * dy) / L2, c = t < 0 ? 0 : t > 1 ? 1 : t, ex = x - ax - dx * c, ey = y - ay - dy * c;
        if (ex * ex + ey * ey <= r2) cb(y * M + x, run + t * L, ((x - ax) * dy - (y - ay) * dx) / L);
      }
      run += L;
    }
  };
})();
SBU.dir32 = a => ((Math.round(a / Math.PI * 16) % 32) + 32) % 32;
