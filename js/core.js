// Общий контекст игры и утилиты
import * as THREE from '../vendor/three.module.min.js';
export { THREE };
export const G = { q: {}, tick: [], u: { time: { value: 0 }, wet: { value: 0 }, wind: { value: .5 }, night: { value: 0 }, skyT: { value: new THREE.Color() }, skyH: { value: new THREE.Color() }, sunD: { value: new THREE.Vector3(0, 1, 0) } } };
export const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
export const lerp = (a, b, t) => a + (b - a) * t;
export const sstep = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
export const hash = (a, b = 0, c = 0) => { let h = (a * 374761393 + b * 668265263 + c * 1274126177) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); h = Math.imul(h ^ (h >>> 16), 2246822519); return ((h ^ (h >>> 14)) >>> 0) / 4294967296; };
export function rng(seed) { let s = (seed * 2654435761 + 1013904223) >>> 0; return () => { s = (s + 0x6D2B79F5) >>> 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
export const angDiff = (a, b) => { let d = (a - b) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; return d; };
export async function getBlob(u, tries = 3) { for (; ;) { try { const r = await fetch(u); if (!r.ok) throw new Error(u + ' ' + r.status); return await r.blob(); } catch (e) { if (--tries <= 0) throw e; await new Promise(r => setTimeout(r, 400)); } } }
export async function getImg(u) { const b = await getBlob(u), i = new Image(); const url = URL.createObjectURL(b); await new Promise((ok, no) => { i.onload = ok; i.onerror = no; i.src = url; }); return i; }
export async function getTex(u, o = {}) { const t = new THREE.Texture(await getImg(u)); t.colorSpace = o.linear ? THREE.NoColorSpace : THREE.SRGBColorSpace; t.wrapS = t.wrapT = o.clamp ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping; t.anisotropy = o.linear ? 1 : (G.q.aniso || 4); if (o.nomip) { t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; } t.needsUpdate = true; return t; }
export function pixels(img) { const c = document.createElement('canvas'); c.width = img.width; c.height = img.height; const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(img, 0, 0); return x.getImageData(0, 0, c.width, c.height).data; }
export function canvasTex(w, h, draw) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; }
// Сборщик геометрии: боксы и цилиндры с цветом вершин в одном меше
export class Geo {
  constructor() { this.p = []; this.n = []; this.c = []; this.i = []; this.k = []; this.kind = 0; this.bev = 0; this.m = new THREE.Matrix4(); this.col = new THREE.Color(); }
  add(g, col, m) {
    const o = this.p.length / 3, P = g.attributes.position, N = g.attributes.normal, v = V3(), nm = new THREE.Matrix3(); if (m) nm.getNormalMatrix(m); this.col.set(col);
    for (let k = 0; k < P.count; k++) { v.fromBufferAttribute(P, k); if (m) v.applyMatrix4(m); this.p.push(v.x, v.y, v.z); v.fromBufferAttribute(N, k); if (m) v.applyMatrix3(nm).normalize(); this.n.push(v.x, v.y, v.z); this.c.push(this.col.r, this.col.g, this.col.b); this.k.push(this.kind); }
    if (g.index) for (let k = 0; k < g.index.count; k++) this.i.push(g.index.getX(k) + o); else for (let k = 0; k < P.count; k++) this.i.push(k + o);
    return this;
  }
  mat(x, y, z, ry = 0, rx = 0, rz = 0, sx = 1, sy = 1, sz = 1) { return new THREE.Matrix4().compose(V3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')), V3(sx, sy, sz)); }
  box(x, y, z, w, h, d, col, ry = 0, rx = 0, rz = 0) { if (this.bev && Math.min(w, h, d) > .012) return this.add(bevel(Math.abs(w), Math.abs(h), Math.abs(d), Math.min(this.bev, Math.min(w, h, d) * .24)), col, this.mat(x, y, z, ry, rx, rz)); return this.add(BOX, col, this.mat(x, y, z, ry, rx, rz, w, h, d)); }
  cyl(x, y, z, r, h, col, rx = 0, rz = 0, ry = 0, r2 = r) { return this.add(new THREE.CylinderGeometry(r2, r, h, r > .2 ? 14 : 8), col, this.mat(x, y, z, ry, rx, rz)); }
  sph(x, y, z, r, col, sy = 1) { return this.add(SPH, col, this.mat(x, y, z, 0, 0, 0, r, r * sy, r)); }
  build() { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3)); g.setAttribute('aM', new THREE.Float32BufferAttribute(this.k, 1)); g.setIndex(this.i); return g; }
  mesh(mat, shadow = true) { const m = new THREE.Mesh(this.build(), mat || MAT.prop); m.castShadow = m.receiveShadow = shadow; return m; }
}
const BC = new Map(); function bevel(w, h, d, r) { const key = [w, h, d, r].map(v => v.toFixed(3)).join(); let g = BC.get(key); if (g) return g; const P = [], N = [], I = [], id = (f, a, b) => f * 4 + a * 2 + b, H = [w / 2, h / 2, d / 2]; for (let ax = 0; ax < 3; ax++) for (const s of [0, 1]) { const u = (ax + 1) % 3, v = (ax + 2) % 3; for (const a of [0, 1]) for (const b of [0, 1]) { const p = [0, 0, 0], n = [0, 0, 0]; p[ax] = (s ? 1 : -1) * H[ax]; p[u] = (a ? 1 : -1) * (H[u] - r); p[v] = (b ? 1 : -1) * (H[v] - r); n[ax] = s ? 1 : -1; P.push(...p); N.push(...n); } } const tri = (a, b, c) => { const A = V3(...P.slice(a * 3, a * 3 + 3)), B = V3(...P.slice(b * 3, b * 3 + 3)), C2 = V3(...P.slice(c * 3, c * 3 + 3)), n = B.clone().sub(A).cross(C2.clone().sub(A)), m = A.clone().add(B).add(C2); n.dot(m) > 0 ? I.push(a, b, c) : I.push(a, c, b); }, vid = (ax, s, sg) => { const u = (ax + 1) % 3, v = (ax + 2) % 3; return (ax * 2 + s) * 4 + sg[u] * 2 + sg[v]; }; for (let f = 0; f < 6; f++) { const o = f * 4; tri(o, o + 1, o + 3); tri(o, o + 3, o + 2); } for (let ax = 0; ax < 3; ax++) { const u = (ax + 1) % 3, v = (ax + 2) % 3; for (const a of [0, 1]) for (const b of [0, 1]) { const g0 = [0, 0, 0], g1 = [0, 0, 0]; g0[u] = g1[u] = a; g0[v] = g1[v] = b; g0[ax] = 0; g1[ax] = 1; const q = [vid(u, a, g0), vid(u, a, g1), vid(v, b, g1), vid(v, b, g0)]; tri(q[0], q[1], q[2]); tri(q[0], q[2], q[3]); } } for (const x of [0, 1]) for (const y of [0, 1]) for (const z of [0, 1]) { const g0 = [x, y, z]; tri(vid(0, x, g0), vid(1, y, g0), vid(2, z, g0)); } g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setIndex(I); if (BC.size > 900) BC.clear(); BC.set(key, g); return g; }
const BOX = new THREE.BoxGeometry(1, 1, 1), SPH = new THREE.SphereGeometry(1, 14, 10);
export const MAT = {
  prop: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .82 }),
  metal: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .38, metalness: .55 }),
  glow: c => new THREE.MeshBasicMaterial({ color: c, fog: false }),
};
export const glowTex = canvasTex(64, 64, (x) => { const g = x.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(.25, 'rgba(255,255,255,.45)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); });
export function glow(col, size, op = 1) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: col, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: op })); s.scale.setScalar(size); return s; }
