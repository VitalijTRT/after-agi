// Здания по реальным контурам: процедурные фасады, кровли, балконы, двери, вывески
import { THREE, G, V3, hash, Geo, MAT, canvasTex, clamp } from './core.js';
import { W, NOISE, hAt } from './world.js';
export const FH = 2.8, H_OF = b => ({ 0: b.lv * FH + .9, 1: b.lv * 2.7 + .5, 2: b.lv * 3.5 + .8, 3: [0, 5, 7.5, 12][b.lv], 4: 2.7, 5: 7, 6: 2.6, 7: 4.3, 8: 5.2 }[b.t]);
const PAL_ = 0, PAL = { 1: ['#d9c9a3', '#c98f5a', '#e6dfd0', '#a9b48f', '#b9a07c', '#8f5a3c', '#d6b45f', '#9db0b5', '#efe8d8', '#7f6a50'], 2: ['#e6dcc0', '#dfe2e0', '#e0cda4', '#d8c7b0'], 3: ['#a9aca8', '#8d969b', '#b4a994', '#7f8a92', '#9c9c98'], 4: ['#b3aca0', '#a29a8e'], 5: ['#a5573d'], 6: ['#7d654a', '#8f7a5c', '#6a5a48'], 7: ['#e9e6de'], 8: ['#d8d4c6'] };
const APT = ['#bdb9ae', '#cbb98f', '#c2bfb6', '#b7b2a4', '#d9bd7e', '#c9a27c', '#aebba3', '#b9b3a4'];
export const wallColor = b => b.t === 0 ? APT[(hash(b.id, 3) * APT.length) | 0] : PAL[b.t][(hash(b.id, 3) * PAL[b.t].length) | 0];
function facadeMat() {
  const m = new THREE.MeshStandardMaterial({ roughness: .9, vertexColors: true });
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, { uNight: G.u.night, uT: G.u.time, uWet: G.u.wet, tC: { value: W.tex.concrete }, tB: { value: W.tex.brick }, nB: { value: W.tex.brickN }, tP: { value: W.tex.plaster }, nP: { value: W.tex.plasterN }, uSun: G.u.sunD });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aI;attribute vec2 aU;varying vec4 vI;varying vec2 vU;varying vec3 vW,vNw;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvI=aI;vU=aU;vW=transformed;vNw=normal;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
varying vec4 vI;varying vec2 vU;varying vec3 vW,vNw;uniform float uNight,uT,uWet;uniform sampler2D tC,tB,nB,tP,nP;uniform vec3 uSun;float gls,rgh,bmp;vec3 emi,wN;
${NOISE}
float bx(vec2 p,vec2 a,vec2 b,float e){vec2 q=smoothstep(a-e,a+e,p)*(1.-smoothstep(b-e,b+e,p));return q.x*q.y;}
vec3 room(vec2 f,vec2 sz,vec3 vd,float r,out float lit){ // интерьер за стеклом
 vec3 d=vec3(vd.x,vd.y,max(vd.z,.05));float D=3.6;vec3 o=vec3(f,0.);vec3 lo=vec3(-.9,-.8,0.),hi=vec3(sz.x+.9,sz.y+.55,D);vec3 t=max((lo-o)/d,(hi-o)/d);float k=min(t.x,min(t.y,t.z));vec3 p=o+d*k;
 vec3 c=mix(vec3(.34,.30,.24),vec3(.26,.32,.34),step(.5,r));if(r>.8)c=vec3(.42,.36,.30);if(k==t.y)c=d.y>0.?vec3(.45):vec3(.24,.16,.09);else if(k==t.z)c*=.8+.2*step(.5,fract(p.x*3.));
 float fu=step(p.y,.2+r*.6)*step(fract(r*7.),fract(p.x*.31+r));if(k==t.z)c=mix(c,vec3(.13,.09,.06),fu);lit=1./(1.+k*k*.22);return c*(.12+.5*exp(-k*.55));}`)
      .replace('#include <map_fragment>', '')
      .replace('#include <color_fragment>', `
