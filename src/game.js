// The running game: camera, compositing, lighting, people, traffic, input, quests and panels.
(() => {
  const S = SBU, W = S.W, { P, N, F, rgb, hex, hash, clamp } = S, $ = q => document.querySelector(q);
  const Q = new URLSearchParams(location.search); // ?x=&y=&hour=&season=&play=1 for testing (x, y in metres)
  const cv = $('#view'), ctx = cv.getContext('2d', { alpha: false });
  let vw = 480, vh = 270, zoom = 3, wide = false, img, fb, fd, light;
  function resize() {
    const d = window.devicePixelRatio || 1, w = innerWidth * d, h = innerHeight * d; zoom = Math.max(1, Math.round(Math.max(w / 560, h / 330)) - (wide ? 1 : 0)); // one step further out while flying
    vw = Math.ceil(w / zoom); vh = Math.ceil(h / zoom); cv.width = vw; cv.height = vh; cv.style.width = vw * zoom / d + 'px'; cv.style.height = vh * zoom / d + 'px';
    img = ctx.createImageData(vw, vh); fb = new Uint32Array(img.data.buffer); fd = new Uint16Array(vw * vh); light = new Uint8Array(vw * vh);
  }
  addEventListener('resize', resize); resize();

  // ---- state
  let save = {}; try { save = JSON.parse(localStorage.seawolf || '{}'); } catch { /* storage blocked: play without saving */ }
  const start = [1046, 1163]; // SAC Plaza, outside the Student Activities Center
  const me = { x: (+Q.get('x') || save.x || start[0]) * P, y: (+Q.get('y') || save.y || start[1]) * P, dir: 'down', step: 0, moving: false, bike: false, fly: false, alt: 0, land: null, vx: 0, vy: 0 };
  const game = S.game = { me, seen: new Set(save.seen || []), goal: null, route: null, hour: Q.has('hour') ? +Q.get('hour') : save.hour ?? 9.2, speed: 1, playing: false, grades: save.grades || [], klass: null, look: { ...S.defaultLook, ...save.look } };
  if (Q.get('season') || save.season) W.setSeason(Q.get('season') || save.season);
  const store = () => { try { localStorage.seawolf = JSON.stringify({ x: me.x / P, y: me.y / P, seen: [...game.seen], hour: game.hour, season: W.season, grades: game.grades, look: game.look }); } catch { /* ignore */ } };
  let hero = S.person(game.look);
  const crowd = Array.from({ length: 28 }, (_, i) => S.randomPerson(i));

  // ---- input
  const keys = new Set(); let pointer = null, sheetOpen = false;
  addEventListener('keydown', e => {
    if (e.target.matches('input')) { if (e.key === 'Escape') closeSheet(); return; }
    const k = e.key.toLowerCase(); if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (!game.playing) { if (k === 'enter' && !$('#start').disabled && e.target.id !== 'start') begin(); return; }
    if (k.startsWith('arrow')) e.preventDefault();
    if (k === 'escape') return closeSheet();
    if (!e.repeat) { const act = { m: 'map', j: 'passport', b: 'bike', c: 'klass', o: 'settings', e: 'use', f: 'fly', p: 'looks' }[k]; if (act) { e.preventDefault(); return ACT[act](); } }
    keys.add(k);
  });
  addEventListener('keyup', e => keys.delete(e.key.toLowerCase())); addEventListener('blur', () => { keys.clear(); pointer = null; });
  const aim = e => { const b = cv.getBoundingClientRect(); pointer = [(e.clientX - b.left) / b.width * vw, (e.clientY - b.top) / b.height * vh]; };
  cv.addEventListener('pointerdown', e => { if (game.playing && !sheetOpen) { aim(e); cv.setPointerCapture(e.pointerId); } });
  cv.addEventListener('pointermove', e => { if (pointer) aim(e); }); for (const t of ['pointerup', 'pointercancel']) cv.addEventListener(t, () => { pointer = null; });

  // ---- movement
  function move(dt) {
    let dx = 0, dy = 0, run = keys.has('shift');
    if (!sheetOpen) {
      dx = (keys.has('d') || keys.has('arrowright')) - (keys.has('a') || keys.has('arrowleft')); dy = (keys.has('s') || keys.has('arrowdown')) - (keys.has('w') || keys.has('arrowup'));
      if (pointer && !dx && !dy) { const px = pointer[0] - vw / 2, py = pointer[1] - vh / 2, l = Math.hypot(px, py); if (l > 8) { dx = px / l; dy = py / l; run = l > 80; } }
    }
    if (me.fly) return soar(dx, dy, run, dt);
    const l = Math.hypot(dx, dy); me.moving = l > 0; if (!l) { me.step = 0; return; } dx /= l; dy /= l;
    const grade = (W.elev(me.x + dx * 12, me.y + dy * 12) - W.elev(me.x - dx * 12, me.y - dy * 12)) / 6; // hills matter, Tabler residents know
    let v = (me.bike ? 15 : run ? 9.5 : 5.5) * P * clamp(1 - grade * (me.bike ? 2.6 : 1.5), .5, 1.4) * dt; me.dir = Math.abs(dx) > Math.abs(dy) * .9 ? (dx > 0 ? 'right' : 'left') : dy > 0 ? 'down' : 'up'; me.step += v;
    while (v > 0) { // one pixel at a time, sliding along walls
      const s = Math.min(1, v); v -= s; const nx = me.x + dx * s, ny = me.y + dy * s;
      if (!W.blocked(nx, ny)) { me.x = nx; me.y = ny; } else if (dx && !W.blocked(nx, me.y)) me.x = nx; else if (dy && !W.blocked(me.x, ny)) me.y = ny;
      else if (dx && !dy) { if (!W.blocked(nx, me.y - 1)) me.y -= 1; else if (!W.blocked(nx, me.y + 1)) me.y += 1; else break; } else if (dy && !dx) { if (!W.blocked(me.x - 1, ny)) me.x -= 1; else if (!W.blocked(me.x + 1, ny)) me.x += 1; else break; } else break;
    }
  }

  const CRUISE = 46; // how high the flier is drawn above their shadow, in pixels
  function soar(dx, dy, run, dt) {
    if (me.land) { // glide to the nearest open ground, then come down
      const x = me.land[0] - me.x, y = me.land[1] - me.y, d = Math.hypot(x, y), v = 45 * P * dt; me.moving = false; me.vx = me.vy = 0;
      if (d > v) { me.x += x / d * v; me.y += y / d * v; return; }
      [me.x, me.y] = me.land; me.alt -= 95 * dt; if (me.alt <= 0) { me.alt = 0; me.fly = false; me.land = null; } return;
    }
    me.alt += (CRUISE - me.alt) * Math.min(1, dt * 4); const l = Math.hypot(dx, dy), v = (run ? 60 : 30) * P, k = Math.min(1, dt * 5); me.moving = l > 0;
    me.vx += ((l ? dx / l : 0) * v - me.vx) * k; me.vy += ((l ? dy / l : 0) * v - me.vy) * k;
    me.x = clamp(me.x + me.vx * dt, 12, W.w - 12); me.y = clamp(me.y + me.vy * dt, 60, W.h - 12);
    if (l) me.dir = Math.abs(dx) > Math.abs(dy) * .9 ? (dx > 0 ? 'right' : 'left') : dy > 0 ? 'down' : 'up';
  }

  // ---- people and traffic on the OSM graphs
  const bucket = g => { const m = new Map(); for (let i = 0; i < g.X.length; i++) if (g.main[i]) { const k = (g.X[i] >> 8) + (g.Y[i] >> 8) * 1000; if (!m.has(k)) m.set(k, []); m.get(k).push(i); } return m; };
  const walkB = bucket(W.walk), driveB = bucket(W.drive), people = [], cars = [], rnd = Math.random;
  function pickNode(g, B, rMin, rMax) { const a = rnd() * 6.283, r = rMin + rnd() * (rMax - rMin), l = B.get(((me.x + Math.cos(a) * r) >> 8) + ((me.y + Math.sin(a) * r) >> 8) * 1000); return l ? l[rnd() * l.length | 0] : -1; }
  function nextEdge(g, from, at, ok) { const o = g.adj[at].filter(e => e[0] !== from && ok(e[2])); if (!o.length) return null; const hx = g.X[at] - g.X[from], hy = g.Y[at] - g.Y[from]; let best = null, bs = -9; for (const e of o) { const x = g.X[e[0]] - g.X[at], y = g.Y[e[0]] - g.Y[at], s = (x * hx + y * hy) / (Math.hypot(x, y) * Math.hypot(hx, hy) || 1) + rnd() * 1.7; if (s > bs) { bs = s; best = e; } } return best; }
  const foot = w => ['footway', 'cycleway', 'zebra', 'crossing', 'steps', 'path', 'deck'].includes(w.k), any = () => true;
  function advance(o, g, v, ok) { // returns false when it runs out of road
    while (v > 0) { const x = g.X[o.b] - o.x, y = g.Y[o.b] - o.y, d = Math.hypot(x, y); if (d > v) { o.dx = x / d; o.dy = y / d; o.x += o.dx * v; o.y += o.dy * v; return true; } o.x = g.X[o.b]; o.y = g.Y[o.b]; v -= d; const e = nextEdge(g, o.a, o.b, ok); if (!e) { if (ok === any) return false; [o.a, o.b] = [o.b, o.a]; return true; } o.a = o.b; o.b = e[0]; o.w = e[2]; } return true;
  }
  function traffic(dt) {
    const h = game.hour, busy = h > 8 && h < 18 ? 1 : h > 6.5 && h < 22 ? .55 : .15, span = Math.max(vw, vh) * .75;
    for (let k = 0; k < 3 && people.length < 64 * busy; k++) { const i = pickNode(W.walk, walkB, people.length < 25 ? 40 : span, span + 200); if (i < 0) break; const e = W.walk.adj[i].find(e => foot(e[2])); if (e) people.push({ a: i, b: e[0], w: e[2], x: W.walk.X[i], y: W.walk.Y[i], dx: 0, dy: 1, s: crowd[rnd() * crowd.length | 0], v: 2 + rnd() * 1.6, step: rnd() * 20, off: rnd() * 8 - 4 }); }
    for (let i = people.length; i--;) { const p = people[i]; if (Math.abs(p.x - me.x) > span + 420 || Math.abs(p.y - me.y) > span + 420) { people.splice(i, 1); continue; } p.step += p.v * P * dt; advance(p, W.walk, p.v * P * dt, foot); }
    if (cars.length < 15 * busy + 1) { const i = pickNode(W.drive, driveB, span + 60, span + 500); if (i >= 0 && W.drive.adj[i].length) { const e = W.drive.adj[i][rnd() * W.drive.adj[i].length | 0], bus = rnd() < .16; cars.push({ a: i, b: e[0], w: e[2], x: W.drive.X[i], y: W.drive.Y[i], dx: 1, dy: 0, s: bus ? S.bus : S.cars[rnd() * 8 | 0], bus, v: 0, off: 0, ang: null }); } }
    for (let i = cars.length; i--;) {
      const c = cars[i]; if (Math.abs(c.x - me.x) > span + 700 || Math.abs(c.y - me.y) > span + 700) { cars.splice(i, 1); continue; }
      const fast = c.w.w > 33 && c.w.o ? 19 : c.w.k === 'road' ? 11 : 8; let want = fast; // brake for anyone in front
      const see = (x, y, r) => { const ux = x - c.px, uy = y - c.py, f = ux * c.dx + uy * c.dy; return f > 0 && f < r && Math.abs(-ux * c.dy + uy * c.dx) < 9; };
      if (c.px) { if (!me.fly && see(me.x, me.y, 52)) want = 0; else for (const o of cars) if (o !== c && o.px && o.dx * c.dx + o.dy * c.dy > .3 && see(o.px, o.py, 44 + (c.bus ? 16 : 0))) { want = Math.min(want, o.v * .7); } for (const p of people) if (want && p.w.k === 'crossing' && see(p.x, p.y, 44)) want = 0; }
      c.v += clamp(want - c.v, -22 * dt, 6 * dt); if (!advance(c, W.drive, c.v * P * dt, any)) { cars.splice(i, 1); continue; }
      const off = c.w.o ? 0 : c.w.w * .24; c.off += (off - c.off) * Math.min(1, dt * 3); c.px = c.x - c.dy * c.off; c.py = c.y + c.dx * c.off;
      const t = Math.atan2(c.dy, c.dx); if (c.ang === null) c.ang = t; let d = t - c.ang; d = Math.atan2(Math.sin(d), Math.cos(d)); c.ang += d * Math.min(1, dt * 7);
    }
  }

  // ---- drawing
  let cx = 0, cy = 0, hole = 0, time = 0;
  function blit(s, x, y, lift = 0, ghost = false) { // world position of the feet; tested against the depth buffer
    const d = Math.round(y), l = Math.round(x) - s.ax - cx, t = d - s.ay - cy - lift; if (l >= vw || t >= vh || l + s.w < 0 || t + s.h < 0) return;
    for (let j = 0, k = 0; j < s.h; j++) { const Y = t + j; if (Y < 0 || Y >= vh) { k += s.w; continue; } for (let i = 0; i < s.w; i++, k++) { const c = s.d[k], X = l + i; if (!c || X < 0 || X >= vw) continue; const q = Y * vw + X; if (ghost || d >= fd[q]) { fb[q] = c; if (!ghost) fd[q] = d; } } }
  }
  const dot = (x, y, c, d) => { x = Math.round(x) - cx; y = Math.round(y) - cy; if (x < 0 || y < 0 || x >= vw || y >= vh) return; const q = y * vw + x; if (d === undefined || d >= fd[q]) fb[q] = c; };
  function shadowDot(x, y, w) { for (let j = -1; j <= 1; j++) for (let i = -w; i <= w; i++) if (i * i / (w * w) + j * j / 2 <= 1) { const X = Math.round(x) + i - cx, Y = Math.round(y) + j - cy; if (X < 0 || Y < 0 || X >= vw || Y >= vh) continue; const q = Y * vw + X; if (fd[q] <= y) fb[q] = S.mul(fb[q], .72); } }
  // hour -> ambient colour
  const SKY = [[0, .3, .34, .56], [5, .32, .36, .58], [6.3, .82, .66, .68], [7.5, 1, .94, .86], [10, 1, 1, 1], [16, 1, 1, 1], [17.6, 1.02, .86, .7], [18.8, .74, .56, .66], [20, .4, .4, .62], [24, .3, .34, .56]];
  const sky = h => { let i = 0; while (i < SKY.length - 2 && SKY[i + 1][0] <= h) i++; const a = SKY[i], b = SKY[i + 1], t = (h - a[0]) / (b[0] - a[0]); return [1, 2, 3].map(k => S.lerp(a[k], b[k], t)); };
  const glowMask = (() => { const r = 46, g = new Uint8Array((2 * r + 1) ** 2); for (let y = -r; y <= r; y++) for (let x = -r; x <= r; x++) { const d = Math.hypot(x, y * 1.35) / r; g[(y + r) * (2 * r + 1) + x + r] = d < 1 ? [235, 170, 110, 55][Math.min(3, d * 4 + (hash(x, y, 3) - .5) * .5 | 0)] || 0 : 0; } return { r, g }; })();
  const glow = (x, y) => { const { r, g } = glowMask, w = 2 * r + 1, X = Math.round(x) - cx - r, Y = Math.round(y) - cy - r; if (X >= vw || Y >= vh || X + w < 0 || Y + w < 0) return; for (let j = Math.max(0, -Y); j < w && Y + j < vh; j++) for (let i = Math.max(0, -X); i < w && X + i < vw; i++) { const v = g[j * w + i], q = (Y + j) * vw + X + i; if (v > light[q]) light[q] = v; } };
  const CHEV = hex('#ffd35c'), CHEV2 = hex('#990000');

  function walker() {
    shadowDot(me.x, me.y, me.bike ? 6 : 4); const fr = me.moving && !me.bike ? [0, 1, 0, 2][(me.step / 8 | 0) % 4] : 0;
    if (!me.bike) return blit(hero[me.dir][fr], me.x, me.y);
    const side = me.dir === 'left' || me.dir === 'right', b = side ? S.bikeSide : S.bikeFront;
    if (me.dir === 'up') { blit(b, me.x, me.y); blit(hero.up[0], me.x, me.y, 3); } else { blit(hero[me.dir][me.moving ? (me.step / 14 & 1) + 1 : 0], me.x, me.y, 4); blit(b, me.x, me.y); }
  }
  function flier() { // drawn above everything, with a cape streaming behind
    const a = Math.round(me.alt), speed = Math.hypot(me.vx, me.vy), v = speed / (60 * P), x = Math.round(me.x), y = Math.round(me.y) - a + Math.round(Math.sin(time * 3) * 1.5), back = me.dir === 'up';
    for (let j = -2; j <= 2; j++) for (let i = -6; i <= 6; i++) if (i * i / 36 + j * j / 5 <= 1) { const X = x + i - cx, Y = Math.round(me.y) + j - cy; if (X >= 0 && Y >= 0 && X < vw && Y < vh) { const q = Y * vw + X; fb[q] = S.mul(fb[q], .62); } }
    const going = v > .02, ux = going ? -me.vx / speed : 0, uy = going ? -me.vy / speed : 1, main = hex(game.look.cape), dim = S.mul(main, .72), flat = Math.abs(ux) > .7;
    const cape = () => {
      const len = 10 + v * 12; for (let k = 0; k < len; k += .5) {
        const t = k / len, hw = 2.4 + t * 2.4, wave = Math.sin(time * 11 - k * .55) * t * 2.2, bx = x + ux * k - uy * wave, by = y - 8 + uy * k * (back ? 1 : .8) + ux * wave + (flat ? t * 4 * (1 - v) : 0);
        for (let q = -hw; q <= hw; q += .5) dot(bx + (flat ? 0 : q), by + (flat ? q : 0), q > hw * .3 ? dim : main);
      }
    };
    const s = hero[me.dir][me.moving ? 1 : 0], ink = hex('#14121c'); // a dark rim keeps the flier readable over busy roofs
    for (const [ox, oy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) for (let j = 0; j < s.h; j++) for (let i = 0; i < s.w; i++) if (s.d[j * s.w + i]) dot(x - s.ax + i + ox, y - s.ay + j + oy, ink);
    if (!back) cape(); blit(s, x, y, 0, true); if (back) cape();
  }

  // Roth Regatta, spring daytime only (positions come from regatta.js)
  const upper = new Map(); // rowers, cut off at the waist to sit in a boat, by seed
  const torso = k => { let t = upper.get(k); if (!t) { const s = S.randomPerson(k).up[0], h = Math.min(s.h, 10); upper.set(k, t = { w: s.w, h, ax: s.ax, ay: h - 1, d: s.d.subarray(0, s.w * h) }); } return t; };
  function regatta() {
    const R = S.regatta, bn = R.banner, WAKE = hex('#e8f2f4'), SHAFT = hex('#6b4a2c'), BLADE = hex('#f0c419'), POLE = hex('#3a3b40'), ROPE = hex('#e8e4dc');
    for (const t of R.tents()) blit(S.tent, t.x, t.y);
    for (const c of R.crowd()) { if (Math.abs(c.x - me.x) > vw || Math.abs(c.y - me.y) > vh) continue; const cheer = Math.sin(time * 6 + c.k * 1.7) > .55 ? 1 : 0; shadowDot(c.x, c.y, 4); blit(c.s[c.dir][0], c.x, c.y, cheer); }
    for (const b of R.boats(time)) {
      if (b.moving) for (let k = 0; k < 9; k++) { const w = (time * 3 + hash(k, b.seed)) % 1; dot(b.x + (hash(k, b.seed, 2) - .5) * 12 * (1 + w), b.y + 2 + w * 14 + (k & 1) * 2, WAKE, b.y + 2 + w * 14); }
      // everything aboard is drawn at the boat's own depth and lifted into place, so the hull does not hide it
      const d = b.y + 1;
      blit(S.boats[b.kind], b.x, b.y);
      if (b.kind === 'card') blit(S.cardWall, b.x, d, 15);
      if (b.kind === 'dragon') blit(S.dragonHead, b.x - 1, d, 17);
      if (b.kind === 'asme') blit(S.redFin, b.x + 3, d, 3);
      for (let j = b.crew - 1; j >= 0; j--) {
        const up = 7 + j * 6, ph = Math.sin(time * (b.moving ? 5 : 1.5) + j * 2.1 + b.seed), side = (j + (ph > 0 ? 0 : 1)) % 2 ? 1 : -1, sy = b.y - up;
        blit(torso(b.seed + j), b.x, d, up);
        for (let q = 0; q < 6; q++) dot(b.x + side * (3 + q), sy - 6 + q * (1.4 + ph * .6), SHAFT, d);
        for (let q = 0; q < 3; q++) dot(b.x + side * (8 + (q & 1)), sy + 1 + ph * 3 + (q >> 1), BLADE, d);
      }
    }
    for (const px of [bn.l, bn.r]) for (let h = 0; h < bn.pole; h++) dot(px, bn.y - h, POLE, bn.y);
    const bl = bn.x - bn.s.ax, br = bl + bn.s.w;
    for (const [a, b2] of [[bn.l, bl], [br, bn.r]]) for (let x = Math.min(a, b2); x <= Math.max(a, b2); x++) { const t = (x - a) / (b2 - a), sag = Math.sin(t * Math.PI) * 3; dot(x, bn.y - S.lerp(bn.pole - 1, bn.up + bn.s.h - 1, t) + sag, ROPE, bn.y); }
    blit(bn.s, bn.x, bn.y, bn.up);
  }

  function render() {
    cx = Math.round(me.x) - (vw >> 1); cy = Math.round(me.y - me.alt * .6) - 8 - (vh >> 1); cx = clamp(cx, 0, W.w - vw); cy = clamp(cy, 0, W.h - vh);
    // 1. static world: copy colour + depth row by row
    for (let j = Math.floor(cy / N); j * N < cy + vh; j++) for (let i = Math.floor(cx / N); i * N < cx + vw; i++) {
      const c = W.chunk(i, j), x0 = Math.max(0, i * N - cx), x1 = Math.min(vw, i * N + N - cx); for (let y = Math.max(0, j * N - cy), y1 = Math.min(vh, j * N + N - cy); y < y1; y++) { const s = (y + cy - j * N) * N + x0 + cx - i * N, d = y * vw + x0; fb.set(c.comp.subarray(s, s + x1 - x0), d); fd.set(c.depth.subarray(s, s + x1 - x0), d); }
    }
    // 2. if something stands between us and the player, open a dithered hole in it
    const mx = Math.round(me.x) - cx, my = Math.round(me.y) - cy; let hid = 0; for (let y = -12; y <= 0; y += 3) for (let x = -3; x <= 3; x += 3) { const q = (my + y) * vw + mx + x; if (fd[q] > me.y) hid++; }
    hole += ((hid > 5 && !me.fly ? 30 : 0) - hole) * .16; const hr = hole | 0;
    if (hr > 3) for (let y = -hr; y <= hr; y++) for (let x = -hr; x <= hr; x++) { const X = mx + x, Y = my - 7 + y, d = Math.hypot(x, y); if (d > hr || X < 0 || Y < 0 || X >= vw || Y >= vh) continue; const q = Y * vw + X; if (fd[q] <= me.y || d > hr - 7 && (X + Y & 1)) continue; const wx = X + cx, wy = Y + cy, c = W.chunk(wx / N | 0, wy / N | 0); fb[q] = c.ground[(wy & N - 1) * N + (wx & N - 1)]; fd[q] = 0; }
    // 3. route markers, then everything that moves
    if (game.route) { let run = -(time * 14 % 16); const p = game.route.p; for (let i = 1; i < p.length; i++) { const [ax, ay] = p[i - 1], [bx, by] = p[i], L = Math.hypot(bx - ax, by - ay); if (!L) continue; const ux = (bx - ax) / L, uy = (by - ay) / L; for (let t = -run; t < L; t += 16) { if (t < 0) continue; const x = ax + ux * t, y = ay + uy * t; if (x < cx - 5 || y < cy - 5 || x > cx + vw + 5 || y > cy + vh + 5 || Math.hypot(x - me.x, y - me.y) < 12) continue; for (let k = 0; k < 3; k++) for (const s of [-1, 1]) { const X = x - ux * k - uy * k * s, Y = y - uy * k + ux * k * s; dot(X, Y + 1, CHEV2, 0); dot(X, Y, CHEV, 0); } } run = (run + L) % 16; if (run > 0) run -= 16; } }
    for (const f of W.fountains) { if (Math.abs(f.x - me.x) > vw || Math.abs(f.y - me.y) > vh) continue; for (let k = 0; k < f.r * 5; k++) { const t = (time * .9 + hash(k, 1)) % 1, a = k * 2.399, r = t * f.r * .62, z = Math.sin(t * Math.PI) * f.r * 1.15; dot(f.x + Math.cos(a) * r, f.y + Math.sin(a) * r * .7 - z, k % 3 ? hex('#dff1f7') : hex('#a7d3e4'), f.y + Math.sin(a) * r * .7); } }
    for (const c of cars) if (c.px) blit(c.s[S.dir32(c.ang)], c.px, c.py + 4);
    for (const p of people) { const x = p.x - p.dy * p.off, y = p.y + p.dx * p.off, d = Math.abs(p.dx) > Math.abs(p.dy) ? (p.dx > 0 ? 'right' : 'left') : p.dy > 0 ? 'down' : 'up'; shadowDot(x, y, 4); blit(p.s[d][[0, 1, 0, 2][(p.step / 7 | 0) % 4]], x, y); }
    if (S.regatta && S.regatta.on(W.season, game.hour) && S.regatta.near(me.x, me.y)) regatta();
    if (me.fly) flier(); else walker();
    if (game.goal) { const b = Math.sin(time * 5) * 2 | 0; for (let y = 0; y < 8; y++) for (let x = -7 + y; x <= 7 - y; x++) dot(game.goal.x + x, game.goal.y - 20 + y + b, y < 1 || Math.abs(x) > 6 - y ? CHEV2 : CHEV); }
    // 4. seasonal drift
    if (W.season !== 'summer') { const snow = W.season === 'winter', n = snow ? 130 : 22; for (let k = 0; k < n; k++) { const sp = snow ? 16 : 12, x = ((hash(k, 5) * vw + Math.sin(time * .8 + k) * 9 + time * 7 - cx) % vw + vw) % vw | 0, y = ((hash(k, 6) * vh + time * sp * (1 + hash(k, 7)) - cy) % vh + vh) % vh | 0; fb[y * vw + x] = snow ? hex('#ffffff') : W.season === 'fall' ? hex(['#c8541f', '#e6a93a', '#9a2d22'][k % 3]) : hex('#f6cfd8'); } }
    // 5. light
    const [ar, ag, ab] = sky(game.hour), night = clamp((.86 - ag) * 2.6, 0, 1); light.fill(0);
    if (night > .12) { for (const [x, y] of W.lamps) glow(x, y - 2); for (const c of cars) if (c.px) glow(c.px + c.dx * 26, c.py + c.dy * 26); for (const s of W.stops) glow(s.x, s.y); }
    const shim = time * 2.2;
    for (let i = 0, n = vw * vh; i < n; i++) {
      const c = fb[i], a = c >>> 24; let r = c & 255, g = c >> 8 & 255, b = c >> 16 & 255;
      if (a === F.WATER) { const x = i % vw + cx, y = (i / vw | 0) + cy; if (hash((x + (shim * 3 | 0)) >> 2, y, (shim + hash(x >> 3, y) * 4) | 0) > .965) { r += 60; g += 56; b += 46; } }
      if (night > 0 && (a === F.WINDOW || a === F.BULB)) { r = r + (255 - r) * night; g = g + (206 - g) * night; b = b + (112 - b) * night; } else { const l = light[i] / 255 * night; r *= ar + (1.06 - ar) * l; g *= ag + (.92 - ag) * l; b *= ab + (.66 - ab) * l * .8; }
      fb[i] = 0xff000000 | (b > 255 ? 255 : b) << 16 | (g > 255 ? 255 : g) << 8 | (r > 255 ? 255 : r);
    }
    ctx.putImageData(img, 0, 0);
  }

  // ---- interface
  let toastT; const toast = (a, b = '') => { const t = $('#toast'); t.textContent = ''; const h = document.createElement('b'); h.textContent = a; t.append(h, b); t.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('on'), 3600); };
  const sheet = (title, wide) => { pointer = null; keys.clear(); sheetOpen = true; $('#sheet').hidden = false; $('#sheet').classList.toggle('wide', !!wide); $('#sheet h2').textContent = title; $('#body').textContent = ''; $('#body').style.overflow = wide ? 'hidden' : ''; $('#sheet').dataset.t = title; return $('#body'); };
  const closeSheet = () => { sheetOpen = false; $('#sheet').hidden = true; $('#sheet').dataset.t = ''; document.activeElement?.blur(); }; $('#close').onclick = closeSheet;
  const toggle = (title, wide, fn) => { if ($('#sheet').dataset.t === title) return closeSheet(); fn(sheet(title, wide)); };
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
  const row = (tag, title, small, on) => { const r = el(tag, 'row', title); if (small) r.append(el('small', '', small)); if (on) r.onclick = on; return r; };
  const fmt = h => { h = (h % 24 + 24) % 24; const m = Math.floor(h % 1 * 60), H = Math.floor(h); return `${H % 12 || 12}:${String(m).padStart(2, '0')} ${H < 12 ? 'AM' : 'PM'}`; };

  game.setGoal = p => { const [x, y] = W.free(p.x, p.y); game.goal = { n: p.n, x, y, bx: p.x, by: p.y }; game.route = W.route(me.x, me.y, x, y); if (!game.klass && game.route) toast(p.n, `${Math.round(game.route.len)} m on foot. Follow the arrows.`); };
  const clearGoal = () => { game.goal = game.route = null; };

  // Class dash: which subject meets where is invented; the buildings are real.
  const COURSES = [['CSE 114', 'Intro to Object-Oriented Programming', 'New Computer Science'], ['CHE 131', 'General Chemistry', 'Jacob K. Javits Lecture Center'], ['MAT 125', 'Calculus A', 'Math Tower'], ['PHY 131', 'Classical Physics', 'Physics'], ['WRT 102', 'Intermediate Writing', 'Humanities'], ['ECO 108', 'Introduction to Economics', 'Frey Hall'], ['MUS 101', 'Introduction to Music', 'Staller Center for the Arts'], ['GEO 102', 'The Earth', 'Earth & Space Sciences'], ['PSY 103', 'Introduction to Psychology', 'Psychology A'], ['BUS 115', 'Introduction to Business', 'Harriman Hall'], ['POL 102', 'American Government', 'Social and Behavioral Sciences'], ['ESE 123', 'Electronic Design', 'Light Engineering'], ['BIO 202', 'Molecular and Cellular Biology', 'Life Sciences']];
  function startClass() {
    const far = COURSES.map(c => ({ c, b: W.named.get(c[2]) })).filter(o => o.b && S.polyDist(o.b.r, me.x, me.y) > 110 * P), o = far[rnd() * far.length | 0]; if (!o) return;
    const b = o.b; game.klass = { code: o.c[0], title: o.c[1], b, left: 0 }; game.setGoal({ n: b.n, x: (b.bb[0] + b.bb[2]) / 2, y: b.bb[3] + 10 }); game.klass.left = game.klass.total = Math.max(25, Math.round((game.route ? game.route.len : 500) / 7.2)); closeSheet(); $('#toast').classList.remove('on'); $('#task').hidden = false;
  }
  function endClass(ok) {
    const k = game.klass, r = k.left / k.total, g = ok ? (r > .4 ? 'A' : r > .25 ? 'A-' : r > .12 ? 'B+' : 'B') : 'F'; game.klass = null; clearGoal(); game.grades.push(g); $('#task').hidden = true;
    const gp = { A: 4, 'A-': 3.67, 'B+': 3.33, B: 3, F: 0 }, gpa = game.grades.reduce((s, x) => s + gp[x], 0) / game.grades.length; toast(ok ? `${k.code}: on time. ${g}` : `${k.code}: you missed it. F`, `GPA ${gpa.toFixed(2)} after ${game.grades.length} class${game.grades.length > 1 ? 'es' : ''}.`); store();
  }
  let near = null;
  const ACT = {
    map: () => toggle('Campus map', true, b => S.atlas(b, game)),
    fly: () => {
      if (me.fly && !me.land) { me.land = W.free(me.x, me.y); wide = false; } else { me.land = null; if (me.bike) ACT.bike(); me.fly = wide = true; }
      resize(); $('[data-do=fly]').classList.toggle('on', wide);
    },
    looks: () => toggle('Character', false, looksPanel),
    bike: () => { if (me.fly) return; me.bike = !me.bike; $('[data-do=bike]').classList.toggle('on', me.bike); },
    passport: () => toggle('Passport', false, b => { b.append(el('p', '', `${game.seen.size} of ${W.landmarks.length} places visited. Pick one to get directions.`)); const g = el('div', 'stamps'); for (const l of W.landmarks) { const s = game.seen.has(l.id); const r = row('button', (s ? '★ ' : '') + l.n, s ? l.d : 'Not visited yet', () => { closeSheet(); game.setGoal(l); }); if (!s) r.classList.add('off'); g.append(r); } b.append(g); }),
    klass: () => { if (game.klass) { game.klass = null; clearGoal(); $('#task').hidden = true; toast('Class skipped', 'We will not tell the registrar.'); } else startClass(); },
    use: () => { if (near) near.go(); },
    settings: () => toggle('Options', false, b => {
      const group = (name, opts, cur, set) => { const o = el('div', 'opt'), d = el('div'); o.append(el('span', '', name), d); for (const [v, t] of opts) { const x = el('button', v === cur ? 'on' : '', t); x.onclick = () => { set(v); for (const y of d.children) y.classList.toggle('on', y === x); }; d.append(x); } b.append(o); };
      group('Season', [['spring', 'Spring'], ['summer', 'Summer'], ['fall', 'Fall'], ['winter', 'Winter']], W.season, v => { W.setSeason(v); store(); }); group('Time passes', [[0, 'Frozen'], [1, 'Normal'], [8, 'Fast']], game.speed, v => { game.speed = v; });
      const o = el('label', 'opt'), r = el('input'); r.type = 'range'; r.min = 0; r.max = 23.9; r.step = .1; r.value = game.hour; r.oninput = () => { game.hour = +r.value; }; o.append(el('span', '', 'Time of day'), r); b.append(o);
      const c = el('button', 'plain', 'Clear directions'); c.onclick = () => { if (!game.klass) clearGoal(); closeSheet(); }; b.append(c);
    }),
  };
  $('#mini').onclick = ACT.map; for (const b of document.querySelectorAll('#bar button')) b.onclick = () => { ACT[b.dataset.do](); b.blur(); };
  function looksPanel(b) {
    const L = game.look, O = S.LOOKS, wrap = el('div', 'looks'), left = el('div', 'stage'), right = el('div'), pv = el('canvas'); pv.width = pv.height = 24; pv.setAttribute('role', 'img'); pv.setAttribute('aria-label', 'Preview of your character');
    const face = ['down', 'right', 'up', 'left'], g = pv.getContext('2d'); let turn = 0;
    const tick = now => {
      if (!pv.isConnected) return; const im = g.createImageData(24, 24), px = new Uint32Array(im.data.buffer), s = hero[face[turn]][[0, 1, 0, 2][(now / 170 | 0) % 4]];
      for (let y = 0; y < s.h; y++) for (let x = 0; x < s.w; x++) if (s.d[y * s.w + x]) px[(y + 4) * 24 + x + 6] = s.d[y * s.w + x]; g.putImageData(im, 0, 0); requestAnimationFrame(tick);
    };
    const refresh = () => { hero = S.person(L); store(); build(); }, btn = (t, f) => { const x = el('button', 'plain', t); x.onclick = f; return x; }, name = t => t[0].toUpperCase() + t.slice(1);
    left.append(pv, btn('Turn', () => { turn = (turn + 1) % 4; }), btn('Surprise me', () => { Object.assign(L, S.randomLook()); refresh(); }), btn('Reset', () => { Object.assign(L, S.defaultLook); refresh(); }));
    const line = (label, key, opts, swatch) => {
      const o = el('div', 'opt'), d = el('div'); o.append(el('span', '', label), d); right.append(o);
      for (const v of opts) {
        const on = L[key] === v, x = el('button', (swatch ? 'swatch' : '') + (on ? ' on' : ''), swatch ? '' : typeof v === 'boolean' ? (v ? 'On' : 'Off') : name(v)); x.setAttribute('aria-pressed', on); x.dataset.k = key + v;
        if (swatch) { x.style.background = v; x.setAttribute('aria-label', label + ' ' + v); } x.onclick = () => { L[key] = v; refresh(); right.querySelector('[data-k="' + key + v + '"]')?.focus(); }; d.append(x);
      }
    };
    const build = () => {
      const y = b.scrollTop; right.textContent = '';
      line('Skin', 'skin', O.skin, true); line('Hair', 'hairStyle', O.hairStyle); if (L.hairStyle !== 'bald') line('Hair color', 'hair', O.hair, true);
      line('Headwear', 'hat', O.hat); if (L.hat !== 'none' || L.hairStyle === 'ponytail') line(L.hat === 'none' ? 'Hair tie' : 'Headwear color', 'hatColor', O.color, true);
      line('Glasses', 'glasses', [true, false]); line('Top', 'top', O.top); line('Top color', 'shirt', O.color, true); line('Bottoms', 'bottom', O.bottom); line('Bottoms color', 'pants', O.bottoms, true);
      line('Backpack', 'pack', [true, false]); if (L.pack) line('Backpack color', 'bag', O.color, true); line('Flying cape', 'cape', O.color, true); b.scrollTop = y;
    };
    build(); wrap.append(left, right); b.append(wrap); requestAnimationFrame(tick);
  }
  const busMenu = s => toggle('SBU Transit', false, b => { b.append(el('p', '', `You are at ${s.n}. Where to?`)); const seen = new Set([s.n]); for (const t of [...W.stops].sort((a, c) => a.n.localeCompare(c.n))) { if (seen.has(t.n)) continue; seen.add(t.n); b.append(row('button', t.n, `${Math.round(Math.hypot(t.x - s.x, t.y - s.y) / P / 10) * 10} m away`, () => { closeSheet(); [me.x, me.y] = W.free(t.x, t.y + 6); game.hour = (game.hour + .12) % 24; people.length = cars.length = 0; if (game.goal) game.route = W.route(me.x, me.y, game.goal.x, game.goal.y); toast(t.n, 'You have arrived.'); })); } });

  const mini = $('#mini canvas').getContext('2d'); let lastPlace = '', slow = 0, reroute = 0;
  function hud(dt) {
    if ((slow -= dt) < 0) { // a few times a second is plenty for these
      slow = .2; const pl = W.place(me.x, me.y); if (pl !== lastPlace) { lastPlace = pl; $('#place').textContent = pl; } $('#elev').textContent = `${Math.round(W.elev(me.x, me.y) * 3.281)} ft`;
      if (!me.fly) for (const l of W.landmarks) if (!game.seen.has(l.id) && (l.r ? Math.hypot(l.x - me.x, l.y - me.y) < 900 && S.polyDist(l.r, me.x, me.y) < 10 * P : Math.hypot(l.x - me.x, l.y - me.y) < 13 * P)) { game.seen.add(l.id); toast(`★ ${l.n}`, l.d); store(); break; }
      near = null; if (!me.fly) for (const s of W.stops) if (Math.hypot(s.x - me.x, s.y - me.y) < 26) { near = { t: `Catch a bus from ${s.n}`, go: () => busMenu(s) }; break; }
      const inside = me.fly ? '' : [...new Set(W.pois.filter(p => Math.hypot(p.x - me.x, p.y - me.y) < 110).map(p => p.n))].slice(0, 4).join(', '); if ($('#inside').textContent !== inside) $('#inside').textContent = inside;
      $('#prompt').hidden = !near || sheetOpen; if (near) { $('#prompt').textContent = ''; $('#prompt').append(el('kbd', '', 'E'), near.t); }
      $('#count').textContent = `${game.seen.size}/${W.landmarks.length}`;
      const R = 66, k = S.MAPQ, X = me.x * k - R, Y = me.y * k - R; mini.fillStyle = '#1d1b29'; mini.fillRect(0, 0, 132, 132); mini.drawImage(S.map, Math.round(-X), Math.round(-Y)); if (game.route) { mini.strokeStyle = '#990000'; mini.lineWidth = 2; mini.beginPath(); game.route.p.forEach((p, i) => mini[i ? 'lineTo' : 'moveTo'](p[0] * k - X, p[1] * k - Y)); mini.stroke(); } if (game.goal) { mini.fillStyle = '#ffd35c'; mini.fillRect(clamp(game.goal.x * k - X, 4, 128) - 3, clamp(game.goal.y * k - Y, 4, 128) - 3, 6, 6); } mini.fillStyle = '#1d1b29'; mini.fillRect(R - 4, R - 4, 8, 8); mini.fillStyle = '#ff3b3b'; mini.fillRect(R - 2, R - 2, 4, 4);
      $('#clock').textContent = `${fmt(game.hour)}, ${W.season}`;
      if (game.goal && !me.fly) { const done = game.klass ? S.polyDist(game.klass.b.r, me.x, me.y) < 5 * P : Math.hypot(game.goal.x - me.x, game.goal.y - me.y) < 8 * P; if (done) { if (game.klass) endClass(true); else { toast('You made it', game.goal.n); clearGoal(); } } else if ((reroute -= .2) < 0) { reroute = 1.4; game.route = W.route(me.x, me.y, game.goal.x, game.goal.y); } }
    }
    if (game.klass && !sheetOpen) { const k = game.klass; k.left -= dt; if (k.left <= 0) return endClass(false); const t = $('#task'); t.classList.toggle('late', k.left < 12); if (t.dataset.s !== k.code + Math.ceil(k.left)) { t.dataset.s = k.code + Math.ceil(k.left); t.textContent = ''; t.append(el('b', '', `0${Math.ceil(k.left) / 60 | 0}:${String(Math.ceil(k.left) % 60).padStart(2, '0')}`), `${k.code} ${k.title}, ${k.b.n}`); } }
  }

  // ---- loop
  let last = 0, saveT = 0; game.ms = 0;
  function frame(now) {
    const dt = Math.min(.05, (now - last) / 1000 || 0); last = now; const t0 = performance.now();
    if (!sheetOpen) { time += dt; game.hour = (game.hour + dt * game.speed / 60) % 24; if (game.playing) move(dt); traffic(dt); } // one real second is one campus minute
    W.prefetch(me.x, me.y, vw * .5 + 130, vh * .5 + 130); render(); if (game.playing) hud(dt); if (game.playing && (saveT += dt) > 5) { saveT = 0; store(); }
    game.ms = game.ms * .95 + (performance.now() - t0) * .05; requestAnimationFrame(frame);
  }
  function begin() { game.playing = true; $('#title').hidden = true; $('#hud').hidden = false; document.activeElement?.blur(); }
  [me.x, me.y] = W.free(me.x, me.y); S.drawMap(); $('#start').disabled = false; $('#start').textContent = save.x ? 'Back to campus' : 'Walk onto campus'; $('#start').onclick = begin; if (Q.has('play')) begin(); requestAnimationFrame(frame);
})();
