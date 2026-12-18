// The Roth Regatta: every spring, cardboard boats race from the south end of Roth Pond to the finish banner at the north end.
// This file works out where everything is; game.js draws it. Shown in spring, in the daytime.
(() => {
  const S = SBU, W = S.W, { P, hash, clamp } = S;
  const pond = W.areas.find(a => a.n === 'Roth Pond');
  if (!pond) { S.regatta = null; return; }

  // The course, metres: up the middle of the pond from the south end, through the narrows, to the north end.
  const LINE = [[1099, 1518], [1096, 1503], [1097, 1488], [1093, 1472], [1084, 1452], [1080, 1439]].map(([x, y]) => [x * P, y * P]);
  const cum = [0]; for (let i = 1; i < LINE.length; i++) cum.push(cum[i - 1] + Math.hypot(LINE[i][0] - LINE[i - 1][0], LINE[i][1] - LINE[i - 1][1]));
  const LEN = cum.at(-1);
  const at = s => { let i = 1; while (i < LINE.length - 1 && cum[i] < s) i++; const [ax, ay] = LINE[i - 1], [bx, by] = LINE[i], L = cum[i] - cum[i - 1], t = clamp((s - cum[i - 1]) / L, 0, 1); return [ax + (bx - ax) * t, ay + (by - ay) * t, (bx - ax) / L, (by - ay) / L]; };

  const KINDS = ['card', 'tape', 'asme', 'dragon', 'wolf'];
  const HEAT = 120, LINEUP = 8; // seconds per heat, of which the first few are spent on the start line
  const cx = (pond.bb[0] + pond.bb[2]) / 2, cy = (pond.bb[1] + pond.bb[3]) / 2;
  const wet = (x, y) => S.inPoly(pond.r, x, y);

  // Banner across the finish, on two poles just past the water's edge.
  const [fx, fy] = at(LEN - 2 * P); let l = fx, r = fx; while (wet(l - 1, fy)) l--; while (wet(r + 1, fy)) r++;
  const banner = { s: S.sign(['ROTH REGATTA'], '#ffffff', '#a3152a'), x: fx, y: fy, l: l - 6, r: r + 6, up: 24, pole: 30 };

  // Spectators two deep along the banks, facing the water, plus a few red tents further back. Built on first use.
  let crowd = null, tents = null;
  function people() {
    crowd = []; tents = []; const ring = pond.r[0];
    for (let i = 0; i + 3 < ring.length; i += 2) {
      const ax = ring[i], ay = ring[i + 1], bx = ring[i + 2], by = ring[i + 3], L = Math.hypot(bx - ax, by - ay); if (!L) continue;
      let nx = -(by - ay) / L, ny = (bx - ax) / L; if (wet((ax + bx) / 2 + nx * 3, (ay + by) / 2 + ny * 3)) { nx = -nx; ny = -ny; }
      for (let t = 0; t < L; t += 2.4 * P) for (const d of [3.4, 5.8]) {
        const k = crowd.length + tents.length, j = (hash(i, t, d) - .5) * 1.2 * P, x = ax + (bx - ax) * t / L + nx * d * P + j, y = ay + (by - ay) * t / L + ny * d * P;
        if (hash(i, t, d * 3) < .22 || wet(x, y) || W.blocked(x, y)) continue;
        const dx = cx - x, dy = cy - y, dir = Math.abs(dx) > Math.abs(dy) * .8 ? (dx > 0 ? 'right' : 'left') : dy > 0 ? 'down' : 'up';
        crowd.push({ x, y, dir, k, s: S.randomPerson(900 + k) });
      }
      const tx = (ax + bx) / 2 + nx * 11 * P, ty = (ay + by) / 2 + ny * 11 * P;
      if (L > 6 * P && !wet(tx, ty) && !W.blocked(tx, ty) && tents.every(e => Math.hypot(e.x - tx, e.y - ty) > 14 * P) && tents.length < 7) tents.push({ x: tx, y: ty });
    }
    crowd.sort((a, b) => a.y - b.y);
  }

  S.regatta = {
    on: (season, hour) => season === 'spring' && hour >= 10 && hour < 17,
    near: (x, y) => Math.abs(x - cx) < 360 && Math.abs(y - cy) < 340,
    banner,
    crowd() { if (!crowd) people(); return crowd; },
    tents() { if (!tents) people(); return tents; },
    // Boats at this moment: each heat has its own speeds, and a boat that finishes waits at the line for the next heat.
    boats(time) {
      const heat = Math.floor(time / HEAT), t = time % HEAT - LINEUP;
      return KINDS.map((kind, i) => {
        const v = (.95 + hash(i, heat, 7) * .6) * P, surge = Math.sin(t * (1.3 + hash(i, 3) * .6) + i) * .5 + .5;
        const s = clamp(Math.max(0, t) * v + (t > 0 ? surge * P * .8 : 0), 0, LEN - (4 - i % 2) * P);
        const [x, y, ux, uy] = at(s), off = (i - 2) * 3.6 * P * (s < LEN * .45 || s > LEN * .8 ? 1 : .8);
        return { kind, x: x - uy * off, y: y + ux * off, moving: t > 0 && s < LEN - 4.5 * P, crew: 1 + (hash(i, 9) * 2 | 0), seed: 40 + i * 3 };
      }).sort((a, b) => a.y - b.y);
    },
  };
})();
