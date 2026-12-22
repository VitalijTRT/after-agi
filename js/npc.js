// Жители: внешность, распорядок, перемещения
import { THREE, G, V3, angDiff, clamp, hash } from './core.js';
import { Human } from './human.js';
import { W, collide, hAt, MAP, freeSpot, roadD } from './world.js';
import { Int } from './interiors.js';
export const NPC = { l: {} };
const door = (k, f = 4, s = 0) => { const d = (typeof k === 'number' ? W.b[k] : W.b[W.id[k]]).d; return { x: d.x + d.nx * f + d.nz * s, z: d.z + d.nz * f - d.nx * s, ry: Math.atan2(d.nx, d.nz) }; };
const pt = (k, dx = 0, dz = 0, ry = 0) => ({ x: MAP.pts[k][0] + dx, z: MAP.pts[k][1] + dz, ry });
export function homeFire() { const d = door('home', 11, 5); return d; }
// распорядок: [с, до, место]; место.i — интерьер "здание:вид:этаж:кв", l — локальные координаты
export function defs() {
  const hf = homeFire(), circ = (a, r = 1.75, sit = 1) => ({ x: hf.x + Math.sin(a) * r, z: hf.z + Math.cos(a) * r, ry: a + Math.PI, sit: sit ? 2 : 0 }), I = (k, kind, l, ry, o = {}) => ({ i: W.id[k] + ':' + kind + ':0:0', l, ry, ...o }), f = G.S.flags;
  return {
    aija: { n: 'Айя', role: 'соседка, бывшая учительница', fem: 1, look: { top: '#7a5a6a', hair: '#b9b5ac' }, day: [[5, 21, circ(.6)], [21, 24, circ(.6)], [0, 5, circ(.6)]] },
    liga: { n: 'Лига', role: 'жена Эдгара', fem: 1, look: { hair: '#6b3a20' }, day: [[7, 22, door('home', 3.6, -4)], [22, 24, circ(2.6)], [0, 7, circ(2.6)]] },
    karlis: { n: 'Карлис', role: 'взял магазин под контроль', look: { hair: '#1d1814', beard: 1, cap: 1 }, day: [[0, 24, I('shop', 'shop', [3.9, 2.9], Math.PI * 1.1)]] },
    marina: { n: 'Марина', role: 'врач', fem: 1, look: { hair: '#4a3020' }, day: [[0, 24, I('medic', 'medic', [.2, 4.4], Math.PI)]] },
    robert: { n: 'Роберт', role: '16 лет, радиолюбитель', look: { hair: '#c4a468' }, day: [[0, 24, I('school', 'school', [3.36, 6.45], Math.PI, { work: 1 })]] },
    andrej: { n: 'Отец Андрей', role: 'держит суповую кухню', look: { hair: '#a5a19a', beard: 1 }, day: [[8, 20, door('church', 4.5, 3)], [20, 24, I('church', 'church', [-2, 3.4], 0)], [0, 8, I('church', 'church', [-2, 3.4], 0)]] },
    janis: { n: 'Янис', role: 'пенсионер, строил этот город', look: { hair: '#cbc8c0', cap: 1, capc: '#5a5040' }, day: [[6, 21, { ...pt('square', 6.4, 4.4), ry: 2.1, sit: 1 }], [21, 24, circ(-1.4)], [0, 6, circ(-1.4)]] },
    guntars: { n: 'Гунтарс', role: 'дежурный по станции', look: { hair: '#5a4a3a', beard: 1 }, day: [[7, 21, door('station', 4, 3)], [21, 24, I('station', 'station', [-2.6, 4.4], Math.PI)], [0, 7, I('station', 'station', [-2.6, 4.4], Math.PI)]] },
    edgars: { n: 'Эдгарс', role: 'инженер-энергетик', body: 'karlis', look: { hair: '#4a3423', beard: 1 }, day: [[0, 24, I('substation', 'substation', [1.4, 5.2], Math.PI)]], when: () => f.q9 },
    w1: { n: 'Прохожая', amb: 1, body: 'marina', look: { hair: '#8a6844' }, wander: pt('square'), R: 60 }, w2: { n: 'Рабочий', amb: 1, body: 'guntars', look: { hair: '#2a201a', cap: 1 }, wander: door('shop', 12), R: 50 }, w3: { n: 'Мужчина с канистрой', amb: 1, body: 'hero', look: { top: '#6a4a3a', hair: '#8b8780' }, wander: pt('park', 0, 30), R: 60 }, w4: { n: 'Девушка', amb: 1, body: 'liga', look: { hair: '#c4a468' }, wander: door('culture', 10), R: 45 }, w5: { n: 'Сосед', amb: 1, body: 'karlis', look: { hair: '#4a3a2a' }, wander: door('home', 14, -10), R: 45 }, w6: { n: 'Дачник', amb: 1, body: 'janis', look: { hair: '#a9a59c', cap: 1 }, wander: { x: 600, z: 20 }, R: 70 },
  };
}
export function initNPC() { const D = defs(); for (const id in NPC.l) G.scene.remove(NPC.l[id].h.g); NPC.l = {}; for (const id in D) { const d = D[id], h = new Human(d.body || id, d.look), o = NPC.l[id] = { id, ...d, h, p: V3(), ry: 0, v: 0, sp: null, t: hash(id.length, id.charCodeAt(1)) * 9 }; h.g.visible = false; G.scene.add(h.g); if (d.wander) { o.p.set(d.wander.x, 0, d.wander.z); o.tg = o.p.clone(); } } }
const spot = (o, t) => { for (const [a, b, s] of o.day) if (t >= a && t < b) return s; return o.day[0][2]; };
export function updateNPC(dt, S) {
  const P = G.player.p, I = Int.cur; for (const id in NPC.l) {
    const o = NPC.l[id], h = o.h; if (o.when && !o.when()) { h.g.visible = false; o.vis = 0; continue; } let st = { v: 0 }; o.t += dt;
    if (o.wander) { if (I) { h.g.visible = false; o.vis = 0; continue; } const d = o.p.distanceTo(P); if (d > 130) { h.g.visible = false; o.vis = 0; continue; } const nt = S.t > 23 || S.t < 5.5; if (nt) { h.g.visible = false; o.vis = 0; continue; } if (G.talking === id || d < 2.2) { o.tv = 0; o.face = P; } else { const dx = o.tg.x - o.p.x, dz = o.tg.z - o.p.z, l = Math.hypot(dx, dz); o.wait = (o.wait || 0) - dt; if (l < 1 || o.stuck > 1.2) { o.stuck = 0; o.wait = 3 + Math.random() * 9; for (let i = 0; i < 12; i++) { const a = Math.random() * 6.28, r = Math.random() * o.R, x = o.wander.x + Math.cos(a) * r, z = o.wander.z + Math.sin(a) * r; if (freeSpot(x, z, 1.5)) { o.tg.set(x, 0, z); break; } } } o.face = null; o.tv = o.wait > 0 ? 0 : 1.25; if (o.tv) { o.ry += angDiff(Math.atan2(dx, dz), o.ry) * (1 - Math.exp(-dt * 5)); const x0 = o.p.x, z0 = o.p.z; o.p.x += Math.sin(o.ry) * o.tv * dt; o.p.z += Math.cos(o.ry) * o.tv * dt; collide(o.p, .35); if (Math.hypot(o.p.x - x0, o.p.z - z0) < o.tv * dt * .4) o.stuck = (o.stuck || 0) + dt; } } st.v = o.tv || 0; o.p.y = hAt(o.p.x, o.p.z); }
    else { const s = spot(o, S.t); if (s.i) { if (!I || I.id !== s.i) { h.g.visible = false; o.vis = 0; continue; } const w = I.world(s.l[0], 0, s.l[1]); o.p.copy(w); o.p.y = I.O.y; if (o.sp !== s) o.ry = I.ry + s.ry; o.base = I.ry + s.ry; } else { if (I) { h.g.visible = false; o.vis = 0; continue; } if (o.sp !== s) { const far = o.p.distanceTo(P) > 90 || !o.sp || o.sp.i; if (far) { o.p.set(s.x, 0, s.z); o.ry = s.ry; o.go = 0; } else o.go = 1; } if (o.go) { const dx = s.x - o.p.x, dz = s.z - o.p.z, l = Math.hypot(dx, dz); if (l < .3 || (o.gt = (o.gt || 0) + dt) > 40) { o.go = 0; o.gt = 0; o.p.set(s.x, 0, s.z); } else { o.ry += angDiff(Math.atan2(dx, dz), o.ry) * (1 - Math.exp(-dt * 6)); o.p.x += dx / l * 1.4 * dt; o.p.z += dz / l * 1.4 * dt; st.v = 1.4; } } o.base = s.ry; o.p.y = hAt(o.p.x, o.p.z); if (o.p.distanceTo(P) > 150) { h.g.visible = false; o.vis = 0; o.sp = s; continue; } } o.sp = s; if (!o.go) { st.sit = s.sit; st.work = s.work && G.talking !== id; } }
    o.vis = 1; h.g.visible = true; const dx = P.x - o.p.x, dz = P.z - o.p.z, d = Math.hypot(dx, dz), a = Math.atan2(dx, dz), tk = G.talking === id; if (tk) st.talk = !st.sit; const near = d < 5; if ((tk || (near && !o.go && !st.v)) && !st.sit && !st.work) o.ry += angDiff(a, o.ry) * (1 - Math.exp(-dt * 4)); else if (!near && !o.go && o.base != null) o.ry += angDiff(o.base, o.ry) * (1 - Math.exp(-dt * 2)); if (near) st.headY = clamp(angDiff(a, o.ry), -.9, .9); h.pose(dt, st); h.g.position.copy(o.p); h.g.rotation.y = o.ry;
  }
}
