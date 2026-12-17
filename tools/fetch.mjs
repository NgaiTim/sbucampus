// Downloads the raw sources into tools/cache (not committed). Re-running skips what is already there.
import fs from 'node:fs';
import path from 'node:path';
import { createLazPerf } from 'laz-perf';
import { BBOX, SIZE, toMercator, fromMercator, project } from './area.mjs';

const cache = path.join(import.meta.dirname, 'cache');
fs.mkdirSync(path.join(cache, 'ept'), { recursive: true });
const has = f => fs.existsSync(path.join(cache, f));
const save = (f, b) => fs.writeFileSync(path.join(cache, f), b);
async function get(url, opt = {}, tries = 4) {
  for (let i = 0; ; i++) {
    try {
      const r = await fetch(url, { ...opt, headers: { 'User-Agent': 'campus-sim-builder/0.1', ...opt.headers }, signal: AbortSignal.timeout(180000) });
      if (!r.ok) throw new Error(r.status + ' ' + url);
      return Buffer.from(await r.arrayBuffer());
    } catch (e) { if (i >= tries) throw e; await new Promise(r => setTimeout(r, 2000 * (i + 1))); }
  }
}
const { w, s, e, n } = BBOX;

// 1. OpenStreetMap (ODbL)
if (!has('osm.json')) {
  const q = `[out:json][timeout:150][bbox:${s},${w},${n},${e}];
(way;relation["type"="multipolygon"];node["natural"="tree"];node["amenity"];node["highway"];node["name"];node["entrance"];);out geom;`;
  save('osm.json', await get('https://overpass-api.de/api/interpreter', { method: 'POST', body: new URLSearchParams({ data: q }) }));
}
// 2. USGS 3DEP bare-earth elevation, ~5 m cells, 32-bit float TIFF
const demW = Math.round(SIZE[0] / 5), demH = Math.round(SIZE[1] / 5);
// The image server silently grows the bbox unless its aspect matches the pixel size, so ask in Mercator.
const arc = 'f=image&bboxSR=3857&imageSR=3857&bbox=' + [...toMercator(w, s), ...toMercator(e, n)];
if (!has('dem.tif')) save('dem.tif', await get(`https://elevation.nationalmap.gov/arcgis/rest/services/3DEPElevation/ImageServer/exportImage?${arc}&size=${demW},${demH}&format=tiff&pixelType=F32&interpolation=RSP_BilinearInterpolation`));
// 3. NAIP aerial imagery (public domain), 1 m cells
if (!has('naip.tif')) save('naip.tif', await get(`https://imagery.nationalmap.gov/arcgis/rest/services/USGSNAIPPlus/ImageServer/exportImage?${arc}&size=${SIZE}&format=tiff&pixelType=U8&bandIds=0,1,2`));

// 4. USGS LiDAR (Entwine tiles on AWS) -> 1 m grids of highest and lowest return
if (!has('lidar.bin')) {
  const base = 'https://s3-us-west-2.amazonaws.com/usgs-lidar-public/USGS_LPC_NY_LongIsland_Z18_2014_LAS_2015';
  const info = JSON.parse(await get(base + '/ept.json'));
  const [bx, by] = info.bounds, span = info.bounds[3] - bx, MAXD = 10;
  const a = toMercator(w, s), b = toMercator(e, n);
  const hits = (d, x, y) => { const c = span / 2 ** d; return bx + x * c < b[0] && bx + (x + 1) * c > a[0] && by + y * c < b[1] && by + (y + 1) * c > a[1]; };
  const keys = [];
  async function walk(root) {
    const h = JSON.parse(await get(`${base}/ept-hierarchy/${root}.json`));
    const subs = [];
    for (const k in h) {
      const [d, x, y] = k.split('-').map(Number);
      if (d > MAXD || !hits(d, x, y)) continue;
      if (h[k] === -1) subs.push(k); else if (h[k] > 0) keys.push(k);
    }
    for (const k of subs) if (k !== root) await walk(k);
  }
  await walk('0-0-0-0');
  console.log('lidar tiles', keys.length);
  const LP = await createLazPerf();
  const [W, H] = SIZE, hi = new Float32Array(W * H).fill(-999), lo = new Float32Array(W * H).fill(9999);
  let pts = 0, done = 0;
  const classes = {};
  const work = async () => {
    for (let k; (k = keys.pop());) {
      const f = `ept/${k}.laz`;
      if (!has(f)) save(f, await get(`${base}/ept-data/${k}.laz`));
      const buf = fs.readFileSync(path.join(cache, f));
      const sc = [131, 139, 147].map(o => buf.readDoubleLE(o)), of = [155, 163, 171].map(o => buf.readDoubleLE(o));
      const fp = LP._malloc(buf.length); LP.HEAPU8.set(buf, fp);
      const las = new LP.LASZip(); las.open(fp, buf.length);
      const len = las.getPointLength(), fmt = las.getPointFormat(), cnt = las.getCount(), pp = LP._malloc(len);
      for (let i = 0; i < cnt; i++) {
        las.getPoint(pp);
        const v = new DataView(LP.HEAPU8.buffer, pp, len);
        const cls = fmt >= 6 ? v.getUint8(16) : v.getUint8(15) & 31;
        if (cls === 7 || cls === 18) continue;
        const [lon, lat] = fromMercator(v.getInt32(0, true) * sc[0] + of[0], v.getInt32(4, true) * sc[1] + of[1]);
        const z = v.getInt32(8, true) * sc[2] + of[2], [X, Y] = project(lon, lat);
        if (X < 0 || Y < 0 || X >= W || Y >= H) continue;
        classes[cls] = (classes[cls] || 0) + 1;
        const j = (Y | 0) * W + (X | 0); pts++;
        if (z > hi[j]) hi[j] = z; if (z < lo[j]) lo[j] = z;
      }
      las.delete(); LP._free(fp); LP._free(pp);
      if (++done % 100 === 0) console.log('  tiles', done);
    }
  };
  await Promise.all(Array.from({ length: 12 }, work));
  console.log('points', pts, 'classes', classes);
  save('lidar.bin', Buffer.concat([Buffer.from(hi.buffer), Buffer.from(lo.buffer)]));
}
console.log('done', SIZE);
