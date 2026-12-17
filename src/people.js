// Characters. A person is drawn from text templates, then dressed by stamping overlays on top.
// Letters: h hair, H hair shade, s skin, e eye, c top, d top shade, w trim, p bottoms, k shoes, b bag, t hat, T hat shade, g glasses, _ erase
(() => {
  const S = SBU, { hex, mul, hash } = S, W = 12;
  const HEAD = {
    down: ['', '', '....HHHH....', '...HhhhhH...', '...hhhhhh...', '...hssssh...', '...sesses...', '...ssssss...', '....ssss....'],
    up: ['', '', '....HHHH....', '...HhhhhH...', '...hhhhhh...', '...hhhhhh...', '...hhhhhh...', '...hhhhhh...', '....ssss....'],
    side: ['', '', '....HHHH....', '...HhhhhH...', '...hhhhhh...', '...hhhsss...', '...hhsses...', '...hsssss...', '....ssss....'],
  };
  const BODY = {
    down: ['...cccccc...', '..cccccccc..', '..sccccccs..', '...dddddd...'],
    up: ['...cccccc...', '..cccccccc..', '..sccccccs..', '...dddddd...'],
    side: ['....cccc....', '...ccccc....', '...cccsc....', '....dddd....'],
  };
  const BAG = { down: ['...b....b...', '...b....b...'], up: ['....bbbb....', '....bbbb....', '....bbbb....', '....bbbb....'], side: ['..bb........', '.bbb........', '.bbb........', '..bb........'] };
  const LEGS = {
    down: [['...pppppp...', '...pp..pp...', '...pp..pp...', '...kk..kk...'], ['...pppppp...', '...pp..pp...', '...kk..pp...', '.......kk...'], ['...pppppp...', '...pp..pp...', '...pp..kk...', '...kk.......']],
    side: [['....pppp....', '....pppp....', '....pppp....', '....kkkk....'], ['....pppp....', '...pppppp...', '...pp..pp...', '..kk...kk...'], ['....pppp....', '.....ppp....', '....pppp....', '....kkk.....']],
  };
  // Overlays: [first row, rows] for each direction.
  const HAIR = {
    short: {},
    buzz: {
      down: [2, ['____________', '....hhhh....', '...hssssh...']], up: [2, ['____________', '....hhhh....']], side: [2, ['____________', '....hhhh....', '...hhhsss...']],
    },
    long: {
      down: [4, ['..hhhhhhhh..', '..hh....hh..', '..h......h..', '..h......h..', '..hh....hh..', '..hh....hh..', '..h......h..']],
      up: [4, ['..hhhhhhhh..', '..hhhhhhhh..', '..hhhhhhhh..', '..hhhhhhhh..', '..hhhhhhhh..', '..hhhhhhhh..', '...HHHHHH...']],
      side: [4, ['..hh........', '..hhh.......', '..hhh.......', '..hhh.......', '..hhh.......', '..hhh.......', '..HH........']],
    },
    ponytail: {
      down: [5, ['..h.........', '..h.........']],
      up: [4, ['.....tt.....', '.....HH.....', '.....HH.....', '.....HH.....', '.....HH.....', '.....HH.....', '.....HH.....']],
      side: [4, ['..t.........', '.hh.........', '.hh.........', '.hh.........', '.hH.........', '..H.........']],
    },
    bun: { down: [0, ['.....hh.....', '....hhhh....']], up: [0, ['.....hh.....', '....hhhh....', '....HHHH....']], side: [0, ['...hh.......', '...hhh......']] },
    curly: {
      down: [1, ['....hHhh....', '...hhhhHh...', '..hHhhhhhh..', '..hhhhHhhh..', '..hh....hH..', '..H......h..']],
      up: [1, ['....hHhh....', '...hhhhHh...', '..hHhhhhhh..', '..hhhhHhhh..', '..hhHhhhhH..', '..Hhhhhhhh..', '...hhHhhh...']],
      side: [1, ['....hHhh....', '...hhhhHh...', '..hHhhhhhh..', '..hhhhHhh...', '..hhhH......', '..Hhh.......']],
    },
    bald: {
      down: [2, ['....ssss....', '...ssssss...', '...ssssss...', '...ssssss...']],
      up: [2, ['....ssss....', '...ssssss...', '...ssssss...', '...ssssss...', '...ssssss...', '...ssssss...']],
      side: [2, ['....ssss....', '...ssssss...', '...ssssss...', '...ssssss...', '...ssss.s...', '...ssssss...']],
    },
  };
  const E = '____________';
  const HAT = {
    none: {},
    cap: { down: [0, [E, E, '....tttt....', '...tttttt...', '..TTTTTTTT..']], up: [0, [E, E, '....tttt....', '...tttttt...', '...tttttt...']], side: [0, [E, E, '....tttt....', '...tttttt...', '...ttttTTTT.']] },
    beanie: { down: [0, [E, '.....tt.....', '....tttt....', '...tttttt...', '...TTTTTT...']], up: [0, [E, '.....tt.....', '....tttt....', '...tttttt...', '...TTTTTT...']], side: [0, [E, '.....tt.....', '....tttt....', '...tttttt...', '...TTTTTT...']] },
    hijab: {
      down: [0, [E, E, '....tttt....', '...tttttt...', '..tttttttt..', '..ttsssstt..', '..tt....tt..', '..tt....tt..', '..tttttttt..', '...TttttT...']],
      up: [0, [E, E, '....tttt....', '...tttttt...', '..tttttttt..', '..tttttttt..', '..tttttttt..', '..tttttttt..', '..tttttttt..', '...TTTTTT...']],
      side: [0, [E, E, '....tttt....', '...tttttt...', '..ttttttt...', '..tttt......', '..tttt......', '..tttt......', '..ttttttt...', '...TttttT...']],
    },
  };
  const GLASSES = { down: [6, ['...geggeg...']], side: [6, ['......geg...']] };
  const TOP = {
    plain: {},
    hoodie: { down: [9, ['....d..d....', '.....ww.....']], up: [9, ['....dddd....', '.....dd.....']], side: [9, ['....dd......']] },
    tee: { down: [10, ['..s......s..']], up: [10, ['..s......s..']], side: [10, ['......s.....']] },
    stripe: { down: [10, ['..wwwwwwww..']], up: [10, ['..wwwwwwww..']], side: [10, ['...wwwww....']] },
  };
  const OPT = S.LOOKS = {
    skin: ['#f6d7bd', '#eabf98', '#d39d70', '#b07a4e', '#85573a', '#5c3b28'],
    hair: ['#2a2023', '#4a3023', '#7a4e2c', '#c99a4e', '#8c2f24', '#8f8f98', '#3f6fb0', '#c45a92'],
    color: ['#990000', '#1f2430', '#f0ece0', '#2f5d8a', '#3f7d52', '#d9a02e', '#7a4f8f', '#d06a8c', '#6d737c'],
    bottoms: ['#2f3a55', '#23252d', '#6b6250', '#a08d6c', '#5a6f8f', '#7c2326', '#d8d4c8'],
    hairStyle: ['short', 'buzz', 'long', 'ponytail', 'bun', 'curly', 'bald'], hat: ['none', 'cap', 'beanie', 'hijab'], top: ['hoodie', 'tee', 'stripe', 'plain'], bottom: ['pants', 'shorts', 'skirt'],
  };
  S.defaultLook = { skin: '#eabf98', hair: '#2a2023', hairStyle: 'short', hat: 'none', hatColor: '#990000', top: 'hoodie', shirt: '#990000', bottom: 'pants', pants: '#2f3a55', pack: true, bag: '#1f2430', glasses: false, cape: '#990000' };

  const stamp = (grid, from, rows) => rows.forEach((r, j) => [...r].forEach((ch, i) => { if (ch !== '.') grid[from + j][i] = ch === '_' ? '.' : ch; }));
  const flip = s => { const q = { ...s, ax: s.w - 1 - s.ax, d: new Uint32Array(s.d.length) }; for (let y = 0; y < s.h; y++) for (let x = 0; x < s.w; x++) q.d[y * s.w + x] = s.d[y * s.w + s.w - 1 - x]; return q; };
  S.person = look => { // -> { down, up, left, right }, three walking frames each
    const o = { ...S.defaultLook, ...look }, c = hex(o.shirt), h = hex(o.hair), t = hex(o.hatColor), pale = parseInt(o.shirt.slice(3, 5), 16) > 200;
    const pal = { h, H: mul(h, .78), s: hex(o.skin), e: hex('#241c22'), c, d: mul(c, .76), w: hex(pale ? '#990000' : '#f4efe2'), p: hex(o.pants), k: hex('#1e1c22'), b: hex(o.bag), t, T: mul(t, .74), g: hex('#4a4c5c') };
    const out = {};
    for (const dir of ['down', 'up', 'side']) out[dir] = LEGS[dir === 'side' ? 'side' : 'down'].map(legs => {
      const g = [...HEAD[dir], ...BODY[dir], ...legs].map(r => [...(r || '.'.repeat(W))]), put = set => { if (set[dir]) stamp(g, ...set[dir]); };
      put(TOP[o.top]); if (o.pack) stamp(g, 9, BAG[dir]);
      if (o.bottom !== 'pants') for (const r of [g[14], g[15]]) r.forEach((ch, x) => { if (ch === 'p') r[x] = 's'; });
      if (o.bottom === 'shorts') stamp(g, 13, [dir === 'side' ? '....pppp....' : '...pppppp...']);
      if (o.bottom === 'skirt') stamp(g, 13, dir === 'side' ? ['...pppppp...', '...pppppp...'] : ['..pppppppp..', '..pppppppp..']);
      put(HAIR[o.hairStyle]); if (o.glasses) put(GLASSES); put(HAT[o.hat]);
      const s = { w: W, h: g.length, ax: W >> 1, ay: g.length - 1, d: new Uint32Array(W * g.length) };
      g.forEach((r, y) => r.forEach((ch, x) => { if (pal[ch]) s.d[y * W + x] = pal[ch]; })); return s;
    });
    out.right = out.side; out.left = out.side.map(flip); return out;
  };
  S.randomLook = (rnd = Math.random) => {
    const p = a => a[rnd() * a.length | 0];
    return { skin: p(OPT.skin), hair: p(rnd() < .85 ? OPT.hair.slice(0, 6) : OPT.hair), hairStyle: p(OPT.hairStyle), hat: rnd() < .72 ? 'none' : p(OPT.hat), hatColor: p(OPT.color), top: p(OPT.top), shirt: rnd() < .3 ? '#990000' : p(OPT.color), bottom: rnd() < .65 ? 'pants' : p(OPT.bottom), pants: p(OPT.bottoms), pack: rnd() < .7, bag: p(OPT.color), glasses: rnd() < .25, cape: p(OPT.color) };
  };
  S.randomPerson = i => { let k = 0; return S.person(S.randomLook(() => hash(i, k++, 5))); };
})();
