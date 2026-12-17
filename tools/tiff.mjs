// Minimal reader for the uncompressed TIFFs that the USGS services return.
import fs from 'node:fs';
export function readTiff(file) {
  const b = fs.readFileSync(file), T = {};
  if (b.toString('latin1', 0, 2) !== 'II') throw new Error('expected little-endian TIFF');
  const o = b.readUInt32LE(4), n = b.readUInt16LE(o), sz = { 1: 1, 2: 1, 3: 2, 4: 4, 12: 8 };
  for (let i = 0; i < n; i++) {
    const e = o + 2 + i * 12, tag = b.readUInt16LE(e), ty = b.readUInt16LE(e + 2), c = b.readUInt32LE(e + 4);
    if (!sz[ty]) continue;
    const p = sz[ty] * c <= 4 ? e + 8 : b.readUInt32LE(e + 8);
    T[tag] = Array.from({ length: Math.min(c, 1e5) }, (_, k) => ty === 3 ? b.readUInt16LE(p + k * 2) : ty === 4 ? b.readUInt32LE(p + k * 4) : b[p + k]);
  }
  const g = (t, d) => T[t] ? T[t][0] : d;
  if (g(259, 1) !== 1) throw new Error('compressed TIFF: ' + g(259));
  const w = g(256), h = g(257), bits = g(258), spp = g(277, 1), bpp = bits / 8;
  const tw = g(322, w), th = g(322) ? g(323) : g(278, h), off = T[324] || T[273], planar = g(284, 1);
  if (planar !== 1) throw new Error('planar TIFF');
  const out = bits === 32 ? new Float32Array(w * h * spp) : new Uint8Array(w * h * spp);
  const across = Math.ceil(w / tw);
  off.forEach((p, i) => {
    const x0 = (i % across) * tw, y0 = Math.floor(i / across) * th;
    for (let y = 0; y < th && y0 + y < h; y++) for (let x = 0; x < tw && x0 + x < w; x++) for (let s = 0; s < spp; s++) {
      const q = p + ((y * tw + x) * spp + s) * bpp, d = ((y0 + y) * w + x0 + x) * spp + s;
      out[d] = bits === 32 ? b.readFloatLE(q) : b[q];
    }
  });
  return { w, h, spp, data: out };
}
