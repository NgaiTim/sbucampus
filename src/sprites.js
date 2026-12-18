// Every sprite is drawn in code. A sprite is { w, h, ax, ay, d:Uint32Array } with (ax, ay) the ground anchor.
(() => {
  const S = SBU, { rgb, hex, mul, hash, rng, F } = S;
  const make = (w, h, ax = w >> 1, ay = h - 1) => ({ w, h, ax, ay, d: new Uint32Array(w * h) });
  const dot = (s, x, y, c) => { x |= 0; y |= 0; if (x >= 0 && y >= 0 && x < s.w && y < s.h) s.d[y * s.w + x] = c; };
  const fromText = (rows, pal, ay) => { const s = make(rows[0].length, rows.length, rows[0].length >> 1, ay ?? rows.length - 1); rows.forEach((r, y) => [...r].forEach((ch, x) => { if (pal[ch]) dot(s, x, y, pal[ch]); })); return s; };

  const BP = { r: hex('#c21f2b'), k: hex('#1f1f26'), g: hex('#9aa0a6') };
  S.bikeSide = fromText(['...............', '...k.......kk..', '...rrrrrrrr....', '..kkk..r.rkkk..', '.k...kr.rk...k.', '.k...krrrk...k.', '.k...k...k...k.', '..kkk.....kkk..'], BP, 6);
  S.bikeFront = fromText(['.kkkkk.', '...r...', '...r...', '...k...', '...k...', '...k...', '...k...'], BP, 6);

  // ---- vehicles, built by stacking rotated slices
  function stack(len, wid, layers) {
    const out = [];
    for (let a = 0; a < 32; a++) {
      const th = a / 32 * Math.PI * 2, c = Math.cos(th), s = Math.sin(th), R = Math.ceil(Math.hypot(len, wid) / 2) + 1, H = layers.length, sp = make(R * 2 + 1, R * 2 + 1 + H, R, R + H);
      layers.forEach((f, z) => { for (let y = -R; y <= R; y++) for (let x = -R; x <= R; x++) { const u = x * c + y * s, v = -x * s + y * c; if (Math.abs(u) <= len / 2 && Math.abs(v) <= wid / 2) { const col = f(u / (len / 2), v / (wid / 2)); if (col) dot(sp, x + R, y + R + H - z, col); } } });
      out.push(sp);
    }
    return out;
  }
  const dark = hex('#1c1d24'), glass = hex('#4a6a82'), lampC = rgb(255, 240, 190, F.BULB), tail = rgb(210, 40, 36, F.BULB);
  const carLayers = col => { const B = hex(col), D = mul(B, .72), L = mul(B, 1.12); const low = u => u > .9 ? lampC : u < -.9 ? tail : D; return [(u, v) => Math.abs(Math.abs(u) - .62) < .2 ? dark : mul(D, .6), (u, v) => low(u), (u, v) => Math.abs(u) > .9 && Math.abs(v) > .4 ? low(u) : B, () => B, (u, v) => Math.abs(v) < .9 && u > -.78 && u < .42 ? glass : 0, (u, v) => Math.abs(v) < .84 && u > -.7 && u < .3 ? glass : 0, (u, v) => Math.abs(v) < .78 && u > -.6 && u < .2 ? L : 0]; };
  S.carColors = ['#d9dadc', '#2e3138', '#8e949b', '#a32a2a', '#2f4f7c', '#f0efe9', '#54585f', '#5c7a62'];
  S.cars = S.carColors.map(c => stack(17, 7.5, carLayers(c)));
  const busC = hex('#b01c22'), white = hex('#eceae4');
  S.bus = stack(44, 10, [() => dark, u => u > .96 ? lampC : u < -.96 ? tail : busC, () => busC, () => busC, () => white, ...Array(4).fill(u => Math.abs((u * 9) % 1) < .18 ? white : rgb(74, 106, 130, F.WINDOW)), () => white, (u, v) => Math.abs(v) < .9 ? (Math.abs(u - .3) < .1 && Math.abs(v) < .5 ? hex('#b8b6b0') : white) : busC]);

  // ---- trees
  const LEAF = {
    summer: [['#1f4a2c', '#2c6336', '#3f7f3f', '#5d9c4a'], ['#23502b', '#34703a', '#4c8b40', '#70a94e'], ['#1b4530', '#275a38', '#39763f', '#528f48']],
    fall: [['#6e2416', '#9a3518', '#c8541f', '#e27a2f'], ['#7a4312', '#a9661a', '#d59328', '#eebb46'], ['#5c1a1c', '#861f22', '#b22d2a', '#cf4c38'], ['#3d4c22', '#5d6c2a', '#86903a', '#adac4a'], ['#6b4a1a', '#927028', '#b99640', '#d4b65c']],
    spring: [['#356b32', '#4f8f3e', '#72ae4c', '#9bcb62'], ['#a65a78', '#cd7f9b', '#e6a7ba', '#f6cfd8'], ['#3c7436', '#5a9a44', '#80b954', '#aad46c']],
  };
  const PINE = ['#16352b', '#1f4a37', '#2c6144', '#3f7a52'], treeCache = new Map();
  S.tree = (hpx, seed, ever, season) => {
    const size = S.clamp(Math.round(hpx / 8), 2, 11), vr = hash(seed, 1) * 3 | 0, pals = season === 'winter' || ever ? [0] : LEAF[season]; let hue = hash(seed, 2) * pals.length | 0;
    if (season === 'spring' && hue === 1 && hash(seed, 3) > .35) hue = 2;
    const key = [size, vr, hue, ever, season].join(); let s = treeCache.get(key); if (s) return s;
    const R = rng(size * 100 + vr * 10 + hue), H = size * 8, r = Math.round(H * .3) + 2, w = r * 2 + 5, bark = hex('#4c3a2e'), barkL = hex('#6b5442'); s = make(w, H + 4, w >> 1, H + 1);
    const cx = w >> 1, tw = size > 6 ? 3 : 2;
    if (ever) {
      for (let y = 0; y < 5; y++) for (let x = 0; x < tw; x++) dot(s, cx + x - 1, H + 1 - y, bark);
      for (let y = 0; y < H - 4; y++) { const t = y / (H - 4), tier = (y % 9) / 9, half = (t * .75 + .06) * r * (.72 + tier * .4); for (let x = -half; x <= half; x++) { const k = hash(x + 50, y, vr); let tone = x < -half * .25 ? 2 : 1; if (k > .8) tone++; if (tier > .85 || x > half * .55) tone = 0; dot(s, cx + x, y + 1, season === 'winter' && tier < .25 && k > .35 ? hex('#e9eef2') : hex(PINE[tone])); } }
    } else if (season === 'winter') {
      const br = (x, y, a, l, th, deep) => { const gap = deep ? 5 : 6; for (let i = 0; i < l; i++) { x += Math.cos(a); y += Math.sin(a); for (let k = 0; k < (i < l * .6 ? th : 1); k++) dot(s, x + k, y, k ? barkL : bark); if (deep < 2 && i % gap === gap - 1 && (deep || i > l * .28)) br(x, y, a + ((i / gap | 0) % 2 ? 1 : -1) * (.5 + R() * .3), deep ? 5 : Math.min(r * 1.05, (l - i) * .7 + 3), 1, deep + 1); } };
      br(cx - 1, H + 2, -Math.PI / 2 + (R() - .5) * .08, H * .92, tw, 0);
    } else {
      const pal = LEAF[season][hue].map(x => hex(x)), cy = r * 1.05 + 1, ry = r * 1.05;
      for (let y = Math.round(cy); y < H + 2; y++) for (let x = 0; x < tw; x++) dot(s, cx + x - 1, y, x ? bark : barkL);
      const blobs = [[0, 0, .68]]; for (let i = 0; i < 9; i++) { const a = i / 9 * 6.283 + R(); blobs.push([Math.cos(a) * .58, Math.sin(a) * .55, .3 + R() * .16]); }
      for (let y = -r - 2; y <= r + 2; y++) for (let x = -r - 2; x <= r + 2; x++) {
        let best = -9; for (const [bx, by, br] of blobs) { const dx = x / r - bx, dy = y / ry - by, d = Math.sqrt(dx * dx + dy * dy) / br; if (d < 1) best = Math.max(best, (1 - d) * .55 - dx * .75 - dy * .95 - (bx + by) * .35); }
        if (best > -9) { const n = best + (hash(x >> 1, y >> 1, vr + size) - .5) * .55; dot(s, cx + x, cy + y, pal[n > .55 ? 3 : n > .18 ? 2 : n > -.28 ? 1 : 0]); }
      }
    }
    treeCache.set(key, s); return s;
  };

  // ---- street furniture
  const M = { k: hex('#2b2d33'), g: hex('#8d9299'), y: rgb(255, 236, 170, F.BULB), r: hex('#990000'), w: hex('#f1ede2'), b: hex('#7a5636'), d: hex('#54391f'), n: hex('#2c5aa0') };
  S.lamp = fromText(['.kkk.', '.yyy.', '.yyy.', '..k..', '..k..', '..k..', '..k..', '..k..', '..k..', '..k..', '..k..', '..k..', '..k..', '..k..', '..k..', '.kkk.'], M);
  S.lampBanner = fromText(['.kkk.....', '.yyy.....', '.yyy.....', '..kkkkk..', '..k.rrr..', '..k.rwr..', '..k.rwr..', '..k.rrr..', '..k.rrr..', '..k......', '..k......', '..k......', '..k......', '..k......', '..k......', '.kkk.....'], M); S.lampBanner.ax = 2;
  S.bench = fromText(['bbbbbbbb', 'dddddddd', 'bbbbbbbb', 'k......k'], M);
  S.stopSign = fromText(['rrrrrrr', 'rwwwwwr', 'rwrwrwr', 'rwwwwwr', 'rrrrrrr', '...g...', '...g...', '...g...', '...g...', '...g...', '...g...', '...g...', '...g...'], M);
  S.bikeRack = fromText(['nnnnnnnnnnnn', '.k..k..k..k.', 'kgkkgkkgkkgk', 'k.kk.kk.kk.k'], M);
  S.umbrella = fromText(['.......k.......', '.....RrrrR.....', '...RrrRrrRrrR..', '..RrrrRrrrRrrR.', '.RrrrrRrrrrRrrR', '.q.qrrqrrrqrrq.', '.......k.......', '.......k.......', '...uuuuuuuuu...', '..u...uuu...u..', '..u....u....u..'], { k: hex('#d8d4cc'), R: hex('#c93a40'), r: hex('#ee5d62'), q: hex('#a82c33'), u: hex('#b32026') });
  S.umbrellaPink = fromText(['.......k.......', '.....RrrrR.....', '...RrrRrrRrrR..', '..RrrrRrrrRrrR.', '.RrrrrRrrrrRrrR', '.q.qrrqrrrqrrq.', '.......k.......', '.......k.......', '...uuuuuuuuu...', '..u...uuu...u..', '..u....u....u..'], { k: hex('#d8d4cc'), R: hex('#d95577'), r: hex('#f285a0'), q: hex('#b23e5e'), u: hex('#b32026') });
  S.goal = fromText(['kkkkkkkkkkkkkkkk', 'kn.n.n.n.n.n.n.k', 'k.n.n.n.n.n.n.nk', 'kn.n.n.n.n.n.n.k', 'k.n.n.n.n.n.n.nk', 'kn.n.n.n.n.n.n.k', 'k.n.n.n.n.n.n.nk', 'k..............k'], { k: hex('#f4f4f0'), n: hex('#c9cbc6') });
  // Roth Regatta (spring): cardboard boats seen from behind and above, bow towards the camera. o rim, i deck, s hull side.
  {
    const HULL = ['...ooooooo...', '..oiiiiiiio..', '.oiiiiiiiiio.', '.oiiiiiiiiio.', 'oiiiiiiiiiiio', 'oiiiiiiiiiiio', 'oiiiiiiiiiiio', 'oiiiiiiiiiiio', 'oiiiiiiiiiiio', 'oiiiiiiiiiiio', 'oiiiiiiiiiiio', 'oiiiiiiiiiiio', 'oiiiiiiiiiiio', 'oiiiiiiiiiiio', '.oiiiiiiiiio.', '.oiiiiiiiiio.', '..oiiiiiiio..', '...oiiiiio...', '....ooooo....', '...sssssss...', '....sssss....'];
    const boat = (pal, stripes = [], side) => fromText(HULL.map((r, y) => stripes.includes(y) ? r.replace(/i/g, 't') : y >= 19 && side ? side[y - 19] : r), pal);
    S.boats = {
      card: boat({ o: hex('#8a6a3e'), i: hex('#c9a46a'), s: hex('#a8834e'), t: hex('#9aa0a6') }, [5, 11]),
      tape: boat({ o: hex('#6f7478'), i: hex('#c3c7ca'), s: hex('#9aa0a4'), t: hex('#d7dadc'), r: hex('#b3262c'), k: hex('#202226') }, [4, 8, 12], ['...rrkkkrr...', '....rkkkr....']),
      asme: boat({ o: hex('#b89a16'), i: hex('#e8cf3a'), s: hex('#d4b923'), t: hex('#7fb04a'), b: hex('#2a5fa8') }, [9], ['...bsbsbsb...', '....sssss....']),
      dragon: boat({ o: hex('#3f6f9a'), i: hex('#8fb6d8'), s: hex('#6f9cc4'), p: hex('#f08ab0') }, [], ['...spspsps...', '....spsps....']),
      wolf: boat({ o: hex('#7a0d12'), i: hex('#c0262e'), s: hex('#990000'), t: hex('#f4f4f0') }, [7, 13], ['...sssssss...', '....sssss....']),
    };
    S.dragonHead = fromText(['..bbb..', '.bbbbb.', '.bkbkb.', '.bbbbb.', '..bbp..', '..bb...', '..bb...', '...bb..', '...bb..', '..bb...', '..bb...'], { b: hex('#5d93c4'), k: hex('#1b2230'), p: hex('#f08ab0') });
    S.redFin = fromText(['rr.....', 'rrr....', '.rrr...', '.rRrr..', '..rRrr.', '..rrRrr', '...rrrr'], { r: hex('#c0392b'), R: hex('#8e2a20') });
    S.cardWall = fromText(['.ccccccccc.', 'ccttttttccc', 'cccccccccc.', 'cc.cccc.ccc', 'ccccccccccc', 'cccttttttcc', 'ccccccccccc', 'ccccccccccc'], { c: hex('#b8925a'), t: hex('#9aa0a6') });
    S.tent = fromText(['......rrrr......', '...rrrRrrRrrr...', '.rrRrrRrrRrrRrr.', 'rrrRrrRrrRrrRrrr', 'RRRRRRRRRRRRRRRR', 'wwwwwwwwwwwwwwww', 'w..............w', 'w..............w', 'w..............w', 'w..............w', 'w..............w', 'w..............w', 'w..............w'], { r: hex('#c8242c'), R: hex('#a01820'), w: hex('#e6e6e2') });
  }
  S.shrub = fromText(['..aab...', '.aabbab.', 'abbabbbc', 'bbabbbcc', '.bcccc..'], { a: hex('#7fa64a'), b: hex('#5c8a3c'), c: hex('#3c6430') });
  S.planter = fromText(['...r..r..r..r...', '..rrrrrrrrrrrr..', '...r..r..r..r...', '..rrrrrrrrrrrr..', '.ogrggrggrggrgg.', 'zggggogggggogggz', 'zmmmmmmmmmmmmmmz', '.zzzzzzzzzzzzzz.'], { r: hex('#c2403c'), g: hex('#4f8a3e'), o: hex('#f0962e'), z: hex('#b9bec4'), m: hex('#8f959c') });
  S.hallSign = fromText(['kkkkk', 'kwwkk', 'kkwwk', 'kwwkk', 'kkwwk', 'kwwkk', 'kkwwk', 'kwwkk', 'kkkkk', 'kkkkk', 'kkkkk'], M);
  // 3x5 capitals, one octal digit per row
  const FONT = { A: '25755', B: '65656', C: '34443', D: '65556', E: '74647', F: '74644', G: '34553', H: '55755', I: '72227', J: '11152', K: '55655', L: '44447', M: '57755', N: '65555', O: '25552', P: '65644', Q: '25563', R: '65655', S: '34216', T: '72222', U: '55557', V: '55552', W: '55775', X: '55255', Y: '55222', Z: '71247' };
  S.sign = (lines, fg, bg, tiles) => { // with tiles, each letter sits on its own block
    const n = Math.max(...lines.map(l => l.length)), s = make(n * 4 + 1, lines.length * 6 + 1), ink = hex(fg), back = hex(bg);
    if (!tiles) s.d.fill(back);
    lines.forEach((l, j) => [...l].forEach((ch, i) => {
      const g = FONT[ch], x0 = ((s.w - l.length * 4 - 1) >> 1) + i * 4, y0 = j * 6; if (!g) return;
      if (tiles) for (let y = 0; y < 7; y++) for (let x = 0; x < 5; x++) dot(s, x0 + x, y0 + y, back);
      for (let y = 0; y < 5; y++) for (let x = 0; x < 3; x++) if (+g[y] >> (2 - x) & 1) dot(s, x0 + 1 + x, y0 + 1 + y, ink);
    }));
    return s;
  };
  S.wolfie = fromText(['...o..o.....', '...ooooo....', '..ooyooooo..', '..oooooodd..', '..oooooo....', '.oooooooo...', 'oooodooodo..', 'oo.oooo.oo..', '...oooo.....', '..oodooo....', '..oo..oo....', '.ooo..ooo...', '.ssssssssss.', '.sttttttttS.', '.sttttttttS.', '.SSSSSSSSSS.'], { o: hex('#8a5a30'), d: hex('#5f3b20'), y: hex('#d8a860'), s: hex('#cfc9bc'), t: hex('#aaa294'), S: hex('#857e72') });
  S.abstract = fromText(['..rr....', '.rrrr...', 'rr..rr..', 'r....rr.', '....rrr.', '..rrrr..', '.rrr....', '.rr.....', '.rr.....', 'gggggg..'], M);
  S.torus = (() => { const s = make(31, 34, 15, 32), pal = ['#3e2a18', '#6b4524', '#9a6a34', '#c8964e', '#ecc985'].map(x => hex(x)); for (let y = 0; y < 34; y++) for (let x = 0; x < 31; x++) { const dx = x - 15, dy = (y - 14) * 1.05, r = Math.hypot(dx, dy), a = Math.atan2(dy, dx), tw = 3.6 + Math.sin(a * 3) * 1.5; if (Math.abs(r - 10) < tw) { const t = (r - 10) / tw, n = 2 + t * 1.4 * Math.sin(a * 3 + 1) - dy * .07 - dx * .04 + (((a * 9 + r) | 0) % 2 ? .3 : 0); dot(s, x, y, pal[S.clamp(Math.round(n), 0, 4)]); } else if (y > 28) dot(s, x, y, hex(y < 30 ? '#b8b1a4' : '#8c8578')); } for (let i = 0; i < s.d.length; i++) { const x = i % 31, y = i / 31 | 0; if (y > 28 && (x < 6 || x > 24)) s.d[i] = 0; } return s; })();
})();