gls=0.;rgh=.92;emi=vec3(0.);bmp=0.;wN=vec3(0.,0.,1.);float T=floor(vI.x+.5),seed=floor(vI.y*2048.+.5)/2048.,L=floor(vI.w*64.+.5)/64.,H=floor(vI.z*64.+.5)/64.;vec2 u=vU;vec3 base=vColor.rgb;float px=fwidth(u.x)+fwidth(u.y)*.7+1e-4;
float mac=vn(u*.5+seed*50.),grime=texture2D(tC,u*.09+seed).r;vec3 c=base*(.80+.28*grime);
float nearB=1.-smoothstep(.02,.07,px);bool brick=(T==0.&&seed<.62)||T==7.||T==5.||(T==4.)||(T==2.&&seed<.3);
vec3 bn=texture2D(nP,u*.42+seed).xyz;if(brick){vec2 q=u/vec2(2.08,2.002)+seed;vec3 bt=mix(texture2D(tB,q).rgb,textureLod(tB,q,11.).rgb,.18+.62*smoothstep(.006,.045,px));bn=texture2D(nB,q).xyz;c=base*bt*1.72*(.90+.2*mac)*(.86+.2*grime);wN=vec3((bn.xy*2.-1.)*1.25,1.);rgh=bn.z;}else if(T!=3.){vec3 pt=texture2D(tP,u*.42+seed).rgb;c=base*pt*1.55*(.88+.24*grime);wN=vec3((bn.xy*2.-1.)*.9,1.);rgh=bn.z;}
if(brick){}
if(!brick&&T==0.){vec2 q=vec2(u.x/(L/max(1.,floor(L/3.1+.5))),(u.y-.9)/2.8);vec2 f=abs(fract(q+.5)-.5);float se=1.-smoothstep(.0,.012+px*.3,min(f.x*3.,f.y*2.8));c*=1.-.5*se*step(.9,u.y);wN.xy*=1.-se;c*=.97+.05*h21(floor(q)+seed);}
else if(T==1.&&seed>.55||T==6.){float k=T==6.?u.x/.16:u.y/.17;float f=fract(k);c*=.74+.3*smoothstep(0.,.22,f)-.12*smoothstep(.8,1.,f)*nearB;c*=.9+.18*h21(vec2(floor(k),seed));bmp=smoothstep(0.,.2,f)*nearB*.02;}
else if(T==3.){if(seed>.45){float f=fract(u.x/.22);c*=mix(1.,.80+.32*smoothstep(0.,.45,f)*smoothstep(1.,.6,f),1.-smoothstep(.05,.2,px));rgh=.6;}else{vec2 f=abs(fract(u/vec2(6.,1.8)+.5)-.5)*vec2(6.,1.8);c*=1.-.4*(1.-smoothstep(.01,.03+px,min(f.x,f.y)));}
 float ru=smoothstep(.6,.86,vn(vec2(u.x*1.7,u.y*.22)+seed*30.));c=mix(c,vec3(.30,.16,.09),ru*.45);}
