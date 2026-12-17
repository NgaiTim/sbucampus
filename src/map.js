// The overview map: drawn once from the same vector data, then used for the atlas and the minimap.
(() => {
  const S = SBU, W = S.W, Q = S.MAPQ = .16; // map pixels per world pixel (0.64 px per metre)
  const c = document.createElement('canvas'); c.width = W.w * Q; c.height = W.h * Q; const g = c.getContext('2d');
  const path = rs => { g.beginPath(); for (const r of rs) { for (let i = 0; i < r.length; i += 2) g[i ? 'lineTo' : 'moveTo'](r[i] * Q, r[i + 1] * Q); g.closePath(); } };
  S.drawMap = () => {
    g.fillStyle = '#a9c585'; g.fillRect(0, 0, c.width, c.height);
    g.fillStyle = '#6f9a5c'; const T = W.trees; for (let i = 0; i < T.n; i++) g.fillRect((T.x[i] * Q | 0) - 1, (T.y[i] * Q | 0) - 1, 3, 3);
    const col = { water: '#5f9ec2', fountain: '#5f9ec2', parking: '#b9b7b4', plaza: '#e6d6bd', track: '#b5604c', 'turf-football': '#3f8f4c', 'turf-soccer': '#3f8f4c', 'court-tennis': '#5d86b5', 'court-basketball': '#b5604c', pitch: '#92bd6b', sand: '#e0cf9f', dirt: '#b7966c' };
    for (const a of W.areas) if (col[a.k]) { g.fillStyle = col[a.k]; path(a.r); g.fill('evenodd'); }
    const way = { footway: ['#f3ead6', 1.1], cycleway: ['#c9c5bf', 1.3], steps: ['#f3ead6', 1.4], path: ['#c9a878', .8], service: ['#d4d1cc', 2], street: ['#ffffff', 3], road: ['#ffffff', 4.2], rail: ['#4b4650', 1.2], zebra: ['#2a2b30', 2], deck: ['#b4674c', 2], crossing: ['#f3ead6', 1.1] };
    g.lineCap = g.lineJoin = 'round'; for (const k of ['path', 'service', 'street', 'road', 'footway', 'cycleway', 'steps', 'crossing', 'zebra', 'deck', 'rail']) for (const w of W.ways) if (w.k === k && !w.t) { g.strokeStyle = way[k][0]; g.lineWidth = way[k][1]; g.beginPath(); for (let i = 0; i < w.p.length; i += 2) g[i ? 'lineTo' : 'moveTo'](w.p[i] * Q, w.p[i + 1] * Q); g.stroke(); }
    for (const b of W.buildings) { if (b.piece) continue; const small = !b.n; g.fillStyle = small ? '#b59e8a' : '#a3423a'; path(b.r); g.fill('evenodd'); if (!small) { g.strokeStyle = '#6d231f'; g.lineWidth = 1; g.stroke(); } }
  };
  S.map = c;
  S.atlas = (host, game) => { // interactive full map
    host.innerHTML = '<div id="atlas"><div class="side"><input type="search" placeholder="Find a building" aria-label="Find a building"><div class="list"></div></div><div class="map"><canvas></canvas></div></div>';
    const cv = host.querySelector('canvas'), box = host.querySelector('.map'), inp = host.querySelector('input'), list = host.querySelector('.list'), x = cv.getContext('2d'); let z = 1, ox = 0, oy = 0;
    const places = [...new Map([...W.landmarks.map(l => [l.n, l]), ...[...W.named.values()].map(b => [b.n, { n: b.n, x: (b.bb[0] + b.bb[2]) / 2, y: (b.bb[1] + b.bb[3]) / 2 }]), ...W.pois.map(p => [p.n, p])]).values()].filter(p => !/^\d+$/.test(p.n)).sort((a, b) => a.n.localeCompare(b.n));
    const draw = () => {
      const r = box.getBoundingClientRect(), d = devicePixelRatio || 1; cv.width = r.width * d; cv.height = r.height * d; x.setTransform(d, 0, 0, d, 0, 0); x.imageSmoothingEnabled = z < 1; x.drawImage(c, ox, oy, c.width * z, c.height * z);
      const at = p => [p.x * Q * z + ox, p.y * Q * z + oy]; x.textAlign = 'center'; x.font = '19px VT323'; x.lineJoin = 'round'; const used = [];
      if (game.route) { x.strokeStyle = '#990000'; x.lineWidth = 4; x.setLineDash([8, 6]); x.beginPath(); game.route.p.forEach((p, i) => x[i ? 'lineTo' : 'moveTo'](p[0] * Q * z + ox, p[1] * Q * z + oy)); x.stroke(); x.setLineDash([]); }
      const label = (n, X, Y, colr) => { const w = x.measureText(n).width / 2 + 4; if (used.some(u => Math.abs(u[0] - X) < u[2] + w && Math.abs(u[1] - Y) < 17)) return; used.push([X, Y, w]); x.strokeStyle = '#fff8e6'; x.lineWidth = 4; x.strokeText(n, X, Y); x.fillStyle = colr; x.fillText(n, X, Y); };
      for (const l of W.landmarks) { const [X, Y] = at(l); label(l.n, X, Y + 4, game.seen.has(l.id) ? '#990000' : '#1d1b29'); } if (z > 1.5) for (const b of W.named.values()) if (!W.landmarks.some(l => l.m === b.n)) label(b.n, (b.bb[0] + b.bb[2]) / 2 * Q * z + ox, (b.bb[1] + b.bb[3]) / 2 * Q * z + oy + 4, '#4a3f55');
      const pin = (p, colr, s) => { const [X, Y] = at(p); x.fillStyle = '#1d1b29'; x.fillRect(X - s - 2, Y - s - 2, s * 2 + 4, s * 2 + 4); x.fillStyle = colr; x.fillRect(X - s, Y - s, s * 2, s * 2); }; if (game.goal) pin(game.goal, '#ffd35c', 5); pin(game.me, '#ff3b3b', 5);
    };
    const r = box.getBoundingClientRect(), fit = Math.min(r.width / c.width, r.height / c.height); z = Math.max(fit, Math.min(1.1, fit * 1.9)); ox = r.width / 2 - game.me.x * Q * z; oy = r.height / 2 - game.me.y * Q * z; draw();
    let drag = null; cv.onpointerdown = e => { drag = { x: e.clientX, y: e.clientY, ox, oy, moved: false }; cv.setPointerCapture(e.pointerId); };
    cv.onpointermove = e => { if (!drag) return; const dx = e.clientX - drag.x, dy = e.clientY - drag.y; if (Math.hypot(dx, dy) > 5) drag.moved = true; if (drag.moved) { ox = drag.ox + dx; oy = drag.oy + dy; draw(); } };
    cv.onpointerup = e => { const b = cv.getBoundingClientRect(); if (drag && !drag.moved) { const X = (e.clientX - b.left - ox) / z / Q, Y = (e.clientY - b.top - oy) / z / Q; if (X > 0 && Y > 0 && X < W.w && Y < W.h) { game.setGoal({ n: W.place(X, Y), x: X, y: Y }); draw(); } } drag = null; };
    cv.onwheel = e => { e.preventDefault(); const b = cv.getBoundingClientRect(), X = e.clientX - b.left, Y = e.clientY - b.top, nz = S.clamp(z * (e.deltaY < 0 ? 1.2 : 1 / 1.2), fit * .9, 6); ox = X - (X - ox) * nz / z; oy = Y - (Y - oy) * nz / z; z = nz; draw(); };
    const fill = () => { const q = inp.value.trim().toLowerCase(); list.textContent = ''; for (const p of places.filter(p => p.n.toLowerCase().includes(q)).slice(0, 80)) { const b = document.createElement('button'); b.className = 'row'; b.textContent = p.n; b.onclick = () => { game.setGoal(p); const r = box.getBoundingClientRect(); ox = r.width / 2 - p.x * Q * z; oy = r.height / 2 - p.y * Q * z; draw(); }; list.append(b); } if (!list.firstChild) list.textContent = 'No building by that name.'; };
    inp.oninput = fill; fill(); if (matchMedia('(pointer:fine)').matches) inp.focus();
  };
})();
