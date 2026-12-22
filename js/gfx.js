// Рендер: HDR-буфер, каскадные тени, затенение углов (AO), свечение, лучи, экранные отражения, цветокоррекция
import { THREE, G, V3, clamp } from './core.js';
const C = THREE.ShaderChunk;
// --- два каскада теней одного солнца: ближний чёткий, дальний широкий
{ const s = C.lights_fragment_begin, a = s.indexOf('#if ( NUM_DIR_LIGHTS > 0 ) && defined( RE_Direct )'), b = s.indexOf('#if ( NUM_RECT_AREA_LIGHTS > 0 )'); C.lights_fragment_begin = s.slice(0, a) + `
#if ( NUM_DIR_LIGHTS > 0 ) && defined( RE_Direct )
 { DirectionalLight directionalLight = directionalLights[ 0 ]; getDirectionalLightInfo( directionalLight, directLight );
 #if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 1
  if ( receiveShadow ) { vec3 sc = vDirectionalShadowCoord[ 0 ].xyz / vDirectionalShadowCoord[ 0 ].w; vec2 e = abs( sc.xy - .5 ); float w = smoothstep( .42, .49, max( e.x, e.y ) ), s0 = 1., s1 = 1.;
   DirectionalLightShadow d0 = directionalLightShadows[ 0 ], d1 = directionalLightShadows[ 1 ];
   if ( w < 1. ) s0 = getShadow( directionalShadowMap[ 0 ], d0.shadowMapSize, d0.shadowIntensity, d0.shadowBias, d0.shadowRadius, vDirectionalShadowCoord[ 0 ] );
   if ( w > 0. ) s1 = getShadow( directionalShadowMap[ 1 ], d1.shadowMapSize, d1.shadowIntensity, d1.shadowBias, d1.shadowRadius, vDirectionalShadowCoord[ 1 ] );
   directLight.color *= mix( s0, s1, w ); }
 #endif
 RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight ); }
#endif
` + s.slice(b); }
export const U = { tPrev: { value: null }, uPVP: { value: new THREE.Matrix4() }, uSsr: { value: 0 }, uNW: { value: 0 }, uWin: { value: Array.from({ length: 5 }, () => new THREE.Vector4()) }, uWinN: { value: Array.from({ length: 5 }, () => new THREE.Vector4()) }, uWinR: { value: Array.from({ length: 5 }, () => new THREE.Vector4()) }, uWinC: { value: new THREE.Color() }, uLoc: { value: new THREE.Vector4() }, uLoc2: { value: new THREE.Vector4() } };
// экранные отражения по прошлому кадру: мировые точка и направление
export const SSR = `
uniform sampler2D tPrev;uniform mat4 uPVP;uniform float uSsr;
vec4 ssr(vec3 p,vec3 r,float j){if(uSsr<.5)return vec4(0.);float t=.12+.2*j,st=uSsr>1.5?1.22:1.42;vec2 uv;float hit=0.,pt=0.;for(int i=0;i<30;i++){if(uSsr<1.5&&i>15)break;pt=t;t=t*st+.05;vec4 c=uPVP*vec4(p+r*t,1.);if(c.w<.1)break;uv=c.xy/c.w*.5+.5;if(uv.x<0.||uv.x>1.||uv.y<0.||uv.y>1.)break;float d=texture2D(tPrev,uv).a,df=c.w-d;if(df>0.&&df<(t-pt)*1.6+.25){float a=pt,b=t;for(int k=0;k<4;k++){float m=(a+b)*.5;vec4 q=uPVP*vec4(p+r*m,1.);vec2 v=q.xy/q.w*.5+.5;if(q.w>texture2D(tPrev,v).a){b=m;uv=v;}else a=m;}hit=1.;break;}}
if(hit<.5)return vec4(0.);vec2 e=smoothstep(vec2(0.),vec2(.12),uv)*(1.-smoothstep(vec2(.88),vec2(1.),uv));return vec4(min(texture2D(tPrev,uv).rgb,vec3(6.)),e.x*e.y);}`;
// свет из окон для интерьерных материалов: мягкий рассеянный + отражение окна в глянце
export function indoorize(m, o = {}) {
  const prev = m.onBeforeCompile, gloss = o.ssr;
  m.onBeforeCompile = (s, r) => {
    prev?.call(m, s, r); for (const k of ['uNW', 'uWin', 'uWinN', 'uWinR', 'uWinC', 'uLoc', 'uLoc2']) s.uniforms[k] = U[k]; if (gloss) for (const k of ['tPrev', 'uPVP', 'uSsr']) s.uniforms[k] = U[k];
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWi;').replace('#include <project_vertex>', '#include <project_vertex>\n{vec4 wi=vec4(transformed,1.);\n#ifdef USE_INSTANCING\nwi=instanceMatrix*wi;\n#endif\nvWi=(modelMatrix*wi).xyz;}');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vWi;uniform int uNW;uniform vec4 uWin[5],uWinN[5],uWinR[5],uLoc,uLoc2;uniform vec3 uWinC;' + (gloss ? SSR : '')).replace('#include <lights_fragment_maps>', '#include <lights_fragment_maps>\nif(uNW>0){irradiance*=.10;\n#if defined(USE_ENVMAP)&&defined(STANDARD)\niblIrradiance*=.10;radiance*=.10;\n#ifdef USE_CLEARCOAT\nclearcoatRadiance*=.2;\n#endif\n#endif\n}').replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
if(uNW>0){vec3 nw=normalize((vec4(normal,0.)*viewMatrix).xyz),vw=normalize(vWi-cameraPosition),rw=reflect(vw,nw);vec2 dl=vWi.xz-uLoc.xy;vec2 lp=vec2(uLoc2.x*(uLoc.z*dl.x-uLoc.w*dl.y),uLoc.w*dl.x+uLoc.z*dl.y);vec3 E=vec3(0.),Sp=vec3(0.);float rg=material.roughness;float fr=.04+.96*pow(1.-max(dot(-vw,nw),0.),5.);
for(int i=0;i<5;i++){if(i>=uNW)break;vec3 d=uWin[i].xyz-vWi;float d2=dot(d,d);vec3 l=d/sqrt(d2);float A=4.*uWin[i].w*uWinN[i].w;vec4 R=uWinR[i];vec2 q=max(max(R.xy-lp,lp-R.zw),0.);float rm=mix(.20,1.,exp(-dot(q,q)*22.));float cs=max(dot(nw,l)*.8+.2,0.),cw=max(dot(-l,uWinN[i].xyz),0.)*.85+.15;E+=uWinC*(A*cs*cw/(d2+A*.55)+.075)*rm;
 float dn=dot(rw,uWinN[i].xyz);if(dn<-.02){float t=dot(uWin[i].xyz-vWi,uWinN[i].xyz)/dn;if(t>0.){vec3 h=vWi+rw*t-uWin[i].xyz;float bl=.03+rg*rg*t*.9;float hx=abs(dot(h,vec3(uWinN[i].z,0.,-uWinN[i].x)));float mk=(1.-smoothstep(uWin[i].w-bl,uWin[i].w+bl,hx))*(1.-smoothstep(uWinN[i].w-bl,uWinN[i].w+bl,abs(h.y)));mk*=1.-.75*exp(-hx*hx*900.);Sp+=uWinC*mk*rm/(1.+rg*rg*14.);}}}
reflectedLight.indirectDiffuse+=E*diffuseColor.rgb*uLoc2.y;reflectedLight.indirectSpecular+=Sp*fr*uLoc2.z;
${gloss ? 'vec4 sr=ssr(vWi+nw*.01,rw,fract(sin(dot(gl_FragCoord.xy,vec2(12.98,78.2)))*43758.5));reflectedLight.indirectSpecular=mix(reflectedLight.indirectSpecular,sr.rgb*fr*1.6,sr.a*(1.-smoothstep(.25,.75,rg)));' : ''}}`);
  }; m.customProgramCacheKey = () => (o.key || m.uuid) + (gloss ? 'g' : ''); return m;
}
let rt, half, ao, ao2, bl = [], quad, cam, sc, M = {}, ready;
const FS = 'varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}', mk = (f, u, d = {}) => new THREE.ShaderMaterial({ vertexShader: FS, fragmentShader: f, uniforms: u, defines: d, depthTest: false, depthWrite: false, toneMapped: false }), T = () => ({ value: null });
export function initGfx() {
  if (!G.q.post) return; quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); quad.frustumCulled = false; sc = new THREE.Scene(); sc.add(quad); cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); const LD = `uniform vec2 nf;float ld(float d){return nf.x*nf.y/(nf.y-d*(nf.y-nf.x));}`;
  M.half = mk(`varying vec2 v;uniform sampler2D tC,tD;${LD}void main(){vec3 c=texture2D(tC,v).rgb;gl_FragColor=vec4(min(c,vec3(20.)),ld(texture2D(tD,v).r));}`, { tC: T(), tD: T(), nf: { value: new THREE.Vector2() } });
  M.ao = mk(`varying vec2 v;uniform highp sampler2D tH;uniform vec2 px,pr,nf;uniform float t;vec3 P(vec2 u){float z=nf.x*nf.y/(nf.y-(nf.y-nf.x)*texture2D(tH,u).r);return vec3((u*2.-1.)*pr*z,z);}
float h(vec2 p){return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715))));}
void main(){vec3 p=P(v);if(p.z>170.){gl_FragColor=vec4(1.,p.z,0.,1.);return;}vec3 r=P(v+vec2(px.x,0.)),l=P(v-vec2(px.x,0.)),u=P(v+vec2(0.,px.y)),d=P(v-vec2(0.,px.y));vec3 dx=abs(r.z-p.z)<abs(p.z-l.z)?r-p:p-l,dy=abs(u.z-p.z)<abs(p.z-d.z)?u-p:p-d;vec3 n=normalize(cross(dy,dx));if(n.z>0.)n=-n;float R=mix(.42,1.5,smoothstep(4.,45.,p.z)),a0=h(gl_FragCoord.xy)*6.2832,o=0.;float s=min(R/(p.z*pr.y)*.5,.22);
for(int i=0;i<NS;i++){float k=(float(i)+h(gl_FragCoord.yx+7.))/float(NS),a=a0+float(i)*2.39996;vec2 q=v+vec2(cos(a)*pr.y/pr.x,sin(a))*s*sqrt(k);vec3 w=P(q)-p;float L=length(w);float c=max(dot(w/max(L,1e-4),n)-.06-.0015*p.z,0.);o+=c*(1.-smoothstep(R*.6,R*1.5,L));}
gl_FragColor=vec4(pow(clamp(1.-o*2.3/float(NS),0.,1.),1.35),p.z,0.,1.);}`, { tH: T(), px: { value: new THREE.Vector2() }, pr: { value: new THREE.Vector2() }, nf: { value: new THREE.Vector2(.08, 3600) }, t: { value: 0 } }, { NS: G.q.aoN });
  M.blur = mk(`varying vec2 v;uniform sampler2D tA;uniform vec2 d;void main(){vec2 c=texture2D(tA,v).rg;float s=c.x,w=1.,g1=texture2D(tA,v+d).g-c.y,g2=c.y-texture2D(tA,v-d).g,sl=abs(g1)<abs(g2)?g1:g2;for(int i=-3;i<=3;i++){if(i==0)continue;vec2 q=texture2D(tA,v+d*float(i)).rg;float k=exp(-abs(q.y-c.y-sl*float(i))*(9./max(c.y*.12+.4,.4)))*(1.-abs(float(i))*.18);s+=q.x*k;w+=k;}gl_FragColor=vec4(s/w,c.y,0.,1.);}`, { tA: T(), d: { value: new THREE.Vector2() } });
  M.down = mk(`varying vec2 v;uniform sampler2D tC;uniform vec2 px;uniform float first;vec3 g(vec2 o){vec3 c=min(texture2D(tC,v+o*px).rgb,vec3(14.));if(first>.5){float l=max(c.r,max(c.g,c.b));c*=smoothstep(.95,2.6,l);c/=1.+l*.12;}return c;}void main(){gl_FragColor=vec4(g(vec2(0.))*.25+(g(vec2(1.,1.))+g(vec2(-1.,1.))+g(vec2(1.,-1.))+g(vec2(-1.,-1.)))*.125+(g(vec2(2.,0.))+g(vec2(-2.,0.))+g(vec2(0.,2.))+g(vec2(0.,-2.)))*.0625,1.);}`, { tC: T(), px: { value: new THREE.Vector2() }, first: { value: 0 } });
  M.up = mk(`varying vec2 v;uniform sampler2D tC,tB;uniform vec2 px;void main(){vec3 s=vec3(0.);for(int i=0;i<8;i++){float a=float(i)*.7854;s+=texture2D(tC,v+vec2(cos(a),sin(a))*px*1.6).rgb;}gl_FragColor=vec4(texture2D(tB,v).rgb+s*.125*.85,1.);}`, { tC: T(), tB: T(), px: { value: new THREE.Vector2() } });
  M.out = mk(`varying vec2 v;uniform sampler2D tC,tA,tB,tH;uniform vec3 sun;uniform float bloom,aoK,t,shaft,nite,asp,indoor;uniform float toneMappingExposure;