c*=mix(1.,.62+.38*smoothstep(0.,2.2,u.y+mac*1.4),.75);c=mix(c,c*vec3(.86,.95,.78),smoothstep(1.6,.2,u.y)*.35);
c*=1.-.30*smoothstep(.55,.9,vn(vec2(u.x*2.3,u.y*.18)+seed*77.))*smoothstep(H-4.,H,u.y);
float pl=T==0.?.9:T==1.?.45:T==2.?.8:T==7.?.7:T==5.?.6:0.;if(u.y<pl)c=(T==7.?vec3(.36,.15,.09):mix(vec3(.36,.35,.33),vec3(.30,.2,.15),step(.7,seed)))*(.7+.4*grime);
float fh=T==0.?2.8:T==1.?2.7:T==2.?3.5:T==3.?4.2:T==5.?6.4:T==7.?3.6:T==8.?4.4:9.;float want=T==0.?3.1:T==1.?3.3:T==2.?2.6:T==3.?5.:T==5.?3.4:T==7.?3.:T==8.?4.:9.;
float nb=max(1.,floor(L/want+.5));float bw=L/nb;vec2 id=floor(vec2(u.x/bw,(u.y-pl)/fh));vec2 l=vec2(u.x-id.x*bw,(u.y-pl)-id.y*fh);float r=h21(id+floor(seed*997.)+floor(vNw.xz*3.+.5)*7.);
vec2 ws=T==0.?vec2(r>.62?2.1:1.45,1.45):T==1.?vec2(1.25,1.35):T==2.?vec2(bw*.72,2.05):T==3.?vec2(bw*.8,1.5):T==5.?vec2(1.1,3.2):T==7.?vec2(1.7,1.9):vec2(bw*.86,2.6);float sill=T==0.?.85:T==1.?.85:T==2.?.8:T==3.?2.2:T==5.?1.4:T==7.?.75:.5;
bool win=T!=4.&&T!=6.&&u.y>pl&&u.y<H-.5&&L>2.4&&bw>ws.x+.35;if(T==3.&&(L<9.||id.y<1.&&H>8.))win=false;if(T==0.&&L<13.5&&r<.55)win=false;if(T==1.&&(r<.18||u.y>H-.7))win=false;if(T==8.&&id.y>0.)win=false;if(pl+id.y*fh+sill+ws.y>H-.15)win=false;
if(T==4.){float b4=L/max(1.,floor(L/3.3+.5));if(L>7.){float i=floor(u.x/b4),x=u.x-i*b4;float r4=h21(vec2(i,seed*99.));float g4=bx(vec2(x,u.y),vec2(.35,.0),vec2(b4-.35,2.15),px);vec3 gc=r4<.3?vec3(.20,.27,.22):r4<.55?vec3(.33,.16,.11):r4<.8?vec3(.35,.37,.38):vec3(.17,.23,.33);gc*=.75+.35*vn(vec2(u.x*2.,u.y*.8)+r4*9.);gc*=1.-.5*(1.-smoothstep(.0,.03+px,abs(x-b4*.5)));gc=mix(gc,vec3(.30,.15,.08),smoothstep(.55,.9,vn(vec2(u.x*3.,u.y*1.3)))*.6);c=mix(c,gc,g4);if(g4>.5)rgh=.6;}}
if(win){vec2 o=vec2((bw-ws.x)*.5,sill);vec2 f=l-o;float in_=bx(f,vec2(0.),ws,px*.5);
  vec3 nn0=normalize(vNw),tg0=normalize(cross(nn0,vec3(0.,1.,0.)));vec3 v0=normalize(vW-cameraPosition);vec3 tv0=vec3(dot(v0,tg0),v0.y,max(-dot(v0,nn0),.12));float dp=T==3.?.2:.13;vec2 f0=f;vec2 fr2=f+tv0.xy/tv0.z*dp;float rev=0.;if(in_>.01){vec2 cl=clamp(fr2,vec2(0.),ws);vec2 ov=abs(fr2-cl);rev=step(.0005,ov.x+ov.y);if(rev>.5){float side=step(ov.y/abs(tv0.y+1e-4),ov.x/abs(tv0.x+1e-4));c=mix(vec3(dot(base,vec3(.33)))*mix(1.25,.95,side),base,.35)*(tv0.y>0.&&side<.5?.45:tv0.y<0.&&side<.5?1.1:.72);wN=vec3(0.,0.,1.);if(side<.5&&tv0.y<0.)c=vec3(.42,.42,.40)*(.7+.4*grime);}else f=fr2;}
  float shd=1.;{vec3 sl=vec3(dot(uSun,tg0),uSun.y,dot(uSun,nn0));if(sl.z>.02){vec2 so=(rev>.5?f0:f)+sl.xy/sl.z*dp*(rev>.5?.5:1.);shd=bx(so,vec2(0.),ws,.02);}}if(rev<.5)in_*=1.;float trim=bx(f,vec2(-.09,-.13),ws+vec2(.09,.05),px*.5)-in_;c=mix(c,T==1.?vec3(.86,.85,.8):c*.72,clamp(trim,0.,1.)*(T==3.?.3:.75));
 if(in_>.01&&rev<.5){float fr=.055;float n=T==0.?(ws.x>1.9?3.:2.):T==1.?2.:T==2.?3.:T==3.?5.:T==8.?3.:2.;float gx=ws.x/n;float x=mod(f.x,gx);float gy=T==5.||T==3.?.8:T==2.?1.45:9.;float y=mod(f.y,gy);
  float g=smoothstep(fr-px*.5,fr+px*.5,min(x,gx-x))*smoothstep(fr-px*.5,fr+px*.5,min(min(f.y,ws.y-f.y),gy>8.?9.:min(y,gy-y)));vec3 fc=T==3.?vec3(.2,.21,.2):h21(id*3.1+seed)<.68?vec3(.86,.87,.86):vec3(.36,.22,.13);
  vec3 vd=normalize(vW-cameraPosition),nn=normalize(vNw),tg=normalize(cross(nn,vec3(0.,1.,0.)));vec3 tv=vec3(dot(vd,tg),vd.y,-dot(vd,nn));float lit;vec3 ro=room(f,ws,tv,r,lit);
  float cu=h21(id+seed*31.);if(T<2.){float cw=cu<.35?.26:cu<.55?.5:cu<.62?1.:0.;float e=abs(f.x/ws.x-.5)*2.;float wv=.03*sin(f.x*38.);if(e>1.-cw+wv)ro=mix(vec3(.62,.58,.5),cu<.2?vec3(.55,.3,.24):vec3(.4,.48,.5),step(.5,fract(cu*13.)))*(.42+.18*sin(f.x*46.)*(1.-smoothstep(.01,.05,px)));}
  if(T==3.&&r<.4){ro=vec3(.05);if(r<.16&&vn(f*3.+r*40.)>.5)g*=1.;}
  float on=step(h21(id*1.7+seed*5.+3.),T==0.?.13:T==1.?.16:0.)*uNight;emi=vec3(1.,.52,.18)*on*lit*(.42+.10*sin(uT*7.+r*60.)*sin(uT*3.1+r*9.))*g*in_;
  if(T==3.&&r>.965)emi+=vec3(.12,.45,.7)*uNight*(.25+.1*sin(uT*2.))*g*in_;
  vec3 wc=mix(fc*(.75+.25*grime),ro,g);c=mix(c,wc*mix(1.,mix(.55,1.,shd),1.-g),in_);gls=g*in_;wN=mix(wN,vec3(0.,0.,1.),in_);}}
