// Легковые машины и фургон: кузов из гладких сечений, стёкла, фары и швы дверей рисует шейдер
import { THREE, G, Geo, V3, lerp, clamp } from './core.js';
const curve = (P, z) => { if (z <= P[0][0]) return P[0][1]; for (let i = 0; i < P.length - 1; i++) if (z <= P[i + 1][0]) { const t = (z - P[i][0]) / (P[i + 1][0] - P[i][0]); return lerp(P[i][1], P[i + 1][1], t * t * (3 - 2 * t) * .5 + t * .5); } return P[P.length - 1][1]; };
export const KIND = [
  { L: 2.25, W: .865, top: [[-2.25, .74], [-2.14, .90], [-1.6, .965], [-.9, .955], [.9, .93], [1.25, .925], [1.85, .84], [2.12, .74], [2.25, .64]], cab: [-1.62, -1.02, .10, 1.12], roof: 1.44, wr: .60, n: 5.2 },
  { L: 2.05, W: .855, top: [[-2.05, .82], [-1.98, .95], [-1.0, .955], [.8, .93], [1.15, .925], [1.7, .85], [1.94, .75], [2.05, .64]], cab: [-1.95, -1.66, .12, 1.06], roof: 1.49, wr: .61, n: 5.6 },
  { L: 2.45, W: .93, top: [[-2.45, 1.0], [-2.38, 1.06], [1.0, 1.05], [1.6, 1.02], [2.1, .92], [2.35, .80], [2.45, .68]], cab: [-2.40, -2.32, .95, 1.72], roof: 1.95, wr: .80, n: 7 }];