#define saturate(a) clamp(a,0.,1.)
vec3 RRT(vec3 v){vec3 a=v*(v+.0245786)-.000090537,b=v*(.983729*v+.4329510)+.238081;return a/b;}
vec3 aces(vec3 c){const mat3 I=mat3(.59719,.07600,.02840,.35458,.90834,.13383,.04823,.01566,.83777),O=mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602);return saturate(O*RRT(I*(c*toneMappingExposure/.6)));}
float h(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
void main(){vec3 c=texture2D(tC,v).rgb;if(aoK>0.){vec2 a=texture2D(tA,v).rg;float o=mix(1.,a.x,aoK*(1.-smoothstep(60.,170.,a.y)));float l=dot(c,vec3(.33));c*=mix(vec3(o),vec3(1.),smoothstep(1.2,4.,l)*.6);}
if(shaft>.002){vec2 d=(sun.xy-v)/14.;vec2 q=v+d*h(gl_FragCoord.xy+t);float s=0.;for(int i=0;i<14;i++){vec4 w=texture2D(tH,clamp(q,0.,1.));s+=step(900.,w.a)*(1.-float(i)/15.);q+=d;}float r=length((v-sun.xy)*vec2(asp,1.));c+=vec3(1.,.82,.58)*s/8.*shaft*exp(-r*2.1);}
c+=texture2D(tB,v).rgb*bloom;c=aces(c);float l=dot(c,vec3(.2126,.7152,.0722));c=mix(vec3(l),c,mix(1.06,.86,nite));c=mix(c,c*c*(3.-2.*c),.16);c*=mix(vec3(1.),mix(vec3(.96,1.0,1.045),vec3(1.03,1.0,.955),smoothstep(.1,.75,l)),.8);vec2 e=v-.5;c*=1.-dot(e,e)*.42;c+=(h(gl_FragCoord.xy+fract(t)*61.)-.5)*.022*sqrt(l)*(1.-l*.5);
gl_FragColor=vec4(mix(c*12.92,1.055*pow(max(c,vec3(0.)),vec3(1./2.4))-.055,step(.0031308,c)),1.);}`, { tC: T(), tA: T(), tB: T(), tH: T(), sun: { value: V3() }, bloom: { value: .09 }, aoK: { value: 1 }, t: { value: 0 }, shaft: { value: 0 }, nite: { value: 0 }, asp: { value: 1 }, indoor: { value: 0 }, toneMappingExposure: { value: 1 } });
  ready = 1;
}
export function sizeGfx() {
  if (!ready) return; const R = G.renderer, s = R.getDrawingBufferSize(new THREE.Vector2()), w = s.x, h = s.y; if (rt && rt.width === w && rt.height === h) return; for (const q of [rt, half, ao, ao2, ...bl]) q?.dispose(); rt?.depthTexture?.dispose(); const o = { type: THREE.HalfFloatType, depthBuffer: false, generateMipmaps: false };
  rt = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, samples: G.q.msaa || 0 }); rt.depthTexture = new THREE.DepthTexture(w, h, THREE.UnsignedIntType); const a = Math.max(1, w >> 1), b = Math.max(1, h >> 1); half = new THREE.WebGLRenderTarget(a, b, o); ao = new THREE.WebGLRenderTarget(a, b, o); ao2 = new THREE.WebGLRenderTarget(a, b, o); bl = []; for (let i = 0, x = a, y = b; i < 5; i++) { x = Math.max(2, x >> 1); y = Math.max(2, y >> 1); bl.push(new THREE.WebGLRenderTarget(x, y, o)); if (i < 4) bl.push(new THREE.WebGLRenderTarget(x, y, o)); } U.tPrev.value = half.texture; first = 2;
}
let first = 2; const sp = V3();
function pass(m, t) { quad.material = m; G.renderer.setRenderTarget(t); G.renderer.render(sc, cam); }
export function renderFrame(scene, c, sunDir, el) {
  const R = G.renderer; if (!ready) { U.uSsr.value = 0; R.render(scene, c); return; } sizeGfx(); U.uSsr.value = first > 0 ? 0 : G.q.ssr; if (first > 0) first--; const sa = R.shadowMap.autoUpdate;
  R.setRenderTarget(rt); R.render(scene, c); R.shadowMap.autoUpdate = false; const w = rt.width, h = rt.height; M.half.uniforms.tC.value = rt.texture; M.half.uniforms.tD.value = rt.depthTexture; M.half.uniforms.nf.value.set(c.near, c.far); pass(M.half, half); U.uPVP.value.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse);
  const tn = Math.tan(c.fov * Math.PI / 360); if (G.q.ao) { const u = M.ao.uniforms; u.tH.value = rt.depthTexture; u.nf.value.set(c.near, c.far); u.px.value.set(2 / w, 2 / h); u.pr.value.set(tn * c.aspect, tn); pass(M.ao, ao); const b = M.blur.uniforms; b.tA.value = ao.texture; b.d.value.set(2 / w, 0); pass(M.blur, ao2); b.tA.value = ao2.texture; b.d.value.set(0, 2 / h); pass(M.blur, ao); }
  let src = half; const D = M.down.uniforms; for (let i = 0; i < 9; i += 2) { D.tC.value = src.texture; D.px.value.set(1 / src.width, 1 / src.height); D.first.value = i === 0 ? 1 : 0; pass(M.down, bl[i]); src = bl[i]; } for (let i = 6; i >= 0; i -= 2) { const u = M.up.uniforms; u.tC.value = src.texture; u.tB.value = bl[i].texture; u.px.value.set(1 / src.width, 1 / src.height); pass(M.up, bl[i + 1]); src = bl[i + 1]; }
  const u = M.out.uniforms; u.tC.value = rt.texture; u.tA.value = ao.texture; u.tB.value = src.texture; u.tH.value = half.texture; u.aoK.value = G.q.ao ? 1 : 0; u.t.value = G.reduce ? 0 : G.u.time.value % 97; u.nite.value = G.u.night.value; u.asp.value = c.aspect; u.toneMappingExposure.value = R.toneMappingExposure; u.bloom.value = .10 + .10 * G.u.night.value; sp.copy(c.position).addScaledVector(sunDir, 1000).project(c); const on = sp.z < 1 && el > -.02 && Math.abs(sp.x) < 1.5 && Math.abs(sp.y) < 1.5; u.sun.value.set(sp.x * .5 + .5, sp.y * .5 + .5, 0); u.shaft.value = on && G.q.shafts ? .16 * clamp(1.5 - Math.max(Math.abs(sp.x), Math.abs(sp.y)), 0, 1) * (1 - (G.cloud || 0) * .85) : 0; pass(M.out, null); R.shadowMap.autoUpdate = sa;
}
