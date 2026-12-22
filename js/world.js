// Карта Вангажи: рельеф, дороги, вода, столкновения. Данные: OpenStreetMap (ODbL)
import { THREE, G, clamp, lerp, V3, getImg, getTex, getBlob, pixels, sstep } from './core.js';
import { U, SSR } from './gfx.js';
export const W = {};
let cls, sdf, hgt, D, CW, CH, SW, SH;
export async function loadWorld(step) {
  D = JSON.parse(await (await getBlob('data/world.json')).text()); W.d = D; step();
  const [ci, si, hi] = await Promise.all([getImg('data/cls.png'), getImg('data/sdf.png'), getImg('data/height.png')]); step();
  const cp = pixels(ci); CW = ci.width; CH = ci.height; cls = new Uint8Array(CW * CH); for (let i = 0; i < cls.length; i++) cls[i] = Math.round(cp[i * 4] / 18);
  for (let j = 0; j < CH; j++) for (let i = 0; i < CW; i++) { const x = D.x0 + i / CW * D.w, z = D.z0 + j / CH * D.h; if (cls[j * CW + i] === 5 && x > -460 && x < 700 && z > -470 && z < 560 && z < 560 - (x + 200) * .42) cls[j * CW + i] = 4; }
  const sp = pixels(si); SW = si.width; SH = si.height; sdf = new Uint8Array(SW * SH * 3); for (let i = 0; i < SW * SH; i++) { sdf[i * 3] = sp[i * 4]; sdf[i * 3 + 1] = sp[i * 4 + 1]; sdf[i * 3 + 2] = sp[i * 4 + 2]; }
  const hp = pixels(hi); hgt = new Float32Array(D.hnx * D.hnz); for (let i = 0; i < hgt.length; i++) hgt[i] = hp[i * 4] / 25; step();
  // маска покрытия: R лес, G голый грунт, B сухой луг/песок
  const mw = 1024, mh = Math.round(CH / 2), m = new Uint8Array(mw * mh * 4), T = { 0: [0, 0, 0], 1: [255, 0, 40], 2: [60, 20, 170], 3: [0, 0, 60], 4: [0, 16, 60], 5: [0, 10, 215], 6: [0, 175, 0], 7: [0, 60, 0], 8: [0, 255, 255], 9: [0, 215, 90], 10: [0, 0, 0], 11: [0, 0, 0], 12: [40, 30, 130] };
  for (let y = 0; y < mh; y++) for (let x = 0; x < mw; x++) { let r = 0, g = 0, b = 0; for (let k = 0; k < 4; k++) { const t = T[cls[Math.min(CH - 1, y * 2 + (k >> 1)) * CW + x * 2 + (k & 1)]] || T[0]; r += t[0]; g += t[1]; b += t[2]; } const o = (y * mw + x) * 4; m[o] = r / 4; m[o + 1] = g / 4; m[o + 2] = b / 4; const tx = D.x0 + (x + .5) / mw * D.w, tz = D.z0 + (y + .5) / mh * D.h; m[o + 3] = tx > -460 && tx < 980 && tz > -480 && tz < 540 - (tx + 200) * .52 ? 255 : 0; }
  W.maskTex = new THREE.DataTexture(m, mw, mh); W.maskTex.minFilter = W.maskTex.magFilter = THREE.LinearFilter; W.maskTex.needsUpdate = true;
  W.hTex = new THREE.DataTexture(new Uint8Array(D.hnx * D.hnz * 4).map((_, i) => i % 4 == 3 ? 255 : clamp(hgt[i >> 2] * 25, 0, 255)), D.hnx, D.hnz); W.hTex.minFilter = W.hTex.magFilter = THREE.LinearFilter; W.hTex.needsUpdate = true;
  W.tex = {}; const d = 'tex/' + (G.q.tex === '2k' ? '2k/' : '1k/'); await Promise.all(['grass', 'forest', 'asphalt', 'dirt', 'brick', 'plaster', 'bark'].flatMap(k => [getTex(d + k + '.webp').then(t => { W.tex[k] = t; return step(); }), getTex(d + k + '_n.webp', { linear: 1 }).then(t => { t.anisotropy = Math.min(4, G.q.aniso || 4); W.tex[k + 'N'] = t; })])); W.tex.birch = await getTex('tex/birch.jpg'); W.tex.concrete = await getTex('tex/concrete.jpg'); step();
  indexBuildings(); yardPaths();
  const rg = new Uint8Array(SW * SH * 4); for (let i = 0, n = SW * SH; i < n; i++) { rg[i * 4] = sdf[i * 3]; rg[i * 4 + 1] = sdf[i * 3 + 1]; rg[i * 4 + 2] = sdf[i * 3 + 2]; rg[i * 4 + 3] = 255; }
  W.sdfTex = new THREE.DataTexture(rg, SW, SH); W.sdfTex.minFilter = W.sdfTex.magFilter = THREE.LinearFilter; W.sdfTex.needsUpdate = true;
}
// мощёные дорожки: от подъезда вдоль фасада и к ближайшей улице
function yardPaths() {
  const px = D.w / SW, pz = D.h / SH, stamp = (x0, z0, x1, z1, hw) => { const ex = x1 - x0, ez = z1 - z0, L2 = ex * ex + ez * ez + 1e-6, m = hw + 5; for (let j = Math.floor((Math.min(z0, z1) - m - D.z0) / pz); j <= (Math.max(z0, z1) + m - D.z0) / pz; j++) for (let i = Math.floor((Math.min(x0, x1) - m - D.x0) / px); i <= (Math.max(x0, x1) + m - D.x0) / px; i++) { if (i < 0 || j < 0 || i >= SW || j >= SH) continue; const x = D.x0 + (i + .5) * px, z = D.z0 + (j + .5) * pz, t = clamp(((x - x0) * ex + (z - z0) * ez) / L2, 0, 1), d = Math.hypot(x - x0 - ex * t, z - z0 - ez * t), o = (j * SW + i) * 3 + 1, v = clamp(Math.round(128 + 15 * (hw - d)), 0, 255); if (v > sdf[o]) sdf[o] = v; } };
  const clear = (x0, z0, x1, z1) => { const L = Math.hypot(x1 - x0, z1 - z0); for (let s = 0; s <= L; s += 1.5) { const x = x0 + (x1 - x0) * s / L, z = z0 + (z1 - z0) * s / L; for (const b of nearB(x, z)) if (polyDist(b.p, x, z).d < 1.6) return false; } return true; };
  for (const b of W.b) { const d = b.d; if (!d || ![0, 2, 3].includes(b.t) || d.x < -460 || d.x > 980 || d.z < -480 || d.z > 540) continue; const X = d.x + d.nx * 4.4, Z = d.z + d.nz * 4.4; stamp(d.x + d.nx * .3, d.z + d.nz * .3, X, Z, 1.0); if (b.t === 0) for (const s of [-1, 1]) for (let l = 30; l > 6; l -= 4) { const x = X + d.nz * s * l, z = Z - d.nx * s * l, q = polyDist(b.p, x, z); if (q.d > 2.5 && q.d < 6 && clear(X, Z, x, z)) { stamp(X, Z, x, z, .85); break; } }
    if (roadD(X, Z) > -2) continue; let best = null; for (let R = 3; R < 60 && !best; R += 2) for (let k = 0; k < 32; k++) { const a = k / 32 * 6.2832, x = X + Math.sin(a) * R, z = Z + Math.cos(a) * R; if (roadD(x, z) > -1.2 && clear(X, Z, x, z)) { best = [x, z]; break; } } if (best) stamp(X, Z, best[0], best[1], .95); }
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
  const mat = new THREE.MeshStandardMaterial({ roughness: 1 }), t = W.tex;
  mat.onBeforeCompile = s => {
    Object.assign(s.uniforms, { tS: { value: W.sdfTex }, tM: { value: W.maskTex }, tG: { value: t.grass }, tF: { value: t.forest }, tA: { value: t.asphalt }, tD: { value: t.dirt }, nG: { value: t.grassN }, nF: { value: t.forestN }, nA: { value: t.asphaltN }, nD: { value: t.dirtN }, uO: { value: new THREE.Vector4(D.x0, D.z0, D.w, D.h) }, uT: G.u.time, uWet: G.u.wet, uSkyT: G.u.skyT, uSkyH: G.u.skyH, tPrev: U.tPrev, uPVP: U.uPVP, uSsr: U.uSsr });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvW=(modelMatrix*vec4(transformed,1.)).xyz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
varying vec3 vW;uniform sampler2D tS,tM,tG,tF,tA,tD,nG,nF,nA,nD;uniform vec4 uO;uniform float uT,uWet;uniform vec3 uSkyT,uSkyH;float gW,gRo;vec3 gN;
${NOISE}${SSR}
// два слоя с поворотом прячут повторение
void lay(sampler2D t,sampler2D n,vec2 p,float s,float k,out vec3 c,out vec3 m){vec2 a=p*s,b=vec2(p.y*.81-p.x*.59,p.x*.81+p.y*.59)*s*.73+.37;vec3 c1=texture2D(t,a).rgb,c2=texture2D(t,b).rgb;vec3 n1=texture2D(n,a).xyz,n2=texture2D(n,b).xyz;float h1=dot(c1,vec3(.5))+k,h2=dot(c2,vec3(.5))+1.-k,w=smoothstep(-.12,.12,h1-h2);c=mix(c2,c1,w);vec2 q=n2.xy*2.-1.;q=vec2(q.x*-.59+q.y*.81,q.x*.81+q.y*.59);m=vec3(mix(q,n1.xy*2.-1.,w),mix(n2.z,n1.z,w));}`)
      .replace('#include <map_fragment>', `
vec2 p=vW.xz;vec2 uv=(p-uO.xy)/uO.zw;float dist=length(vViewPosition),far=smoothstep(18.,120.,dist);
float n1=vn(p*.9)-.5,n2=vn(p*.11),n3=vn(p*.021),n4=vn(p*.33+9.);
vec3 sd=(texture2D(tS,uv).rgb*255.-128.)/15.;vec4 mk=texture2D(tM,uv+vec2(n1,vn(p.yx*.8)-.5)*.0007);
float aa=clamp(dist*.004,.02,1.5);float road=smoothstep(-aa,aa,sd.r+n1*.05);
vec3 g,gm,f,fm,d,dm,a,am;lay(tG,nG,p,.55,smoothstep(.3,.7,n4),g,gm);
float dry=mk.b*(.5+.65*n2);vec3 gl0=vec3(dot(g,vec3(.3,.6,.1)));g=mix(g,gl0*vec3(1.42,1.22,.72),clamp(dry,0.,1.)*.62);g*=vec3(1.45,1.16,1.30);g*=.80+.42*n3;g*=mix(.84,1.14,n2);g=mix(g,g*vec3(1.12,1.02,.8),smoothstep(.55,.8,n4)*.5);
vec3 c=g,m=gm;float wf=smoothstep(.35,.65,mk.r+n1*.25);if(wf>.01){lay(tF,nF,p,.5,smoothstep(.3,.7,n2),f,fm);f*=.78+.5*n4;c=mix(c,f,wf);m=mix(m,fm,wf);}
lay(tD,nD,p,.62,smoothstep(.3,.7,n4),d,dm);d*=.8+.4*n2;vec3 sand=mix(d,vec3(dot(d,vec3(.4,.4,.2)))*vec3(1.9,1.72,1.36),.9);float ws=smoothstep(.55,.95,mk.b*mk.g*1.3);d=mix(d,sand,ws);dm.xy*=1.-.75*ws;
float wd=smoothstep(.35,.62,mk.g+n1*.35+(n2-.5)*.3);float town=mk.a*step(-4.,sd.r);
float shoulder=smoothstep(-1.1,-.1,sd.r+n1*1.0+(n4-.5)*.8)*(1.-.0*town);wd=max(wd,shoulder*.9);float path=smoothstep(-.5,.35,sd.g+n1*.9)*(1.-step(.5,mk.a));wd=max(wd,path*.94);c=mix(c,d,wd);m=mix(m,dm,wd);
float ro=mix(.94,m.z,.7);
if(mk.a>.5){ // тротуар и бордюр
 float e=.012+dist*.0016;float sw=smoothstep(-1.95-e,-1.95+e,sd.r)*(1.-smoothstep(-.34-e,-.34+e,sd.r));float pw=smoothstep(-.12-e,.02+e,sd.g)*(1.-smoothstep(-.6,-.3,sd.r));float pe=smoothstep(-.30-e,-.24,sd.g)*(1.-pw);c=mix(c,vec3(.17,.165,.155)*(.8+.4*n4),pe*.75);sw=max(sw,pw);if(sw>.01){vec2 q=p/vec2(.2,.1);float rw=floor(q.y);q.x+=.5*mod(rw,2.);vec2 b=abs(fract(q)-.5);float j=smoothstep(.5,.44,b.x)*smoothstep(.5,.40,b.y);float hv=h21(floor(q));float lod=1.-smoothstep(6.,26.,dist);vec3 pv=mix(vec3(.23,.225,.215),vec3(.29,.27,.25),hv)*(.8+.4*n4);pv=mix(pv*.93,pv*mix(.42,1.,j),lod);pv=mix(pv,g*.7,smoothstep(.62,.8,n4+n1*.4)*(1.-j*lod)*.8);c=mix(c,pv,sw);m=mix(m,vec3((h21(floor(q)+3.)-.5)*.10,(hv-.5)*.10,.8)+vec3(sign(fract(q)-.5)*(1.-j)*.3,0.)*lod,sw);ro=mix(ro,.86,sw);}
 float cb=smoothstep(-.34-e,-.34+e,sd.r)*(1.-smoothstep(-.17-e,-.17+e,sd.r));vec3 cu=vec3(.33,.325,.31)*(.75+.5*vn(p*7.))*(1.-.6*(1.-smoothstep(.0,.03,abs(fract(dot(p,vec2(.7,.7)))-.5))));c=mix(c,cu,cb);m=mix(m,vec3(0.,0.,.8),cb);float gut=smoothstep(-.17,-.12,sd.r)*(1.-smoothstep(-.02,.35,sd.r));c*=1.-.38*gut;}
if(road>.01){lay(tA,nA,p,.72,smoothstep(.35,.65,n4),a,am);a*=vec3(1.16,1.09,.98)*(.86+.34*n2);float tr=smoothstep(.35,.0,abs(sd.r-1.2))*.10;a*=1.-tr;float pt=smoothstep(.70,.72,vn(p*vec2(.17,.23)+4.));a=mix(a,a*.72,pt);float edge=smoothstep(.7,0.,sd.r);a=mix(a,d*.75,edge*.4*step(.5,n2)*(1.-mk.a));c=mix(c,a,road);m=mix(m,am,road);ro=mix(ro,am.z,road);}
float wt=smoothstep(-1.4,.1,sd.b+n1*.5);c=mix(c,vec3(.075,.062,.042)*(.7+.6*n4),wt*.85);
gW=smoothstep(0.,.35,sd.b);float hp=vn(p*.35)+n1*.10+(n4-.5)*.12;
float dmp=smoothstep(.70,.80,hp)*road*(1.-uWet);float pud=max(uWet*smoothstep(.50,.60,hp)*max(road,max(path*.7,wd*.5)),dmp*.0);
float wet=max(uWet,dmp*.7);c*=1.-.45*wet*(1.-gW);ro=mix(ro,ro*.42,wet*(.35+.65*max(road,wd)));c=mix(c,vec3(.016,.021,.018)+.02*n2,gW);c=mix(c,c*.55,pud);gW=max(gW,pud);gRo=mix(ro,.045,gW);gN=m;
c*=mix(1.,.94+.12*n1,1.-far);diffuseColor.rgb=c;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=clamp(gRo,.04,1.);')
      .replace('#include <normal_fragment_maps>', `
{float k=(1.-gW)*mix(1.15,.35,far);vec3 nw=normalize((vec4(normal,0.)*viewMatrix).xyz);nw=normalize(nw+vec3(gN.x*k,0.,gN.y*k));
if(gW>.01){vec2 q=vW.xz;float lk=smoothstep(.2,.6,(texture2D(tS,(q-uO.xy)/uO.zw).b*255.-128.)/15.);vec3 w=vec3(vn(q*1.4+uT*.5)-.5+(vn(q*4.+uT*1.1)-.5)*.5,0.,vn(q.yx*1.5-uT*.45)-.5+(vn(q.yx*4.3-uT)-.5)*.5);nw=normalize(mix(nw,vec3(0.,1.,0.),gW)+w*mix(.012+.05*uWet*step(.5,fract(uT*3.+h21(floor(q*3.)))),.05,lk)*gW);}
normal=normalize((viewMatrix*vec4(nw,0.)).xyz);}`)
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
{float wr=max(gW,uWet*max(0.,.75-gRo));if(wr>.02&&dist<140.){vec3 nw=normalize((vec4(normal,0.)*viewMatrix).xyz),vw=normalize(vW-cameraPosition),rw=reflect(vw,nw);rw.y=abs(rw.y)+.004;float fr=.02+.98*pow(1.-max(dot(-vw,nw),0.),5.);vec3 sk=mix(uSkyH,uSkyT,smoothstep(0.,.55,rw.y));vec4 sr=ssr(vW+vec3(0.,.02,0.),rw,h21(gl_FragCoord.xy));vec3 rf=mix(sk,sr.rgb,sr.a);reflectedLight.indirectSpecular=mix(reflectedLight.indirectSpecular,rf*min(1.,fr*1.25+.015),wr);}}`);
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