diffuseColor.rgb=c*(1.-.2*uWet);`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=mix(rgh-.3*uWet,.045,gls);')
      .replace('#include <normal_fragment_maps>', '{vec3 nn=normalize(vNw),tg=normalize(cross(nn,vec3(0.,1.,0.)));float k=1.-smoothstep(20.,90.,length(vViewPosition));vec3 q=wN;if(gls>.5){q=vec3((vec2(vn(vU*.9+vI.y*9.),vn(vU.yx*.8+3.))-.5)*.035+(h21(floor(vU/vec2(1.5,2.8))+vI.y)-.5)*.02,1.);k=1.;}vec3 w=normalize(tg*q.x*k+vec3(0.,1.,0.)*q.y*k+nn);if(bmp>0.&&gls<.5){vec3 dpx=dFdx(-vViewPosition),dpy=dFdy(-vViewPosition);vec2 dH=vec2(dFdx(bmp),dFdy(bmp));normal=normalize((viewMatrix*vec4(w,0.)).xyz);vec3 r1=cross(dpy,normal),r2=cross(normal,dpx);float det=dot(dpx,r1);normal=normalize(abs(det)*normal-sign(det)*(dH.x*r1+dH.y*r2)*.6);}else normal=normalize((viewMatrix*vec4(w,0.)).xyz);}')
      .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\nif(gls>.5){reflectedLight.indirectSpecular*=1.9;}')
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance+=emi;');
  };
  return m;
}
function roofMat() {
  const m = new THREE.MeshStandardMaterial({ roughness: .85, vertexColors: true });
  m.onBeforeCompile = s => {
    s.uniforms.uWet = G.u.wet; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aI;attribute vec2 aU;varying vec4 vI;varying vec2 vU;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvI=aI;vU=aU;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec4 vI;varying vec2 vU;uniform float uWet;${NOISE}`).replace('#include <color_fragment>', `
vec3 c=vColor.rgb;float px=fwidth(vU.x)+fwidth(vU.y);float n=vn(vU*.6+vI.y*40.);if(vI.x>.5){if(vI.y>.45){vec2 q=vU/vec2(.24,.34);float f=fract(q.y),g=abs(fract(q.x)-.5);c*=mix(1.,.62+.45*smoothstep(0.,.3,f)-.25*g,1.-smoothstep(.05,.25,px));}else{float g=abs(fract(vU.x/.5)-.5);c*=mix(1.,.7+.3*smoothstep(0.,.08,g),1.-smoothstep(.05,.3,px));}c=mix(c,vec3(.16,.19,.09),smoothstep(.6,.95,n)*.45);}else{c*=.75+.5*n;c*=.9+.2*h21(floor(vU/vec2(1.,8.)));}
diffuseColor.rgb=c*(1.-.25*uWet);`).replace('#include <roughnessmap_fragment>', 'float roughnessFactor=.85-.35*uWet;');
  }; return m;
}
class Buf { constructor() { this.p = []; this.n = []; this.c = []; this.u = []; this.i4 = []; this.ix = []; }
  v(x, y, z, n, c, u, v, i) { this.p.push(x, y, z); this.n.push(n.x, n.y, n.z); this.c.push(c.r, c.g, c.b); this.u.push(u, v); this.i4.push(...i); return this.p.length / 3 - 1; }
  quad(a, b, c, d, n, col, ua, ub, uc, ud, inf) { const o = this.v(...a, n, col, ...ua, inf); this.v(...b, n, col, ...ub, inf); this.v(...c, n, col, ...uc, inf); this.v(...d, n, col, ...ud, inf); this.ix.push(o, o + 1, o + 2, o, o + 2, o + 3); }
  mesh(m) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3)); g.setAttribute('aU', new THREE.Float32BufferAttribute(this.u, 2)); g.setAttribute('aI', new THREE.Float32BufferAttribute(this.i4, 4)); g.setIndex(this.ix); const o = new THREE.Mesh(g, m); o.castShadow = o.receiveShadow = true; return o; } }
