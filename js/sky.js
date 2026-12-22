// Небо, солнце, погода, время суток
import { THREE, G, V3, clamp, lerp, sstep } from './core.js';
import { NOISE } from './world.js';
export const Sky = { time: 7.2, day: 1, w: { cloud: .25, fog: .0, rain: 0, wind: .35 }, kind: 'clear', next: 12, flash: 0 };
export const WEATHER = { clear: { cloud: .22, fog: 0, rain: 0, wind: .3, n: 'Солнечно' }, cloudy: { cloud: .62, fog: .08, rain: 0, wind: .5, n: 'Облачно' }, rain: { cloud: .92, fog: .25, rain: .75, wind: .6, n: 'Дождь' }, fog: { cloud: .6, fog: 1, rain: 0, wind: .12, n: 'Туман' }, storm: { cloud: 1, fog: .35, rain: 1, wind: 1, n: 'Гроза' }, windy: { cloud: .45, fog: 0, rain: 0, wind: 1, n: 'Ветер' } };
const C = (h) => new THREE.Color(h), SUN = V3();
THREE.ShaderChunk.fog_fragment = `
#ifdef USE_FOG
 float fogFactor=1.0-exp(-fogDensity*fogDensity*vFogDepth*vFogDepth);vec3 fcol=fogColor;
 #if (defined(STANDARD)||defined(LAMBERT)) && NUM_DIR_LIGHTS>0
  float sa=pow(max(dot(normalize(-vViewPosition),directionalLights[0].direction),0.),6.);fcol+=directionalLights[0].color*sa*.10;
 #endif
 gl_FragColor.rgb=mix(gl_FragColor.rgb,fcol,clamp(fogFactor,0.,1.));
#endif`;
let dome, sun, hemi, rainM, pm, envRT, envT = 99, sc2, thunder = 20;
export function initSky() {
  const u = Sky.u = { sun: { value: SUN }, top: { value: C(0) }, hor: { value: C(0) }, sunC: { value: C(0) }, cloud: { value: .3 }, night: G.u.night, t: G.u.time, fl: { value: 0 }, lit: { value: C(0) }, shd: { value: C(0) } };
  dome = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 24), new THREE.ShaderMaterial({ uniforms: u, side: THREE.BackSide, depthWrite: false, depthTest: false, fog: false, vertexShader: 'varying vec3 d;void main(){d=position;vec4 p=projectionMatrix*mat4(mat3(viewMatrix))*vec4(position*100.,1.);gl_Position=p.xyww;}', fragmentShader: `varying vec3 d;uniform vec3 sun,top,hor,sunC,lit,shd;uniform float cloud,night,t,fl;${NOISE}
float fbm(vec2 p){float a=.5,s=0.;for(int i=0;i<5;i++){s+=a*vn(p);p=p*2.03+17.;a*=.5;}return s;}
void main(){vec3 v=normalize(d);float h=max(v.y,0.);vec3 c=mix(hor,top,pow(smoothstep(0.,.75,h),.62));float sd=max(dot(v,sun),0.);
c+=sunC*(pow(sd,8.)*.16+pow(sd,120.)*.5)*(1.-cloud*.7);c+=sunC*smoothstep(.99990,.99995,sd)*30.*(1.-cloud*.9);
if(night>.02&&v.y>0.){vec2 q=v.xz/(v.y+.35)*90.;vec2 i=floor(q);float s=h21(i);vec2 f=fract(q)-.5-.35*(vec2(h21(i+7.),h21(i+3.))-.5);c+=vec3(.8,.88,1.)*step(.965,s)*smoothstep(.12,.0,length(f))*night*(.4+.9*h21(i+5.))*smoothstep(0.,.25,h);float mw=fbm(v.xz*3.+v.y*2.)*smoothstep(.35,.0,abs(v.x*.7+v.z*.5));c+=vec3(.05,.06,.09)*mw*night*h;
vec3 mo=normalize(vec3(-.45,.52,-.4));float md=dot(v,mo);c+=vec3(.75,.8,.9)*smoothstep(.99945,.9996,md)*night*(.75+.25*vn(v.xy*160.));c+=vec3(.12,.15,.22)*pow(max(md,0.),60.)*night;}
if(v.y>.012){vec2 q=v.xz/(v.y+.09)*1.35+vec2(t*.006,t*.0025);float n=fbm(q);float e=1.-cloud*.92;float m=smoothstep(e*.78,e*.78+.26,n);float n2=fbm(q+sun.xz*.22);float sh=clamp((n-n2)*2.6+.58,0.,1.);vec3 cc=mix(shd,lit,sh)+sunC*pow(sd,10.)*.3;cc+=fl*vec3(.7,.75,1.);c=mix(c,cc,m*smoothstep(.012,.16,v.y)*.96);}
gl_FragColor=vec4(c,1.);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}` })); dome.frustumCulled = false; dome.renderOrder = -10; G.scene.add(dome);
  sun = Sky.sunL = new THREE.DirectionalLight(0xffffff, 3); sun.castShadow = true; const q = G.q.shadow; sun.shadow.mapSize.set(q, q); const s = G.q.shR; Object.assign(sun.shadow.camera, { left: -s, right: s, top: s, bottom: -s, near: 1, far: 260 }); sun.shadow.bias = -.00025; sun.shadow.normalBias = .018; sun.shadow.radius = 1.6; G.scene.add(sun, sun.target);
  const f = Sky.sunF = new THREE.DirectionalLight(0xffffff, 0); f.intensity = 1e-4; f.castShadow = true; f.shadow.mapSize.set(G.q.shadowF, G.q.shadowF); Object.assign(f.shadow.camera, { left: -G.q.shF, right: G.q.shF, top: G.q.shF, bottom: -G.q.shF, near: 1, far: 420 }); f.shadow.bias = -.0007; f.shadow.normalBias = .12; f.shadow.radius = 1.4; f.shadow.autoUpdate = false; f.shadow.needsUpdate = true; G.scene.add(f, f.target);
  hemi = Sky.hemi = new THREE.HemisphereLight(0xffffff, 0x445533, 1); G.scene.add(hemi); G.scene.fog = new THREE.FogExp2(0x99aabb, .0015);
  // дождь
  const n = G.q.rain, g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-.006, 0, 0, .006, 0, 0, -.006, .55, 0, .006, .55, 0], 3)); g.setIndex([0, 1, 2, 2, 1, 3]); const o = new Float32Array(n * 3); for (let i = 0; i < n * 3; i++) o[i] = Math.random(); g.setAttribute('o', new THREE.InstancedBufferAttribute(o, 3)); g.instanceCount = n;
  rainM = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { t: G.u.time, a: { value: 0 }, c: { value: C(0xffffff) }, cam: { value: V3() } }, vertexShader: `attribute vec3 o;uniform float t;uniform vec3 cam;varying float vA;void main(){vec3 b=o*vec3(26.,16.,26.);b.y=mod(b.y-t*(11.+o.x*4.),16.);b.x=mod(b.x-cam.x,26.)-13.;b.z=mod(b.z-cam.z,26.)-13.;vec3 w=vec3(cam.x+b.x,cam.y-6.+b.y,cam.z+b.z);vec3 r=normalize(vec3(viewMatrix[0][0],0.,viewMatrix[2][0]));w+=r*position.x*(1.+.12*length(b.xz));w.y+=position.y;w.x+=position.y*.12;vA=.5-.02*length(b.xz);gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);}`, fragmentShader: 'uniform float a;uniform vec3 c;varying float vA;void main(){gl_FragColor=vec4(c,a*vA);}' })); rainM.frustumCulled = false; rainM.visible = false; G.scene.add(rainM);
  pm = new THREE.PMREMGenerator(G.renderer); sc2 = new THREE.Scene(); const gd = new THREE.Mesh(new THREE.CircleGeometry(150, 24).rotateX(-Math.PI / 2), Sky.gm = new THREE.MeshBasicMaterial({ color: 0x334422, fog: false })); gd.position.y = -4; sc2.add(gd);
}
export function setWeather(k, inst) { Sky.kind = k; if (inst) Object.assign(Sky.w, WEATHER[k]); }
const K = [ // высота солнца: верх, горизонт, цвет солнца, сила
  [-.32, 0x0a1430, 0x131f3a, 0x8fa8d8, .32], [-.12, 0x16264f, 0x3a4668, 0x8fa8d8, .3], [-.02, 0x2c477c, 0xb87f62, 0xff8a4a, .35], [.08, 0x3f68a8, 0xe0a478, 0xffa563, 1.7], [.25, 0x3c74c0, 0xb7c9d8, 0xffd9a8, 3.1], [.8, 0x2f6cc2, 0xa9c8e4, 0xfff1dc, 3.9]];
