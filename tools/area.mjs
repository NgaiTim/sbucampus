// The playable rectangle, and the projection every data source is put through.
// World units are metres: x grows east, y grows SOUTH (screen-style), origin at the NW corner.
export const BBOX = { w: -73.1368, e: -73.1075, s: 40.9025, n: 40.925 };
const R = 6378137, rad = Math.PI / 180;
const lat0 = (BBOX.s + BBOX.n) / 2;
const kx = rad * R * Math.cos(lat0 * rad), ky = rad * R; // same sphere as Web Mercator, so all rasters line up
export const project = (lon, lat) => [(lon - BBOX.w) * kx, (BBOX.n - lat) * ky];
export const unproject = (x, y) => [BBOX.w + x / kx, BBOX.n - y / ky];
export const SIZE = project(BBOX.e, BBOX.s).map(Math.floor);
export const toMercator = (lon, lat) => [lon * rad * R, Math.log(Math.tan(Math.PI / 4 + lat * rad / 2)) * R];
export const fromMercator = (x, y) => [x / R / rad, (2 * Math.atan(Math.exp(y / R)) - Math.PI / 2) / rad];