export function carGeo(k, lq) { // lq: упрощённая модель для дальних машин
  const K = KIND[k], { L, W } = K, pos = [], aG = [], idx = [], T = z => curve(K.top, z), put = (x, y, z, a, b, c) => { pos.push(x, y, z); aG.push(a, b, c); return pos.length / 3 - 1; };
  const grid = (nu, nv, f, flip) => { const o = pos.length / 3; for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) f(i / nu, j / nv); for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) { const a = o + i * (nv + 1) + j, b = a + nv + 1; flip ? idx.push(a, a + 1, b, b, a + 1, b + 1) : idx.push(a, b, a + 1, b, b + 1, a + 1); } };
  // контур в плане, равномерно по длине дуги; половина x>0 от зада к переду
  const N = lq ? 18 : 48, DK = lq ? 2 : 5, raw = []; for (let i = 0; i <= 600; i++) { const a = -Math.PI / 2 + i / 600 * Math.PI, c = Math.cos(a), s = Math.sin(a); raw.push([Math.pow(Math.abs(c), 2 / K.n), Math.sign(s) * Math.pow(Math.abs(s), 2 / K.n)]); } const len = [0]; for (let i = 1; i < raw.length; i++) len.push(len[i - 1] + Math.hypot((raw[i][0] - raw[i - 1][0]) * W, (raw[i][1] - raw[i - 1][1]) * L)); const plan = []; for (let i = 0, j = 0; i <= N; i++) { const t = i / N * len[600]; while (j < 599 && len[j + 1] < t) j++; const u = (t - len[j]) / (len[j + 1] - len[j] || 1); plan.push([lerp(raw[j][0], raw[j + 1][0], u), lerp(raw[j][1], raw[j + 1][1], u)]); }
  const V = [[.0, .90, .975], [.10, .965, .992], [.24, .992, 1], [.42, 1, 1], [.58, .998, .994], [.72, .992, .986], [.84, .980, .978], [.92, .962, .966], [.97, .940, .952], [1, .905, .932]].filter((_, i) => !lq || [0, 2, 5, 7, 9].includes(i));
  for (const s of [1, -1]) {
    grid(N, V.length - 1 + DK, (u, v) => { const j = Math.round(v * (V.length - 1 + DK)), p = plan[Math.round(u * N)], q = V[Math.min(j, V.length - 1)], z = p[1] * L * q[2], b = .235 + .06 * Math.pow(Math.abs(p[1]), 8), t = T(z); let x = p[0] * W * q[1], y = lerp(b, t, q[0]); if (j >= V.length) { const e = (j - V.length + 1) / DK; y = t + .035 * (1 - (1 - e) ** 2) * Math.min(1, p[0] * 2); x *= 1 - e; } put(x * s, y, z, 0, 0, 0); }, s < 0);
  }
  // остекление: бока, крыша, лобовое и заднее стекло
  const [rb, rt, ft, fb] = K.cab, wb = W * .885, wr = K.wr, R = K.roof, P = (u, v) => { const zb = lerp(rb, fb, u), zt = lerp(rt, ft, u), y0 = T(zb) - .025, e = Math.min(1, v * 1.02), z = lerp(zb, zt, e), yy = lerp(y0, R - .045, e), bow = .022 * Math.sin(v * 3.1416), end = .035 * (Math.pow(Math.abs(u * 2 - 1), 8)); return [lerp(wb, wr, e) + bow - end - .028 * Math.pow(v, 7), yy - .012 * Math.pow(v, 9), z]; };
  for (const s of [1, -1]) grid(lq ? 5 : 16, lq ? 3 : 8, (u, v) => { const p = P(u, v); put(p[0] * s, p[1], p[2], u, v, 1); }, s < 0);
  for (const e of [1, 0]) grid(lq ? 4 : 12, lq ? 2 : 7, (u, v) => { const p = P(e, v), x = (u * 2 - 1) * p[0], c = 1 - (u * 2 - 1) ** 2; put(x, p[1] + .012 * c * v, p[2] + (e ? 1 : -1) * c * lerp(.13, .05, v), u, v, e ? 2 : 3); }, !!e);
  grid(lq ? 5 : 16, lq ? 4 : 12, (u, v) => { const p = P(u, 1), t = v * 2 - 1, c = 1 - t * t, q = u * 2 - 1; put(p[0] * t, p[1] + .05 * Math.pow(c, .55) * Math.pow(1 - q ** 8, .5) + .012 * c * Math.pow(Math.abs(q), 8), p[2] + q ** 9 * c * .05, u, v, 4); }, false);
  for (let i = 0; i < idx.length; i += 3) { const v = q => V3(pos[q * 3], pos[q * 3 + 1], pos[q * 3 + 2]), a = v(idx[i]), b = v(idx[i + 1]), c = v(idx[i + 2]), n = b.clone().sub(a).cross(c.clone().sub(a)), m = a.add(b).add(c).multiplyScalar(1 / 3); m.y -= .62; m.z *= .35; if (n.dot(m) < 0) { const t = idx[i + 1]; idx[i + 1] = idx[i + 2]; idx[i + 2] = t; } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aG', new THREE.Float32BufferAttribute(aG, 3)); g.setIndex(idx); g.computeVertexNormals(); g.setAttribute('aL', new THREE.Float32BufferAttribute(new Float32Array(pos.length / 3).fill(k === 2 ? -L : L), 1));
  // колёса, номера, зеркала
  const d = new Geo(), fw = L - .85, rw = -L + .8, tyre = new THREE.LatheGeometry((lq ? [[.31, -.08], [.31, .08], [.195, .09]] : [[.195, -.085], [.24, -.10], [.285, -.10], [.308, -.075], [.312, 0], [.308, .075], [.285, .10], [.24, .10], [.195, .085]]).map(p => new THREE.Vector2(p[0], p[1])), lq ? 9 : 22), rim = new THREE.LatheGeometry((lq ? [[0, .055], [.2, .085]] : [[.03, .062], [.17, .050], [.172, .030], [.182, .062], [.200, .088], [.206, .092]]).map(p => new THREE.Vector2(p[0], p[1])), lq ? 9 : 22), rot = s => new THREE.Matrix4().makeRotationZ(-s * Math.PI / 2);
  d.box(0, .27, 0, W * 1.5, .12, L * 1.8, '#0c0d0e'); for (const z of [fw, rw]) { d.box(0, .52, z, W * 1.30, .62, .84, '#08090a'); for (const s of [-1, 1]) { const m = rot(s).setPosition(s * (W - .115), .31, z); d.kind = 0; d.add(tyre, '#141516', m); d.kind = 3; d.add(rim, '#8f9498', m); for (let i = 0; !lq && i < 10; i++) { const a = i / 10 * 6.283; d.add(new THREE.BoxGeometry(.012, .035, .075), i % 2 ? '#17181a' : '#3b3d40', new THREE.Matrix4().makeRotationX(a).multiply(new THREE.Matrix4().makeTranslation(0, .118, 0)).premultiply(new THREE.Matrix4().makeTranslation(s * (W - .115 + .056), .31, z))); } if (!lq) d.cyl(s * (W - .05), .31, z, .036, .02, '#5d6164', 0, Math.PI / 2); } }
  d.kind = 0; if (!lq) d.bev = .02; const mz = fb - .22; for (const s of [-1, 1]) { d.box(s * (W + .05), T(mz) + .10, mz, .17, .12, .07, '#1b1d20', s * .12); d.box(s * (W + .05), T(mz) + .10, mz - .037, .14, .09, .006, '#9fb0ba', s * .12); d.box(s * (W - .03), T(mz) + .05, mz + .01, .12, .03, .04, '#1b1d20'); for (const z of k === 2 ? [.55] : [.28, -.72]) d.box(s * (W + .004), .815, z, .02, .024, .15, '#24272a'); }
  d.bev = 0; d.box(0, .50, L + .004, .50, .115, .012, '#e9e9e4'); d.box(0, k === 2 ? .74 : .60, -L - .004, .50, .115, .012, '#e9e9e4'); for (const e of [[0, .50, L + .011], [0, k === 2 ? .74 : .60, -L - .011]]) { if (lq) continue; d.box(-.225, e[1], e[2], .035, .10, .002, '#1f3f8f'); for (let i = 0; i < 6; i++) d.box(-.15 + i * .062, e[1], e[2], .036 - (i % 3) * .008, .06, .002, '#1b1c1e'); }
  if (!lq) d.cyl(-.5, .25, -L + .02, .025, .16, '#6d6a66', Math.PI / 2); for (const s of [-.32, .18]) d.box(s, T(fb) + .02, fb + .07, .46, .012, .018, '#0d0e0f', -.10, -.35); return { paint: g, det: d.build(), L };
}
const GL = `
varying vec3 vC,vGg,vP;varying float vL;float hq(vec3 p){return fract(sin(dot(floor(p),vec3(12.98,78.2,37.7)))*43758.5);}
float rr(vec2 p,vec2 a,vec2 b,float r){vec2 c=(a+b)*.5,h=(b-a)*.5-r;vec2 d=abs(p-c)-h;return length(max(d,0.))+min(max(d.x,d.y),0.)-r;}
float gls,lns,dkk;`;
export function carPaint() {
  const M = G.q.ph ? THREE.MeshPhysicalMaterial : THREE.MeshStandardMaterial, m = new M({ roughness: .42, metalness: .25, side: THREE.DoubleSide, envMapIntensity: 1.25 }); if (G.q.ph) { m.clearcoat = 1; m.clearcoatRoughness = .07; }
  m.onBeforeCompile = s => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aG;attribute float aL;varying vec3 vC,vGg,vP;varying float vL;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvC=position;vGg=aG;vL=aL;vP=(modelMatrix*instanceMatrix*vec4(position,1.)).xyz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>' + GL).replace('#include <color_fragment>', `#include <color_fragment>
float van=step(vL,0.),L=abs(vL),fw=L-.85,rw=-L+.8,ax=abs(vC.x),z=vC.z,y=vC.y;gls=0.;lns=0.;dkk=0.;vec2 px=vec2(fwidth(z)+fwidth(y),0.);float aa=max(px.x,.002);
if(vGg.z<.5){float wd=min(length(vec2(z-fw,y-.31)),length(vec2(z-rw,y-.31)));if(ax>.52&&wd<.385)discard;dkk=smoothstep(.425+aa,.42,wd)*step(.52,ax)*.35;
 float side=smoothstep(.70,.78,ax)*step(abs(z),L*.93);float fd=van>.5?1.18:1.02,md=van>.5?.12:-.10,rd=van>.5?-9.:-1.02;
 float ln=min(abs(z-md),min(abs(z-fd),abs(z-rd)));float dr=step(.33,y)*step(min(rd,md)-.01,z)*step(z,fd+.01);ln=max(ln,0.);float gap=smoothstep(.0045+aa*.6,.0045,ln)*dr;gap=max(gap,smoothstep(.0045+aa*.6,.0045,abs(y-.335))*step(max(rd,-L+1.2),z)*step(z,min(fd,L-1.25)));
 gap*=side;float hood=smoothstep(.0045+aa*.6,.0045,abs(ax-(.70-.05*smoothstep(1.,L,z))))*step(van>.5?1.75:1.12,z)*step(z,L-.16)*step(.72,y);gap=max(gap,hood);
 if(van<.5&&L>2.2)gap=max(gap,smoothstep(.0045+aa*.6,.0045,abs(ax-.68))*step(z,-1.66)*step(.86,y));dkk=max(dkk,gap*.85);
 dkk=max(dkk,side*smoothstep(.022+aa,.022,abs(y-.545))*.55*step(min(length(vec2(z-fw,y-.31)),9.),9.));
 float ft=step(L-.42,z),bk=step(z,-L+.38);
 float hl=rr(vec2(ax,y),vec2(.44,.585),vec2(.80,.715),.035);float lw=smoothstep(aa,-aa,hl)*ft;float ref=.6+.4*sin(ax*180.)*sin(y*150.);lns=lw;diffuseColor.rgb=mix(diffuseColor.rgb,mix(vec3(.42,.45,.47),vec3(.80,.83,.84),ref*smoothstep(.0,.05,-hl)),lw);
 float tl=van>.5?rr(vec2(ax,y),vec2(.72,.62),vec2(.93,1.02),.03):rr(vec2(ax,y),vec2(.50,.68),vec2(.86,.84),.03);float tw=smoothstep(aa,-aa,tl)*bk;lns=max(lns,tw);diffuseColor.rgb=mix(diffuseColor.rgb,(y<.72?vec3(.50,.20,.03):vec3(.36,.012,.012))*(.6+.4*step(.5,fract(ax*40.))),tw);
 float gr=smoothstep(aa,-aa,rr(vec2(ax,y),vec2(-.4,.605),vec2(.36,.695),.02))*ft;dkk=max(dkk,gr*(.72+.25*step(.45,fract(y*46.))));
 float bp=smoothstep(aa,-aa,rr(vec2(ax,y),vec2(-.6,.31),vec2(.52,.42),.03))*ft;dkk=max(dkk,bp*.92);
 dkk=max(dkk,smoothstep(.006+aa,.006,abs(y-.555))*(ft+bk)*.7);dkk=max(dkk,smoothstep(.30,.26,y)*.8);
}else{vec2 g=vGg.xy;float a2=max(fwidth(g.x)+fwidth(g.y),.004),d=9.;
 if(vGg.z<1.5){float b1=van>.5?.72:.335,b2=van>.5?9.:.64;d=van>.5?rr(g,vec2(.745,.10),vec2(.965,.86),.03):min(min(rr(g,vec2(.035,.10),vec2(b1-.018,.86),.03),rr(g,vec2(b1+.008,.10),vec2(b2-.012,.86),.02)),rr(g,vec2(b2+.012,.10),vec2(.965,.86),.02));}
 else if(vGg.z<2.5)d=rr(g,vec2(.045,.05),vec2(.955,.93),.05);else if(vGg.z<3.5)d=van>.5?min(rr(g,vec2(.07,.28),vec2(.47,.80),.04),rr(g,vec2(.53,.28),vec2(.93,.80),.04)):rr(g,vec2(.07,.14),vec2(.93,.90),.05);
 gls=smoothstep(a2,-a2,d);dkk=smoothstep(.022+a2,.022-a2,d)*(1.-gls)*.92;diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.012,.016,.017),gls);
 if(vGg.z>1.5&&vGg.z<2.5)diffuseColor.rgb+=vec3(.05,.047,.04)*gls*smoothstep(.0,.25,g.y)*smoothstep(.62,.5,length((g-vec2(.32,0.))*vec2(1.3,.75)))*.7;}
float du=smoothstep(.85,.22,y)*.42+.09+.06*hq(vP*40.)+.10*smoothstep(.35,.9,normalize(vNormal).y);du*=1.-.55*gls;diffuseColor.rgb=mix(diffuseColor.rgb*(1.-dkk),vec3(.27,.245,.20),du*.42*(1.-lns*.5));if(!gl_FrontFacing)diffuseColor.rgb=vec3(.01);`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=mix(mix(.40,.75,dkk),.05,max(gls,lns*.6))+du*.30;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor=.25*(1.-dkk)*(1.-gls)*(1.-lns);').replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\n#ifdef USE_CLEARCOAT\nmaterial.clearcoat*=(1.-dkk)*(1.-du);material.clearcoatRoughness=clamp(.06+du*.35,.05,1.);\n#endif');
  }; return m;
}