export function skyColors(el) { let i = 0; while (i < K.length - 2 && el > K[i + 1][0]) i++; const a = K[i], b = K[i + 1], t = clamp((el - a[0]) / (b[0] - a[0]), 0, 1); return { top: C(a[1]).lerp(C(b[1]), t), hor: C(a[2]).lerp(C(b[2]), t), sun: C(a[3]).lerp(C(b[3]), t), i: lerp(a[4], b[4], t) }; }
export function updateSky(dt, cam) {
  const T = WEATHER[Sky.kind], w = Sky.w, k = 1 - Math.exp(-dt * .12); for (const p of ['cloud', 'fog', 'rain', 'wind']) w[p] += (T[p] - w[p]) * k;
  // 24 июня, широта 57°: восход ~4:30, закат ~22:20
  const H = (Sky.time - 13.4) / 24 * Math.PI * 2, lat = 57.09 * Math.PI / 180, de = 23.4 * Math.PI / 180, sy = Math.sin(lat) * Math.sin(de) + Math.cos(lat) * Math.cos(de) * Math.cos(H), sx = -Math.cos(de) * Math.sin(H), sz = Math.cos(de) * Math.sin(lat) * Math.cos(H) - Math.sin(de) * Math.cos(lat);
  SUN.set(sx, sy, sz).normalize(); const el = SUN.y, c = skyColors(el), grey = w.cloud * .75, lum = c.hor.r * .3 + c.hor.g * .59 + c.hor.b * .11, g = C(0).setRGB(lum, lum * 1.02, lum * 1.06);
  c.top.lerp(g.clone().multiplyScalar(.62), sstep(.4, 1, w.cloud) * .85); c.hor.lerp(g.clone().multiplyScalar(.95), sstep(.3, 1, w.cloud) * .85);
  const night = G.u.night.value = 1 - sstep(-.12, .06, el), u = Sky.u; u.top.value.copy(c.top); u.hor.value.copy(c.hor); u.sunC.value.copy(c.sun).multiplyScalar(el > -.06 ? 1 : 0); u.cloud.value = w.cloud; u.lit.value.copy(c.hor).lerp(C(0xffffff), .35 * (1 - night)).multiplyScalar(lerp(1.25, .85, w.cloud)); u.shd.value.copy(c.top).lerp(c.hor, .5).multiplyScalar(lerp(.8, .55, w.cloud));
  G.u.skyT.value.copy(c.top); G.u.skyH.value.copy(c.hor); Sky.el = el; Sky.night = night;
  // молнии
  Sky.flash *= Math.exp(-dt * 7); if (w.rain > .85 && Sky.kind === 'storm') { thunder -= dt; if (thunder < 0) { thunder = 7 + Math.random() * 16; Sky.flash = 1; const d = .6 + Math.random() * 3; setTimeout(() => G.audio?.thunder(1 / (1 + d)), d * 1000); } } u.fl.value = Sky.flash;
  const useMoon = el < -.05, dir = useMoon ? V3(-.45, .52, -.4).normalize() : V3(SUN.x, Math.max(SUN.y, .045), SUN.z).normalize(); const f = useMoon ? sstep(-.05, -.14, el) : sstep(-.05, .02, el);
  if (!Sky.dir || Sky.dir.angleTo(dir) > .0045 || Sky.force) { Sky.dir = dir.clone(); Sky.basis = new THREE.Matrix4().lookAt(dir, V3(), V3(0, 1, 0)); Sky.fT = 0; } const sdir = Sky.dir, place = (l, r, res, d, ahead) => { const s = 2 * r / res, f = ahead ? V3(0, 0, -1).applyQuaternion(G.cam.quaternion).setY(0).normalize().multiplyScalar(r * ahead) : V3(), p = V3(cam.x + f.x, cam.y - 1.2, cam.z + f.z), iv = Sky.basis.clone().transpose(), q = p.applyMatrix4(iv); q.x = Math.round(q.x / s) * s; q.y = Math.round(q.y / s) * s; q.applyMatrix4(Sky.basis); l.target.position.copy(q); l.position.copy(q).addScaledVector(sdir, d); };
  const nr = G.indoor ? Math.min(9, G.q.shR) : G.q.shR; if (sun.shadow.camera.right !== nr) { Object.assign(sun.shadow.camera, { left: -nr, right: nr, top: nr, bottom: -nr }); sun.shadow.camera.updateProjectionMatrix(); } place(sun, nr, G.q.shadow, 130, G.indoor ? .25 : .55); Sky.fT = (Sky.fT ?? 0) - 1; const sf = Sky.sunF; if (Sky.fT <= 0 || Sky.fP.distanceTo(cam) > G.q.shF * .12) { Sky.fT = G.q.shFe; Sky.fP = cam.clone(); place(sf, G.q.shF, G.q.shadowF, 220, .3); sf.shadow.needsUpdate = true; } sun.color.copy(c.sun); sun.intensity = c.i * 1.28 * f * (1 - w.cloud * w.cloud * .88) + Sky.flash * 3;
  const ind = 1; G.cloud = w.cloud; hemi.color.copy(c.top).lerp(c.hor, .55).lerp(C(0xffffff), .52); hemi.groundColor.copy(c.hor).multiplyScalar(.42).lerp(C(0x5a5a42), .45); hemi.intensity = (lerp(G.indoor ? 1.75 : 2.9, .72, night) + Sky.flash * 2) * ind * (1 - .25 * w.rain);
  const fog = G.scene.fog; fog.color.copy(c.hor); fog.density = lerp(.00085, .0021, w.cloud) + w.fog * .0135 + w.rain * .0012 + .0011 * (1 - sstep(.0, .22, Math.abs(el)));
  G.u.wind.value = w.wind; G.u.wet.value += ((w.rain > .3 ? 1 : 0) - G.u.wet.value) * (1 - Math.exp(-dt * (w.rain > .3 ? .08 : .02)));
  dome.position.copy(cam); rainM.visible = w.rain > .04 && !G.indoor; rainM.material.uniforms.a.value = w.rain * .5; rainM.material.uniforms.cam.value.copy(cam); rainM.material.uniforms.c.value.copy(c.hor).lerp(C(0xffffff), .3);
  envT += dt; if (envT > 45 || Sky.force) { envT = 0; Sky.force = 0; G.scene.remove(dome); Sky.gm.color.copy(c.hor).lerp(c.sun, .3).multiply(C(0x4d5638)).multiplyScalar(.9); sc2.add(dome); const p = dome.position.clone(); dome.position.set(0, 0, 0); const o = pm.fromScene(sc2, 0, .1, 200); G.scene.environment = o.texture; envRT?.dispose(); envRT = o; dome.position.copy(p); G.scene.add(dome); } G.scene.environmentIntensity = G.indoor ? .6 : .75;
  const xt = lerp(.86, 1.4, night) * (G.indoor ? lerp(1.65, 1.35, night) : 1); Sky.ex = Sky.ex ? lerp(Sky.ex, xt, 1 - Math.exp(-dt * 1.6)) : xt; G.renderer.toneMappingExposure = Sky.ex; Sky.sunDir = dir; G.u.sunD.value.copy(dir);
}
export function advanceTime(h) { Sky.time += h; while (Sky.time >= 24) { Sky.time -= 24; Sky.day++; } Sky.next -= h; if (Sky.next < 0) { Sky.next = 3 + Math.random() * 6; const r = Math.random(); setWeather(r < .36 ? 'clear' : r < .56 ? 'cloudy' : r < .7 ? 'rain' : r < .8 ? 'windy' : r < .9 ? (Sky.time > 2 && Sky.time < 8 ? 'fog' : 'clear') : 'storm'); } }
