// Building facades. facade(b, u, v, len, H) returns a packed colour for a wall pixel:
// u = pixels along the wall, v = pixels above the ground. Styles are assigned in tools/overrides.mjs.
(() => {
  const S = SBU, { hash, mul, rgb, F } = S;
  const c = (r, g, b, a) => rgb(r, g, b, a);
  const GLASS = [c(58, 84, 108), c(48, 70, 94), c(74, 106, 130)], SKY = c(128, 166, 186);
  const NOBEL = [c(226, 224, 218), c(226, 224, 218), c(150, 156, 162), c(150, 156, 162), c(204, 178, 132), c(176, 48, 42), c(214, 122, 48), c(70, 104, 150)];
  const SIDING = [c(226, 218, 200), c(202, 206, 208), c(176, 190, 198), c(214, 200, 164), c(168, 178, 152), c(236, 234, 228), c(150, 120, 100)];
  const floorsOf = H => Math.max(1, Math.round(H / 12.6));
  // a window pixel: about half of them are lit after dark
  const win = (id, f, top, seed, p = .5) => { const on = hash(id, f, seed) < p; const g = top ? SKY : GLASS[hash(id, f, seed + 9) * 3 | 0]; return on ? (g & 0xffffff | F.WINDOW << 24) >>> 0 : g; };
  const brick = (base, u, v, seed) => v % 3 === 0 ? mul(base, .9) : hash(u >> 2, v / 3 | 0, seed) > .82 ? mul(base, 1.08) : base;

  // punched windows: bay width, window from/to across the bay, from/to as fractions of the storey
  function punched(u, v, len, H, bay, a, b, lo, hi) {
    const fl = floorsOf(H), fh = H / fl, f = Math.min(fl - 1, v / fh | 0), fv = v - f * fh, off = (len % bay) / 2, uu = u - off, id = Math.floor(uu / bay), bu = uu - id * bay;
    const bays = Math.floor(len / bay), ok = id >= 0 && id < bays && bu >= a && bu < b && fv >= lo * fh && fv < hi * fh;
    return { f, fl, fv, fh, id, bu, ok, top: fv >= hi * fh - 1.5, sill: id >= 0 && id < bays && bu >= a && bu < b && fv >= lo * fh - 1.2 && fv < lo * fh };
  }
  const T = {
    brick(b, u, v, L, H) { const w = punched(u, v, L, H, 13, 4, 9, .32, .78); return w.ok ? win(w.id, w.f, w.top, b.seed) : w.sill ? c(206, 196, 180) : brick(c(158, 82, 64), u, v, b.seed); },
    quad(b, u, v, L, H) { const w = punched(u, v, L, H, 16, 3, 12, .3, .76); if (w.ok) return w.bu >= 7 && w.bu < 8 ? c(210, 204, 192) : win(w.id, w.f, w.top, b.seed); return w.fv < 2 ? c(204, 198, 186) : brick(c(168, 100, 74), u, v, b.seed); },
    ironspot(b, u, v, L, H) { const w = punched(u, v, L, H, 11, 3, 8, .22, .84); if (v < 13) return w.ok ? win(w.id, 0, w.top, b.seed, .9) : c(206, 200, 188); return w.ok ? win(w.id, w.f, w.top, b.seed) : w.fv < 1 && w.f % 2 ? c(190, 184, 172) : brick(c(104, 66, 60), u, v, b.seed); },
    concrete(b, u, v, L, H) { const w = punched(u, v, L, H, 8, 3, 7, .16, .86); const base = c(190, 182, 168); if (v > H - 5) return mul(base, 1.08); return w.ok ? win(w.id >> 1, w.f, w.top, b.seed) : w.bu < 1 ? mul(base, .86) : w.fv < 1.5 ? mul(base, 1.1) : base; },
    brutalist(b, u, v, L, H) { const w = punched(u, v, L, H, 12, 1, 12, .42, .8); const base = c(162, 156, 146); return w.ok ? win(w.id, w.f, w.top, b.seed) : mul(base, (u % 5 < 1 ? .92 : 1) * (.95 + hash(u >> 1, v >> 2, b.seed) * .1)); },
    hospital(b, u, v, L, H) { const w = punched(u, v, L, H, 10, 1, 10, .38, .8); return w.ok ? win(w.id, w.f, w.top, b.seed, .8) : w.fv < 1 ? c(170, 166, 158) : c(204, 200, 190); },
    tower(b, u, v, L, H) { const w = punched(u, v, L, H, 8, 2, 7, .2, .8); return w.ok ? win(w.id, w.f, w.top, b.seed, .7) : w.bu < 1 ? c(98, 90, 84) : w.fv < 1.5 ? c(146, 138, 128) : c(122, 114, 106); },
    glass(b, u, v, L, H) { const w = punched(u, v, L, H, 7, 1, 7, .1, 1); if (!w.ok) return w.fv < w.fh * .1 ? c(206, 210, 212) : c(120, 138, 148); const g = win(w.id, w.f, (u + v) % 23 < 4, b.seed); return g; },
    modern(b, u, v, L, H) { const w = punched(u, v, L, H, 18, 4, 16, .16, .88); if (v > H - 4) return c(216, 212, 204); if (w.ok) return w.bu % 4 < 1 ? c(150, 158, 162) : win(w.id * 4 + (w.bu >> 2), w.f, w.top, b.seed, .65); return brick(c(172, 96, 76), u, v, b.seed); },
    cedar(b, u, v, L, H) { const w = punched(u, v, L, H, 20, 3, 12, .16, .86); if (w.ok) return w.bu % 5 < 1 ? c(90, 92, 94) : win(w.id, w.f, w.top, b.seed, .75); if (v < 13) return brick(c(150, 78, 62), u, v, b.seed); return v % 4 === 0 ? c(142, 86, 46) : c(182, 116, 66); },
    nobel(b, u, v, L, H) { const w = punched(u, v, L, H, 11, 3, 8, .26, .82); if (v < 13) return w.bu < 1 ? c(120, 126, 130) : win(w.id, 0, w.top, b.seed, .9); return w.ok ? win(w.id, w.f, w.top, b.seed) : NOBEL[hash(Math.floor((u + (v / 6 | 0) * 4) / 9), v / 6 | 0, b.seed) * 8 | 0]; },
    rec(b, u, v, L, H) { if (v < 14) return u % 8 < 1 ? c(60, 60, 64) : win(u >> 3, 0, v > 11, b.seed, .95); const k = hash(Math.floor(u / 46 + (v / 9 | 0) * .37), v / 9 | 0, b.seed); const base = v % 9 < 1 ? c(40, 40, 44) : k < .42 ? c(168, 28, 34) : k < .66 ? c(136, 138, 142) : k < .84 ? c(82, 84, 90) : c(48, 48, 54); return base; },
    wang(b, u, v, L, H) { const w = punched(u, v, L, H, 14, 5, 13, .12, .9); if (w.ok) return w.bu % 4 < 1 || w.fv % 5 < 1 ? c(188, 192, 186) : c(236, 238, 228, F.WINDOW); return brick(c(174, 74, 56), u, v, b.seed); },
    wangtower(b, u, v) { return u % 6 < 1 || v % 12 < 1 ? c(120, 60, 50) : c(238, 240, 232, F.WINDOW); },
    tan(b, u, v, L, H) { const w = punched(u, v, L, H, 14, 5, 10, .32, .8); return w.ok ? win(w.id, w.f, w.top, b.seed) : w.sill ? c(120, 92, 70) : v % 4 === 0 ? c(186, 160, 124) : c(202, 178, 142); },
    house(b, u, v, L, H) { const w = punched(u, v, L, H, 12, 4, 8, .34, .78); const s = SIDING[hash(b.seed) * 7 | 0]; return w.ok ? win(w.id, w.f, w.top, b.seed, .4) : w.sill ? c(244, 242, 236) : v % 3 === 0 ? mul(s, .92) : s; },
    shed(b, u, v) { return u % 4 < 1 ? c(136, 116, 96) : c(166, 144, 120); },
    metal(b, u, v, L, H) { return v > H - 3 ? c(120, 40, 40) : u % 4 < 1 ? c(160, 166, 170) : c(186, 192, 194); },
    garage(b, u, v, L, H) { const fl = Math.max(1, Math.round(H / 11)), fv = v % (H / fl); return u % 34 < 3 ? c(176, 170, 158) : fv < 5 ? c(200, 194, 182) : c(56, 54, 58, hash(u / 34 | 0, v / 11 | 0, b.seed) < .5 ? F.WINDOW : F.SOLID); },
    stands(b, u, v, L, H) { return v > H - 4 ? c(150, 24, 30) : u % 10 < 1 ? c(120, 122, 126) : c(206, 206, 204); },
    construction(b, u, v, L, H) { const fl = floorsOf(H), fv = v % (H / fl); if (fv < 2) return c(172, 166, 156); if (u % 16 < 2) return c(176, 92, 52); if (hash(u >> 4, v / 12.6 | 0, b.seed) < .35) return (u + v) % 4 < 1 ? c(236, 134, 40) : c(220, 112, 30); return c(62, 58, 58); },
    bridge(b, u, v, L, H) { return v > H - 3 || v < 15 ? c(176, 178, 176) : u % 6 < 1 ? c(130, 136, 140) : win(u / 6 | 0, 1, v > H - 6, b.seed, .9); },
    // --- matched to photos
    esd(b, u, v) { if (v % 8 < 1 || u % 7 < 1) return c(168, 170, 174); const k = hash(u / 7 | 0, v / 8 | 0, b.seed); return k < .8 ? c(34 + k * 14, 40 + k * 16, 52 + k * 20, F.WINDOW) : c(62, 74, 94); },
    fascia(b, u, v, L, H) { return v > H - 1 ? c(196, 188, 180) : v < H - 8 ? c(150, 140, 132) : u % 9 < 1 ? c(98, 84, 76) : c(138, 118, 106); },
    vestibule(b, u, v, L, H) { if (v > 8) return u < 1 || v > H - 1 ? c(150, 147, 144) : c(181, 177, 173); const q = u % 9; return q < 1 || v > 7 ? c(190, 191, 194) : q > 4 && q < 5 ? c(120, 124, 130) : c(40, 48, 60, F.WINDOW); },
    chavezbrick(b, u, v) { return v < 2 ? c(176, 172, 166) : brick(c(190, 114, 80), u, v, b.seed); },
    chavez(b, u, v, L, H) {
      const w = punched(u, v, L, H, 15, 3, 12, .2, .84), bay = w.id % 2 === 0, inBay = w.bu >= 2 && w.bu < 13; if (w.f === w.fl - 1 && w.fv < 1) return c(214, 212, 208);
      const top = w.f >= w.fl - 1, frame = c(232, 232, 230); if (w.ok && (bay || w.bu >= 5 && w.bu < 10)) return w.bu < 4 || w.bu >= 11 || w.bu >= 7 && w.bu < 8 || w.fv < .32 * w.fh && w.fv > .24 * w.fh ? frame : win(w.id, w.f, w.top, b.seed);
      if (bay && inBay && !top && w.f > 0) return c(214, 213, 210); return top ? (u % 12 < 1 || v % 6 < 1 ? c(176, 174, 176) : c(198, 195, 197)) : T.chavezbrick(b, u, v);
    },
    roth(b, u, v, L, H) { const w = punched(u, v, L, H, 22, 4, 18, .35, .8); if (v > H - 3) return c(120, 112, 100); if (w.f > 0 && w.ok) return w.bu % 5 < 1 ? c(52, 52, 56) : win(w.id * 3 + (w.bu / 5 | 0), w.f, w.top, b.seed, .7); return hash(u / 30 | 0, 1, b.seed) < .25 ? (u % 3 < 1 ? c(158, 138, 108) : c(182, 160, 128)) : brick(c(156, 118, 96), u, v, b.seed); },
    rothentry(b, u, v, L, H) { if (u < 7 || u > L - 5) return u % 3 < 1 ? c(158, 138, 108) : c(188, 166, 134); if (v > H - 2) return c(70, 66, 64); if (Math.abs(u - L * .62) < 5 && v < 11) return Math.abs(u - L * .62) < .6 ? c(90, 92, 96) : c(54, 66, 78, F.WINDOW); if (u < L * .46 && u > 9 && v > 8 && v < 17) { const row = v - 9; if (row % 3 < 2 && (u | 0) % 4) return row < 2 ? c(74, 168, 84) : row < 5 ? c(240, 240, 236) : c(236, 106, 44); } return u % 8 < 1 || v % 9 < 1 ? c(36, 36, 40) : c(48, 60, 70, F.WINDOW); },
    canopy() { return c(58, 54, 52); },
    // West Side Dining (photos): teal glass curtain walls with leaning grey mullions, white panel volumes, silver canopies
    wsd(b, u, v, L, H) { if (v > H - 2.5) return c(228, 230, 230); if (v < 2) return c(178, 176, 170); const sl = u + v * .22; if (sl % 11 < 1 || v % 10 < 1) return c(172, 178, 180); const k = hash(sl / 11 | 0, v / 10 | 0, b.seed); return hash(sl / 11 | 0, v / 10 | 0, b.seed + 5) < .4 ? c(58 + k * 20 | 0, 144 + k * 22 | 0, 130 + k * 18 | 0, F.WINDOW) : c(70 + k * 20 | 0, 158 + k * 20 | 0, 144 + k * 16 | 0); },
    wsdwhite(b, u, v, L, H) { if (v > H - 1.5) return c(240, 240, 238); return u % 16 < 1 ? c(204, 206, 206) : v % 14 < 1 ? c(214, 216, 216) : c(232, 233, 232); },
    wsdwest(b, u, v, L, H) { if (v > H - 9 && v < H - 3 && u % 44 > 8 && u % 44 < 38) return (u + v * .22) % 8 < 1 ? c(172, 178, 180) : c(70, 156, 142); return T.wsdwhite(b, u, v, L, H); },
    wsdcanopy(b, u, v) { return v < 1 ? c(150, 154, 156) : c(198, 202, 204); },
    // Seawolves Village (rendering): navy lap siding, white corner trim, fascia and window frames
    seawolves(b, u, v, L, H) {
      const white = c(238, 238, 234); if (u < 2 || u >= L - 2 || v > H - 2.5) return white; if (v < 2) return c(112, 116, 122);
      const w = punched(u, v, L, H, 14, 4, 10, .3, .76); if (w.ok) return win(w.id, w.f, w.top, b.seed, .55);
      if (w.id >= 0 && w.id < Math.floor(L / 14) && w.bu >= 3 && w.bu < 11 && w.fv >= .3 * w.fh - 1 && w.fv < .76 * w.fh + 1) return white;
      return v % 3 < 1 ? c(36, 48, 80) : c(46, 61, 99);
    },
    seawolvesmain(b, u, v, L, H) { const d = Math.abs(u - L / 2); if (d < 4 && v < 9.5) return d > 3 || v > 8.5 ? c(238, 238, 234) : c(172, 34, 42); return T.seawolves(b, u, v, L, H); },
    seawolvesstair(b, u, v, L, H) { const d = Math.abs(u - L / 2); if (u < 2 || u >= L - 2 || v > H - 3) return c(238, 238, 234); if (d < 4 && v < 10) return d > 3 || v > 9 ? c(238, 238, 234) : c(54, 68, 84, F.WINDOW); return v % 3 < 1 ? c(36, 48, 80) : c(46, 61, 99); },
    // Tabler residence hall (rendering): tan brick, cream band at every floor, cream parapet, recessed paired windows, glass stair slots
    tablerhall(b, u, v, L, H) {
      const cream = c(232, 222, 196); if (v > H - 3) return cream; if (v < 3) return c(176, 160, 134);
      const slot = (u + b.seed % 40) % 96; if (slot < 7) return slot < 1 || slot >= 6 ? cream : win(9000 + (u / 96 | 0), v / 6 | 0, v % 13 < 2, b.seed, .9);
      const w = punched(u, v, L, H, 16, 3, 13, .28, .82); if (w.fv < 1.3 && w.f > 0) return cream;
      if (w.ok) return w.bu >= 7.5 && w.bu < 8.5 ? c(90, 84, 78) : win(w.id, w.f, w.top, b.seed, .55);
      if (w.id >= 0 && w.id < Math.floor(L / 16) && w.bu >= 2 && w.bu < 14 && w.fv >= .28 * w.fh - 1 && w.fv < .82 * w.fh) return c(150, 130, 104);
      return brick(c(206, 182, 146), u, v, b.seed);
    },
    tablerglass(b, u, v, L, H) { if (v > H - 2.5) return c(92, 70, 52); if (v < 1.5) return c(150, 140, 128); if (u % 10 < 1 || v > 13 && v < 14.5) return c(96, 72, 54); if ((u / 10 | 0) % 5 === 2) return v % 3 < 1 ? c(150, 96, 58) : c(182, 122, 74); return c(66, 88, 104, F.WINDOW); },
    shelter() { return c(70, 74, 80); },
  };
  S.facade = (b, u, v, L, H) => (T[b.s] || T.brick)(b, u | 0, v, L, H);
  S.blank = { wsd: c(70, 156, 142), wsdwhite: c(232, 233, 232), wsdwest: c(232, 233, 232), wsdcanopy: c(198, 202, 204), seawolves: c(46, 61, 99), seawolvesmain: c(46, 61, 99), seawolvesstair: c(46, 61, 99), tablerhall: c(206, 182, 146), tablerglass: c(96, 72, 54), esd: c(48, 54, 66), fascia: c(128, 110, 100), vestibule: c(170, 166, 162), chavezbrick: c(190, 114, 80), chavez: c(190, 114, 80), roth: c(156, 118, 96), rothentry: c(186, 164, 132), canopy: c(58, 54, 52), brick: c(158, 82, 64), quad: c(168, 100, 74), ironspot: c(104, 66, 60), cedar: c(182, 116, 66), wang: c(174, 74, 56), modern: c(172, 96, 76), glass: c(150, 166, 174), tower: c(122, 114, 106), rec: c(82, 84, 90), tan: c(202, 178, 142), house: c(214, 206, 190), shed: c(166, 144, 120), metal: c(186, 192, 194), construction: c(172, 166, 156), nobel: c(200, 200, 198), wangtower: c(230, 230, 222) };
})();
