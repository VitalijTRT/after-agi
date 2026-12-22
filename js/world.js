// Карта Вангажи: рельеф, дороги, вода, столкновения. Данные: OpenStreetMap (ODbL)
import { THREE, G, clamp, lerp, V3, getImg, getTex, getBlob, pixels, sstep } from './core.js';
export const W = {};
let cls, sdf, hgt, D, CW, CH, SW, SH;
export async function loadWorld(step) {
  D = JSON.parse(await (await getBlob('data/world.json')).text()); W.d = D; step();
  const [ci, si, hi] = await Promise.all([getImg('data/cls.png'), getImg('data/sdf.png'), getImg('data/height.png')]); step();
  const cp = pixels(ci); CW = ci.width; CH = ci.height; cls = new Uint8Array(CW * CH); for (let i = 0; i < cls.length; i++) cls[i] = Math.round(cp[i * 4] / 18);
  for (let j = 0; j < CH; j++) for (let i = 0; i < CW; i++) { const x = D.x0 + i / CW * D.w, z = D.z0 + j / CH * D.h; if (cls[j * CW + i] === 5 && x > -460 && x < 700 && z > -470 && z < 560 && z < 560 - (x + 200) * .42) cls[j * CW + i] = 4; }
  const sp = pixels(si); SW = si.width; SH = si.height; sdf = new Uint8Array(SW * SH * 3); for (let i = 0; i < SW * SH; i++) { sdf[i * 3] = sp[i * 4]; sdf[i * 3 + 1] = sp[i * 4 + 1]; sdf[i * 3 + 2] = sp[i * 4 + 2]; }
  const hp = pixels(hi); hgt = new Float32Array(D.hnx * D.hnz); for (let i = 0; i < hgt.length; i++) hgt[i] = hp[i * 4] / 25; step();
  W.sdfTex = new THREE.Texture(si); W.sdfTex.minFilter = W.sdfTex.magFilter = THREE.LinearFilter; W.sdfTex.generateMipmaps = false; W.sdfTex.flipY = false; W.sdfTex.needsUpdate = true;
  // маска покрытия: R лес, G голый грунт, B сухой луг/песок
  const mw = 1024, mh = Math.round(CH / 2), m = new Uint8Array(mw * mh * 4), T = { 0: [0, 0, 0], 1: [255, 0, 40], 2: [60, 20, 170], 3: [0, 0, 60], 4: [0, 16, 60], 5: [0, 10, 215], 6: [0, 175, 0], 7: [0, 60, 0], 8: [0, 255, 255], 9: [0, 215, 90], 10: [0, 0, 0], 11: [0, 0, 0], 12: [40, 30, 130] };
  for (let y = 0; y < mh; y++) for (let x = 0; x < mw; x++) { let r = 0, g = 0, b = 0; for (let k = 0; k < 4; k++) { const t = T[cls[Math.min(CH - 1, y * 2 + (k >> 1)) * CW + x * 2 + (k & 1)]] || T[0]; r += t[0]; g += t[1]; b += t[2]; } const o = (y * mw + x) * 4; m[o] = r / 4; m[o + 1] = g / 4; m[o + 2] = b / 4; m[o + 3] = 255; }
  W.maskTex = new THREE.DataTexture(m, mw, mh); W.maskTex.minFilter = W.maskTex.magFilter = THREE.LinearFilter; W.maskTex.needsUpdate = true;
  W.hTex = new THREE.DataTexture(new Uint8Array(D.hnx * D.hnz * 4).map((_, i) => i % 4 == 3 ? 255 : clamp(hgt[i >> 2] * 25, 0, 255)), D.hnx, D.hnz); W.hTex.minFilter = W.hTex.magFilter = THREE.LinearFilter; W.hTex.needsUpdate = true;
  const n = ['grass', 'forest', 'asphalt', 'dirt', 'concrete', 'wood', 'bark', 'birch']; W.tex = {}; await Promise.all(n.map(async k => { W.tex[k] = await getTex('tex/' + k + '.jpg'); step(); }));
  indexBuildings();
}
const gx = x => (x - D.x0) / D.w, gz = z => (z - D.z0) / D.h;
export const inside = (x, z, m = 0) => x > D.x0 + m && z > D.z0 + m && x < D.x0 + D.w - m && z < D.z0 + D.h - m;
export function clsAt(x, z) { if (!inside(x, z)) return 1; return cls[Math.min(CH - 1, (gz(z) * CH) | 0) * CW + Math.min(CW - 1, (gx(x) * CW) | 0)]; }
function s3(x, z, c) { const fx = clamp(gx(x) * SW - .5, 0, SW - 1.01), fz = clamp(gz(z) * SH - .5, 0, SH - 1.01), a = fx | 0, b = fz | 0, u = fx - a, v = fz - b, o = (b * SW + a) * 3 + c; return ((lerp(lerp(sdf[o], sdf[o + 3], u), lerp(sdf[o + SW * 3], sdf[o + SW * 3 + 3], u), v)) - 128) / 15; }
export const roadD = (x, z) => inside(x, z) ? s3(x, z, 0) : -8, pathD = (x, z) => inside(x, z) ? s3(x, z, 1) : -8, waterD = (x, z) => inside(x, z) ? s3(x, z, 2) : -8;
export function hAt(x, z) { const fx = clamp((x - D.x0) / 10, 0, D.hnx - 1.001), fz = clamp((z - D.z0) / 10, 0, D.hnz - 1.001), a = fx | 0, b = fz | 0, u = fx - a, v = fz - b, o = b * D.hnx + a, h00 = hgt[o], h10 = hgt[o + 1], h01 = hgt[o + D.hnx], h11 = hgt[o + D.hnx + 1]; return u + v < 1 ? h00 + (h10 - h00) * u + (h01 - h00) * v : h11 + (h01 - h11) * (1 - u) + (h10 - h11) * (1 - v); }
// --- здания: индекс и столкновения
const cell = 32, grid = new Map(), key = (a, b) => a * 4096 + b;
W.solids = []; // {x,z,r} машины, столбы
const sgrid = new Map();
export function addSolid(x, z, r, tag) { const o = { x, z, r, tag }, k = key((x / 16 | 0) + 600, (z / 16 | 0) + 600); (sgrid.get(k) || sgrid.set(k, []).get(k)).push(o); return o; }
function indexBuildings() { W.b = D.b.map((b, id) => { const p = []; for (let i = 0; i < b[0].length; i += 2) p.push([b[0][i], b[0][i + 1]]); let x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9, cx = 0, cz = 0; for (const q of p) { x0 = Math.min(x0, q[0]); x1 = Math.max(x1, q[0]); z0 = Math.min(z0, q[1]); z1 = Math.max(z1, q[1]); cx += q[0]; cz += q[1]; } const o = { id, p, t: b[1], lv: b[2], d: b[3] ? { x: b[3][0], z: b[3][1], nx: b[3][2], nz: b[3][3] } : null, x0, x1, z0, z1, cx: cx / p.length, cz: cz / p.length }; for (let a = Math.floor(x0 / cell - .2); a <= Math.floor(x1 / cell + .2); a++) for (let c = Math.floor(z0 / cell - .2); c <= Math.floor(z1 / cell + .2); c++) { const k = key(a + 200, c + 200); (grid.get(k) || grid.set(k, []).get(k)).push(o); } return o; }); W.id = D.ids; }
export const nearB = (x, z) => grid.get(key(Math.floor(x / cell) + 200, Math.floor(z / cell) + 200)) || [];
export function polyDist(p, x, z) { let ins = false, best = 1e9, nx = 0, nz = 0; for (let i = 0, j = p.length - 1; i < p.length; j = i++) { const [ax, az] = p[j], [bx, bz] = p[i]; if ((az > z) != (bz > z) && x < (bx - ax) * (z - az) / (bz - az) + ax) ins = !ins; const ex = bx - ax, ez = bz - az, t = clamp(((x - ax) * ex + (z - az) * ez) / (ex * ex + ez * ez + 1e-6), 0, 1), dx = x - ax - ex * t, dz = z - az - ez * t, d = Math.hypot(dx, dz); if (d < best) { best = d; nx = dx; nz = dz; } } return { d: ins ? -best : best, nx, nz }; }
export function collide(p, r, trees) {
  for (const b of nearB(p.x, p.z)) { if (p.x < b.x0 - r || p.x > b.x1 + r || p.z < b.z0 - r || p.z > b.z1 + r) continue; const q = polyDist(b.p, p.x, p.z); if (q.d < r) { const l = Math.hypot(q.nx, q.nz) || 1, k = q.d < 0 ? -(r - q.d) / l : (r - q.d) / l; p.x += q.nx * k; p.z += q.nz * k; } }
  const a = (p.x / 16 | 0) + 600, c = (p.z / 16 | 0) + 600; for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) { const l = sgrid.get(key(a + i, c + j)); if (l) for (const s of l) push(p, s.x, s.z, s.r + r); }
  if (trees) for (const t of trees) push(p, t.x, t.z, .22 * t.s + r);
  const w = waterD(p.x, p.z); if (w > .9) { const e = 1.5, gxx = waterD(p.x + e, p.z) - waterD(p.x - e, p.z), gzz = waterD(p.x, p.z + e) - waterD(p.x, p.z - e), l = Math.hypot(gxx, gzz) || 1; const wide = Math.max(waterD(p.x + gxx / l * 3, p.z + gzz / l * 3), w) > 2.4; if (wide) { p.x -= gxx / l * (w - .9); p.z -= gzz / l * (w - .9); } }
  const m = 25; p.x = clamp(p.x, D.x0 + m, D.x0 + D.w - m); p.z = clamp(p.z, D.z0 + m, D.z0 + D.h - m);
}
function push(p, x, z, r) { const dx = p.x - x, dz = p.z - z, d = dx * dx + dz * dz; if (d < r * r && d > 1e-6) { const k = r / Math.sqrt(d); p.x = x + dx * k; p.z = z + dz * k; } }
export const freeSpot = (x, z, m = 2) => { for (const b of nearB(x, z)) if (polyDist(b.p, x, z).d < m) return false; return waterD(x, z) < -1; };
// --- рельеф
export const NOISE = `
float h21(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y);}`;
export function terrain() {
  const mat = new THREE.MeshStandardMaterial({ roughness: 1 });
  mat.onBeforeCompile = s => {
    Object.assign(s.uniforms, { tS: { value: W.sdfTex }, tM: { value: W.maskTex }, tG: { value: W.tex.grass }, tF: { value: W.tex.forest }, tA: { value: W.tex.asphalt }, tD: { value: W.tex.dirt }, uO: { value: new THREE.Vector4(D.x0, D.z0, D.w, D.h) }, uT: G.u.time, uWet: G.u.wet, uSkyT: G.u.skyT, uSkyH: G.u.skyH });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvW=(modelMatrix*vec4(transformed,1.)).xyz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
varying vec3 vW;uniform sampler2D tS,tM,tG,tF,tA,tD;uniform vec4 uO;uniform float uT,uWet;uniform vec3 uSkyT,uSkyH;float gR,gW,gB;
${NOISE}
vec3 tx(sampler2D t,vec2 p,float s,float far){vec3 a=texture2D(t,p*s).rgb;vec3 b=texture2D(t,p.yx*s*.23).rgb;return mix(a,b*1.02,.35+.4*far);}`)
      .replace('#include <map_fragment>', `
vec2 p=vW.xz;vec2 uv=(p-uO.xy)/uO.zw;float dist=length(vViewPosition);float far=smoothstep(12.,90.,dist);
float n1=vn(p*.9)-.5,n2=vn(p*.11),n3=vn(p*.021);
vec3 sd=(texture2D(tS,uv).rgb*255.-128.)/15.;vec3 mk=texture2D(tM,uv+vec2(n1,vn(p.yx*.8)-.5)*.0007).rgb;
float aa=clamp(dist*.004,.04,1.5);float road=smoothstep(-aa,aa,sd.r+n1*.12);
vec3 g=tx(tG,p,.42,far);float dry=mk.b*(.55+.6*n2);
g=mix(g,g*vec3(1.55,1.32,1.02)+vec3(.018,.014,0.),clamp(dry,0.,1.)*.8);g*=.78+.5*n3;g*=mix(.86,1.12,n2);
vec3 f=tx(tF,p,.36,far)*(.72+.5*n2);g=mix(g,vec3(dot(g,vec3(.3,.6,.1)))*vec3(1.05,1.,.8),.22);vec3 c=mix(g,f,smoothstep(.35,.65,mk.r+n1*.25));
vec3 d=tx(tD,p,.5,far);vec3 sand=d*vec3(1.55,1.5,1.36)+.05;d=mix(d,sand,smoothstep(.55,.95,mk.b*mk.g*1.3));
c=mix(c,d,smoothstep(.35,.62,mk.g+n1*.35+(n2-.5)*.3));
float shoulder=smoothstep(-1.3,-.1,sd.r+n1*1.1);c=mix(c,d*.92,shoulder*.85);
float path=smoothstep(-.6,.35,sd.g+n1*.9);c=mix(c,d*1.02,path*.92);
vec3 a=tx(tA,p,.38,far)*(.82+.3*n2);float edge=smoothstep(.9,0.,sd.r)*road;a=mix(a,d*.8,edge*.35*step(.45,n2));
c=mix(c,a,road);
float ws=smoothstep(-1.6,.1,sd.b+n1*.5);c=mix(c,vec3(.075,.062,.042),ws*.8);
gW=smoothstep(0.,.35,sd.b);gR=road;gB=dot(c,vec3(.33));
float pud=uWet*smoothstep(.52,.62,vn(p*.35)+n1*.1)*max(road,path*.7)*step(.5,1.-gW);
c*=1.-.38*uWet*(1.-gW);c=mix(c,vec3(.022,.03,.026)+.02*n2,max(gW,pud*.85));gW=max(gW,pud);
diffuseColor.rgb=c;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=mix(mix(.97,.86-.4*uWet,gR),.07,gW);')
      .replace('#include <normal_fragment_maps>', `
{vec3 dpx=dFdx(-vViewPosition),dpy=dFdy(-vViewPosition);float k=(1.-smoothstep(4.,28.,length(vViewPosition)))*(1.-gW)*.2;vec2 dH=vec2(dFdx(gB),dFdy(gB))*k;vec3 r1=cross(dpy,normal),r2=cross(normal,dpx);float det=dot(dpx,r1);vec3 gr=sign(det)*(dH.x*r1+dH.y*r2);normal=normalize(abs(det)*normal-gr);
if(gW>.01){vec2 q=vW.xz;vec3 w=vec3(vn(q*1.4+uT*.5)-.5+(vn(q*4.+uT*1.1)-.5)*.5,0.,vn(q.yx*1.5-uT*.45)-.5+(vn(q.yx*4.3-uT)-.5)*.5);normal=normalize(normal+(viewMatrix*vec4(w*.045*gW,0.)).xyz);}}`)
      .replace('#include <emissivemap_fragment>', `
if(gW>.01){vec3 vd=normalize(vViewPosition);float fr=pow(1.-max(dot(vd,normal),0.),4.);vec3 rf=reflect(-vd,normal);float up=max((vec4(rf,0.)*viewMatrix).y,0.);totalEmissiveRadiance+=mix(uSkyH,uSkyT,smoothstep(0.,.6,up))*(.05+.8*fr)*gW;}`);
  };
  const grp = new THREE.Group(), cx = 31, cz = 26, nx = D.hnx - 1, nz = D.hnz - 1;
  for (let a = 0; a < nx; a += cx) for (let b = 0; b < nz; b += cz) {
    const w = Math.min(cx, nx - a), h = Math.min(cz, nz - b), P = [], N = [], I = [];
    for (let j = 0; j <= h; j++) for (let i = 0; i <= w; i++) { const x = D.x0 + (a + i) * 10, z = D.z0 + (b + j) * 10; P.push(x, hAt(x, z), z); const n = V3(hAt(x - 5, z) - hAt(x + 5, z), 10, hAt(x, z - 5) - hAt(x, z + 5)).normalize(); N.push(n.x, n.y, n.z); }
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const o = j * (w + 1) + i; I.push(o, o + w + 1, o + 1, o + 1, o + w + 1, o + w + 2); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setIndex(I);
    const m = new THREE.Mesh(g, mat); m.receiveShadow = true; m.matrixAutoUpdate = false; grp.add(m);
  }
  const far = new THREE.Mesh(new THREE.PlaneGeometry(16000, 16000).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ color: 0x3a4a26 })); far.position.y = -1.2; grp.add(far);
  G.scene.add(grp); W.terrainMat = mat; return grp;
}
// --- разметка, рельсы
export function strips() {
  const P = [], I = [], dash = (x, z, dx, dz, l, w) => { const nx = -dz * w / 2, nz = dx * w / 2, o = P.length / 3, y = .035; P.push(x + nx, y, z + nz, x - nx, y, z - nz, x + dx * l + nx, y, z + dz * l + nz, x + dx * l - nx, y, z + dz * l - nz); I.push(o, o + 2, o + 1, o + 1, o + 2, o + 3); };
  for (const [name, w, k, q] of D.roads) { if (k !== 0 && name !== 'A2 mezgls') continue; let carry = 0; for (let i = 0; i < q.length - 2; i += 2) { const dx = q[i + 2] - q[i], dz = q[i + 3] - q[i + 1], L = Math.hypot(dx, dz), ux = dx / L, uz = dz / L; if (L < 1) continue; const hw = name === 'A2' ? w * .5 - 1.6 : w * .5 - .45; for (let s = -carry; s < L; s += 9) { if (s < 0) continue; dash(q[i] + ux * s, q[i + 1] + uz * s, ux, uz, Math.min(3.2, L - s), .13); } carry = (L - (Math.floor((L + carry) / 9) * 9 - carry)); if (name === 'A2' || name.startsWith('Ropa')) for (const e of [-1, 1]) dash(q[i] - uz * hw * e, q[i + 1] + ux * hw * e, ux, uz, L, .16); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); g.computeVertexNormals();
  const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: 0xb9b9b2, roughness: .8, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 })); m.receiveShadow = true; G.scene.add(m);
}
export { D as MAP };