export function buildAll() {
  const chunks = new Map(), fm = facadeMat(), rm = roofMat(), grp = new THREE.Group(), col = new THREE.Color(), up = V3(0, 1, 0);
  const chunk = b => { const k = Math.floor(b.cx / 260) + ',' + Math.floor(b.cz / 260); return chunks.get(k) || chunks.set(k, { f: new Buf(), r: new Buf(), g: new Geo() }).get(k); };
  for (const b of W.b) {
    const ch = chunk(b), H = b.h = H_OF(b), seed = hash(b.id, 9), n = b.p.length, y0 = b.y = 0; col.set(wallColor(b)); if (b.t === 0) b.brick = seed < .62; const wc = col.clone(); if (b.t === 0 && seed < .62) wc.set(seed < .44 ? ['#c4bfb2','#b9b6ac','#c9c1ae'][(hash(b.id,31)*3)|0] : '#b98f6e');
    const rect = n === 4, gable = rect && (b.t === 1 || b.t === 5 || b.t === 6 || (b.t === 2 && b.lv < 3 && seed > .5 && b.x1 - b.x0 < 40)); b.gable = gable;
    const top = gable ? H : H + .45;
    let ax = V3(), L1 = 0, L2 = 0, li = 0; if (rect) { const e = i => Math.hypot(b.p[(i + 1) % 4][0] - b.p[i][0], b.p[(i + 1) % 4][1] - b.p[i][1]); li = e(0) >= e(1) ? 0 : 1; L1 = e(li); L2 = e(li + 1); }
    const rh = gable ? clamp(L2 * (b.t === 5 ? .62 : b.t === 6 ? .22 : .36 + .16 * hash(b.id, 4)), .5, b.t === 5 ? 8 : 4.2) : 0;
    for (let i = 0; i < n; i++) {
      const [x0, z0] = b.p[i], [x1, z1] = b.p[(i + 1) % n], L = Math.hypot(x1 - x0, z1 - z0), N = V3((z1 - z0) / L, 0, -(x1 - x0) / L), inf = [b.t, seed, H, L];
      ch.f.quad([x0, y0 - .3, z0], [x0, top, z0], [x1, top, z1], [x1, y0 - .3, z1], N, wc, [0, -.3], [0, top], [L, top], [L, -.3], inf);
      if (gable && i % 2 !== li % 2) { const mx = (x0 + x1) / 2, mz = (z0 + z1) / 2, o = ch.f.v(x0, H, z0, N, wc, 0, H + 8, [b.t === 1 ? 6 : b.t, seed, H, 1]); ch.f.v(mx, H + rh, mz, N, wc, L / 2, H + 8 + rh, [b.t === 1 ? 6 : b.t, seed, H, 1]); ch.f.v(x1, H, z1, N, wc, L, H + 8, [b.t === 1 ? 6 : b.t, seed, H, 1]); ch.f.ix.push(o, o + 1, o + 2); }
    }
    if (gable) {
      const P = i => b.p[(li + i) % 4], a = P(0), c1 = P(1), c2 = P(2), d = P(3), ux = (c1[0] - a[0]) / L1, uz = (c1[1] - a[1]) / L1, wx = (d[0] - a[0]) / L2, wz = (d[1] - a[1]) / L2, ov = b.t === 6 ? .25 : .5, k = rh / (L2 / 2), rc = new THREE.Color(b.t === 5 ? '#4a4f52' : ['#7a3a2a', '#8c4630', '#4c4f52', '#5a5650', '#6d2f28', '#3d4a42', '#2f4a73'][(hash(b.id, 6) * 7) | 0]);
      const m0 = [(a[0] + d[0]) / 2 - ux * ov, H + rh + .12, (a[1] + d[1]) / 2 - uz * ov], m1 = [(c1[0] + c2[0]) / 2 + ux * ov, H + rh + .12, (c1[1] + c2[1]) / 2 + uz * ov], sl = Math.hypot(L2 / 2 + ov, rh), LL = L1 + ov * 2;
      for (const s of [0, 1]) { const e = s ? [d, c2, 1] : [a, c1, -1], q0 = [e[0][0] - ux * ov + wx * ov * e[2], H - k * ov + .12, e[0][1] - uz * ov + wz * ov * e[2]], q1 = [e[1][0] + ux * ov + wx * ov * e[2], H - k * ov + .12, e[1][1] + uz * ov + wz * ov * e[2]], N = V3(wx * e[2] * k, 1, wz * e[2] * k).normalize(), inf = [1, seed, H, L1]; if (s) ch.r.quad(q1, m1, m0, q0, N, rc, [LL, 0], [LL, sl], [0, sl], [0, 0], inf); else ch.r.quad(q0, m0, m1, q1, N, rc, [0, 0], [0, sl], [LL, sl], [LL, 0], inf);
        const D = V3(-N.x, -N.y, -N.z), dc = new THREE.Color('#6b5f50'); if (s) ch.r.quad(q0, m0, m1, q1, D, dc, [0, 0], [0, 0], [0, 0], [0, 0], [0, 0, 0, 0]); else ch.r.quad(q1, m1, m0, q0, D, dc, [0, 0], [0, 0], [0, 0], [0, 0], [0, 0, 0, 0]);
        const ry = Math.atan2(-uz, ux); ch.g.box((q0[0] + q1[0]) / 2, H - k * ov + .02, (q0[2] + q1[2]) / 2, LL, .16, .07, '#d8d4ca', ry); }
      if (b.t === 1 || b.t === 2) { const t = .25 + .5 * hash(b.id, 8); ch.g.box(m0[0] + (m1[0] - m0[0]) * t + wx * .8, H + rh + .1, m0[2] + (m1[2] - m0[2]) * t + wz * .8, .6, 1.5, .6, '#8a4b35', Math.atan2(-uz, ux)); }
    } else {
      const sh = b.p.map(q => new THREE.Vector2(q[0], q[1])), tri = THREE.ShapeUtils.triangulateShape(sh, []), rc = new THREE.Color(b.t === 3 ? '#7b7f80' : '#66676a'), o = ch.r.p.length / 3; for (const q of b.p) ch.r.v(q[0], H + .06, q[1], up, rc, q[0], q[1], [0, seed, H, 0]);
      for (const t of tri) { const [A, B, C2] = t.map(i => b.p[i]), cr = (B[0] - A[0]) * (C2[1] - A[1]) - (B[1] - A[1]) * (C2[0] - A[0]); if (cr > 0) ch.r.ix.push(o + t[0], o + t[2], o + t[1]); else ch.r.ix.push(o + t[0], o + t[1], o + t[2]); }
      for (let i = 0; i < n; i++) { const [x0, z0] = b.p[i], [x1, z1] = b.p[(i + 1) % n], L = Math.hypot(x1 - x0, z1 - z0); ch.g.box((x0 + x1) / 2, top + .02, (z0 + z1) / 2, L + .22, .1, .34, b.t === 3 ? '#74787a' : '#8f8f8a', Math.atan2(-(z1 - z0), x1 - x0)); }
      if (b.t === 0) for (let i = 0; i < 3; i++) { const t = (i + .5) / 3, cx = b.cx + (b.p[0][0] - b.p[2][0]) * (t - .5) * .6, cz = b.cz + (b.p[0][1] - b.p[2][1]) * (t - .5) * .6; if (rect) ch.g.box(cx, H + .7, cz, 1.1, 1.3, .7, '#9a8f84', hash(b.id, i) * .1); }
    }
    // балконы пятиэтажек и лоджии
    if (b.t === 0 && b.lv >= 3) for (let i = 0; i < n; i++) { const [x0, z0] = b.p[i], [x1, z1] = b.p[(i + 1) % n], L = Math.hypot(x1 - x0, z1 - z0); if (L < 20) continue; const nb = Math.max(1, Math.floor(L / 3.1 + .5)), bw = L / nb, ux = (x1 - x0) / L, uz = (z1 - z0) / L, nx = uz, nz = -ux, ry = Math.atan2(-uz, ux); for (let j = 0; j < nb; j++) { const kk = (j + (hash(b.id, i) * 4 | 0)) % 5; if (kk !== 1 && kk !== 3) continue; const s = (j + .5) * bw, X = x0 + ux * s, Z = z0 + uz * s; if (b.d && Math.hypot(X - b.d.x, Z - b.d.z) < 3.6) continue; for (let f = 1; f < b.lv; f++) { const y = .9 + f * FH - .12, r = hash(b.id * 7 + j, f, i), pc = ['#c9c6bc', '#b9c0b2', '#b07a55', '#8fa0a8', '#d9d2bd', '#c9c6bc'][(hash(b.id, 77) * 6) | 0]; ch.g.box(X + nx * .55, y, Z + nz * .55, 2.7, .14, 1.1, '#a8a49b', ry); ch.g.box(X + nx * 1.07, y + .56, Z + nz * 1.07, 2.7, .95, .06, r < .25 ? '#8a6a4a' : pc, ry); for (const e of [-1, 1]) ch.g.box(X + nx * .55 + ux * 1.32 * e, y + .56, Z + nz * .55 + uz * 1.32 * e, .06, .95, 1.05, pc, ry); if (r > .66) { ch.g.box(X + nx * 1.07, y + 1.8, Z + nz * 1.07, 2.7, 1.45, .03, '#7f95a0', ry); ch.g.box(X + nx * .55, y + 2.55, Z + nz * .55, 2.74, .05, 1.1, '#c8c6be', ry); } else if (r > .5) for (let q = 0; q < 3; q++) ch.g.box(X + nx * .95 + ux * (q * .5 - .6), y + 1.05, Z + nz * .95 + uz * (q * .5 - .6), .42, .4, .03, ['#c9d3da', '#b05a4c', '#dfe0d6', '#4f6a8a'][(r * 97 + q) % 4 | 0], ry); } } }
    // двери
    if (b.d) { const d = b.d, ry = Math.atan2(d.nx, d.nz), Q = (u, y, w, a, h, c, cc) => ch.g.box(d.x + d.nz * u + d.nx * w, y, d.z - d.nx * u + d.nz * w, a, h, c, cc, ry), big = b.t === 3 && b.lv > 1, ww = big ? 3.6 : b.t === 2 || b.t === 8 || b.t === 5 || b.t === 7 ? 1.9 : 1.05, hh = big ? 3.8 : b.t === 5 ? 2.7 : 2.12, dc = b.t === 3 ? '#4d5a5e' : ['#5a3c28', '#3f4a44', '#6d6a63', '#4f3428', '#2f4458', '#7a4a2c'][(hash(b.id, 12) * 6) | 0];
      if (b.t !== 4) { ch.g.bev = .012; const home = b.t === 0; Q(0, hh / 2, .02, ww + .24, hh + .12, .1, '#cfcabd'); Q(0, hh / 2 - .02, .06, ww, hh, .08, dc); if (ww > 1.5) Q(0, hh / 2, .105, .04, hh, .02, '#22221f'); Q(ww * .38, 1.05, .13, .03, .26, .05, '#b9b6aa'); if (ww < 1.5 && b.t !== 6) { if (home) { const dk = '#' + new THREE.Color(dc).multiplyScalar(.8).getHexString(); Q(0, 1.62, .105, .74, .62, .012, dk); Q(-.12, 1.62, .114, .30, .44, .012, '#1a2226'); Q(0, .72, .105, .74, .9, .012, dk); Q(ww / 2 + .30, 1.42, .06, .13, .24, .05, '#8d9294'); Q(ww / 2 + .30, 1.47, .09, .08, .03, .012, '#20282a'); } else Q(0, 1.5, .105, .4, .55, .01, '#30383a'); } Q(0, .07, .75, ww + (home ? 1.9 : .9), .18, 1.5, '#8f8b82'); if (home) Q(0, .02, 1.62, ww + 1.3, .12, .36, '#8f8b82');
        if (b.t !== 6 && b.t !== 3) { if (home) { Q(0, hh + .42, .85, ww + 2.0, .13, 1.8, '#9c988e'); Q(0, hh + .50, .85, ww + 2.08, .035, 1.88, '#4e5457'); Q(0, hh + .335, .7, .30, .05, .16, '#e4e2d6'); for (const e of [-1, 1]) { ch.g.cyl(d.x + d.nz * e * 1.35 + d.nx * 1.6, (hh + .42) / 2, d.z - d.nx * e * 1.35 + d.nz * 1.6, .035, hh + .34, '#5b6163'); Q(e * 1.35, .55, .85, .03, .03, 1.5, '#5b6163'); Q(e * 1.35, .95, .85, .035, .035, 1.5, '#5b6163'); } Q(-ww / 2 - .55, 1.5, .03, .5, .7, .04, '#c4bfae'); Q(-ww / 2 - .55, 1.62, .055, .22, .3, .004, '#e9e6da'); Q(-ww / 2 - .42, 1.36, .055, .16, .2, .004, '#d9d2b4'); } else { Q(0, hh + .38, .75, ww + 1.3, .12, 1.6, '#5a4a3c'); for (const e of [-1, 1]) Q(e * (ww / 2 + .5), hh / 2 + .1, 1.4, .09, hh + .5, .09, '#7a6d5c'); } } ch.g.bev = 0; } }
  }
  W.chunks = {}; for (const [k, c] of chunks) { const o = W.chunks[k] = []; if (c.f.p.length) o.push(c.f.mesh(fm), c.r.mesh(rm)); if (c.g.p.length) o.push(c.g.mesh()); grp.add(...o); } W.chunkOf = b => W.chunks[Math.floor(b.cx / 260) + ',' + Math.floor(b.cz / 260)];
  G.scene.add(grp); signs(); return grp;
}
export function signAt(txt, x, y, z, ry, w, h, bg, fg, font = '700 72px "Segoe UI",Arial,sans-serif') { const t = canvasTex(512, Math.round(512 * h / w), (c, W2, H2) => { c.fillStyle = bg; c.fillRect(0, 0, W2, H2); c.fillStyle = 'rgba(0,0,0,.13)'; for (let i = 0; i < 26; i++) c.fillRect(Math.random() * W2, Math.random() * H2, Math.random() * 60, 2); c.fillStyle = fg; c.font = font; c.textAlign = 'center'; c.textBaseline = 'middle'; const m = c.measureText(txt).width, k = Math.min(1, W2 * .9 / m); c.save(); c.translate(W2 / 2, H2 / 2 + 3); c.scale(k, k); c.fillText(txt, 0, 0); c.restore(); }); const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: t, roughness: .6 })); m.position.set(x, y, z); m.rotation.y = ry; G.scene.add(m); return m; }
function signs() {
  const S = (k, txt, w, h, bg, fg, y) => { const b = W.b[W.id[k]], d = b.d; signAt(txt, d.x + d.nx * .14, y, d.z + d.nz * .14, Math.atan2(d.nx, d.nz), w, h, bg, fg); };
  S('station', 'VANGAŽI', 3.4, .72, '#3a1c14', '#f2ead8', 3.35); S('shop', 'VEIKALS', 5.4, .95, '#a62b22', '#fff', 3.9); S('pharm', 'APTIEKA', 3.4, .7, '#1f7a4a', '#fff', 3.45); S('culture', 'KULTŪRAS NAMS', 6.4, .75, '#e6dcc0', '#5b3b1e', 3.9); S('school', 'VIDUSSKOLA', 5, .7, '#dfe2e0', '#23395b', 3.6); S('post', 'PASTS', 2.6, .7, '#e9b52a', '#23395b', 3.4); S('medic', 'DOKTORĀTS', 3.6, .65, '#f3f3ee', '#a62b22', 3.4); S('factory', '№ 4', 1.6, .8, '#c9c4b0', '#33332f', 5);
  // церковь: крест и окно-розетка
  const b = W.b[W.id.church], g = new Geo(), d = b.d; g.box(b.cx, 14.2, b.cz, .22, 3.4, .22, '#e8e4da'); g.box(b.cx, 14.7, b.cz, 1.5, .22, .22, '#e8e4da', Math.atan2(d.nx, d.nz)); G.scene.add(g.mesh());
}
