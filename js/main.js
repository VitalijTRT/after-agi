// AFTER AGI — точка входа и главный цикл
import { THREE, G, V3, clamp, lerp } from './core.js';
import { loadWorld, terrain, strips, W, MAP, waterD, clsAt, hAt } from './world.js';
import { initSky, updateSky, Sky, setWeather } from './sky.js';
import { buildAll } from './buildings.js';
import { initVeg, updateVeg, grassCam } from './veg.js';
import { loadHumans } from './human.js';
import { buildProps, updateProps, Props } from './props.js';
import { Player } from './player.js';
import { updateNPC, initNPC, NPC } from './npc.js';
import { Drones } from './drones.js';
import { Int } from './interiors.js';
import { Audio } from './audio.js';
import { UI } from './ui.js';
import { Game } from './game.js';
import { initInput, pollInput } from './input.js';
import { initGfx, renderFrame } from './gfx.js';
import { loadFurn } from './furn.js';
const $ = id => document.getElementById(id), Q = {
  low: { tex: '1k', aniso: 2, post: 0, msaa: 0, ao: 0, aoN: 6, ssr: 0, shafts: 0, shadow: 1024, shR: 16, shadowF: 1024, shF: 70, shFe: 30, rain: 500, nearTrees: 130, nearR: 30, imp: 5200, impR: 230, far: 3000, farR: 760, grass: 5000, grassS: 26, pr: 1, ph: 0 },
  mid: { tex: '1k', aniso: 4, post: 1, msaa: 4, ao: 1, aoN: 7, ssr: 1, shafts: 1, shadow: 2048, shR: 16, shadowF: 1536, shF: 85, shFe: 12, rain: 800, nearTrees: 230, nearR: 38, imp: 8500, impR: 300, far: 5000, farR: 950, grass: 11000, grassS: 32, pr: 1.5, ph: 0 },
  high: { tex: '2k', aniso: 8, post: 1, msaa: 4, ao: 1, aoN: 12, ssr: 2, shafts: 1, shadow: 2048, shR: 18, shadowF: 2048, shF: 105, shFe: 6, rain: 1500, nearTrees: 500, nearR: 60, imp: 16000, impR: 420, far: 9000, farR: 1150, grass: 22000, grassS: 44, pr: 1.75, ph: 1 },
  ultra: { tex: '2k', aniso: 16, post: 1, msaa: 4, ao: 1, aoN: 20, ssr: 2, shafts: 1, shadow: 4096, shR: 22, shadowF: 4096, shF: 130, shFe: 3, rain: 2200, nearTrees: 700, nearR: 80, imp: 20000, impR: 520, far: 12000, farR: 1300, grass: 38000, grassS: 56, pr: 2, ph: 1 } };
G.set = { vol: .8, sens: 1, invY: false, red: matchMedia('(prefers-reduced-motion:reduce)').matches, q: 'auto', tex: 'auto', shadow: 'auto', fx: 'auto', refl: 'auto' }; try { Object.assign(G.set, JSON.parse(localStorage.getItem('after-agi-1s') || '{}')); } catch { }
G.reduce = G.set.red;
async function boot(hot) {
  const coarse = matchMedia('(pointer:coarse)').matches, q = G.set.q === 'auto' ? (coarse ? ((navigator.hardwareConcurrency || 4) >= 6 ? 'mid' : 'low') : 'high') : G.set.q; G.q = { ...Q[q] }; G.qn = q; if (G.set.tex !== 'auto') G.q.tex = G.set.tex; if (G.set.shadow !== 'auto') { const n = +G.set.shadow; G.q.shadow = n; G.q.shadowF = n; } if (G.set.refl !== 'auto') G.q.ssr = +G.set.refl; if (G.set.fx !== 'auto') { const n = +G.set.fx; G.q.post = n > 0 ? 1 : 0; G.q.ao = n > 1 ? 1 : 0; G.q.shafts = n > 0 ? 1 : 0; if (!n) G.q.ssr = 0; else G.q.msaa = 4; } $('qual').value = G.set.q; $('inv-y').checked = G.set.invY; $('red').checked = G.set.red; $('sens').value = G.set.sens; $('snd').value = G.set.vol; Audio.vol = G.set.vol;
  let n = 0; const step = t => { n++; $('bar').style.setProperty('--v', Math.min(100, n / 22 * 100) + '%'); if (t) $('ld').textContent = t; return new Promise(r => setTimeout(r)); };
  const cv = $('c'), R = G.renderer = new THREE.WebGLRenderer({ canvas: cv, antialias: q !== 'low' && !G.q.post, powerPreference: 'high-performance' }); R.shadowMap.enabled = true; R.shadowMap.type = G.q.ph ? THREE.PCFSoftShadowMap : THREE.PCFShadowMap; R.toneMapping = THREE.ACESFilmicToneMapping; G.scene = new THREE.Scene(); G.cam = new THREE.PerspectiveCamera(62, 1, .08, 3600); G.pr = Math.min(devicePixelRatio || 1, G.q.pr);
  initGfx(); const size = () => { R.setPixelRatio(G.pr); R.setSize(innerWidth, innerHeight, false); G.cam.aspect = innerWidth / innerHeight; G.cam.updateProjectionMatrix(); UI.cw = 0; UI.cx = null; }; G.size = size; addEventListener('resize', size); size();
  cv.addEventListener('webglcontextlost', e => { e.preventDefault(); Game.save(); $('ld').textContent = 'Графика перезапускается. Обнови страницу, прогресс сохранён'; UI.screen('load'); });
  await step('Читаем карту Вангажи'); await loadWorld(step); await step('Поднимаем рельеф и дороги'); initSky(); terrain(); strips(); await step('Строим 515 зданий по реальным контурам'); buildAll(); await step('Сажаем лес'); await initVeg(); await step('Будим жителей'); await loadHumans(); await loadFurn(); buildProps(); await step('Настраиваем частоты'); Game.boot(); G.player = new Player(G.S.look); initNPC(); G.npc = NPC.l; Game.world(); UI.init(); initInput(cv); await step('Почти готово');
  const c = G.cam; c.position.set(-40, 3, 250); updateSky(.1, c.position); updateVeg(c.position, 1); G.S.t = 20.9; R.compile(G.scene, c); await step(); Game.toMenu(); if (hot?.raw) Game.load(hot.raw); requestAnimationFrame(loop); G.ready = 1;
}
let last = 0, acc = 0, fr = 0, slow = 0, tT = 0; const MC = [[-265, 4, 150, -420, 4, 215], [-150, 30, 420, 60, 2, 120], [2535, 6, 1520, 2400, 2, 1570], [-560, 3, -70, -700, 5, -10], [-20, 14, 330, -120, 3, 180]];
export function frame(dt) {
  G.u.time.value += dt; const c = G.cam, S = G.S;
  if (G.menu) { const t = G.u.time.value; if (G.menuCam === 'look') { const P = G.player, I = Int.cur; if (!I) { P.p.set(-30, 0, 262); P.y = 0; } P.h.g.visible = true; P.h.g.position.set(P.p.x, I ? I.O.y : 0, P.p.z); P.h.g.rotation.y = I ? P.yaw : .6; P.h.pose(dt, { v: 0 }); P.arms.g.visible = false; const a = P.h.g.rotation.y + (I ? 0 : Math.sin(t * .4) * .5), y = P.h.g.position.y, por = innerHeight > innerWidth, d = I ? 1.5 : por ? 2.6 : 2.2; c.position.set(P.p.x + Math.sin(a) * d, y + 1.5, P.p.z + Math.cos(a) * d); c.lookAt(P.p.x, y + (por ? .85 : 1.35), P.p.z); if (!por) c.rotateY(-.0); c.fov = I ? 62 : 42; } else { const i = Math.floor(t / 13) % MC.length, k = (t % 13) / 13, m = MC[i]; const dx = m[3] - m[0], dz = m[5] - m[2], l = Math.hypot(dx, dz); c.position.set(m[0] + dx / l * k * 16, m[1] + k * 1.2, m[2] + dz / l * k * 16); c.lookAt(m[3], m[4], m[5]); c.fov = 55; G.player.h.g.visible = false; G.player.arms.g.visible = false; } c.updateProjectionMatrix(); if (G.menuCam !== 'look') updateNPC(dt, { ...S, t: 20 }); }
  else { const paused = UI.open && UI.open !== 'radio', d = paused || G.busy ? 0 : dt; pollInput(); if (d) { Game.survive(G.dlg ? d * .25 : d); G.player.rl = Math.max(0, (G.player.rl || 0) - d); G.player.update(d, S); updateNPC(d, S); for (const o of Drones.l) o.update(G.dlg ? 0 : d, G.player.p, S); Game.events(d); if ((acc += d) > .2) { acc = 0; Game.quests(); G.target = Game.target(); UI.prompt(G.lock ? null : Game.best()); } } else if (G.busy) G.player.update(1e-4, S); UI.radioTick(dt); UI.hud(S, dt); if (S.eq !== 'radio' && UI.open !== 'radio') G.stat = 0; }
  const p = c.position; Game.lights(dt); updateSky(G.menu ? 0.0001 : dt, p); updateProps(dt, p); updateVeg(p); grassCam(p); tT += dt; if (tT > .12) { const pl = G.menu ? p : G.player.p, f = Game.nearFire?.(12), I = Int.cur; let hum = 0; if (I) hum = I.hum && I.hum() ? .8 : 0; else if (G.hum) { for (const q of [Props.subst, Props.loco]) hum = Math.max(hum, 1 - Math.hypot(q.x - pl.x, q.z - pl.z) / 45); if (!S.flags.gun1 && !S.flags.q9) hum *= .6; } const cl = clsAt(pl.x, pl.z); Audio.update(tT, { wind: Sky.w.wind, rain: Sky.w.rain, trees: cl === 1 ? 1 : .35, indoor: !!I, night: Sky.night > .5, fire: !I && f ? 1 - Math.hypot(f.x - pl.x, f.z - pl.z) / 12 : 0, stat: G.stat || 0, hum: Math.max(0, hum), lake: waterD(pl.x, pl.z) > -40, town: cl === 4 }); tT = 0; }
  renderFrame(G.scene, c, Sky.sunDir, Sky.el);
}
function loop(t) { requestAnimationFrame(loop); if (document.hidden) return; const raw = (t - last) / 1000; last = t; const dt = clamp(raw, .001, .05); frame(dt); // адаптивное разрешение
  if (raw < .3) { fr = lerp(fr || raw, raw, .05); slow += raw; if (slow > 2.5) { slow = 0; const mx = Math.min(devicePixelRatio || 1, G.q.pr); if (fr > .030 && G.pr > .62) { G.pr = Math.max(.6, G.pr * .86); G.size(); } else if (fr < .0185 && G.pr < mx) { G.pr = Math.min(mx, G.pr * 1.08); G.size(); } } } }
window.AFTER = G; G.frame = frame; const hot = window.claude?.hot; hot?.snapshot?.(() => G.ready && !G.menu ? { raw: Game.snap() } : {});
const go = d => boot(d).catch(e => { console.error(e); $('ld').textContent = 'Не удалось запустить: ' + (e.message || e); }); hot?.ready ? hot.ready(go) : go(hot?.data ?? {});
