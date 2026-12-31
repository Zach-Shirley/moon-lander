// How each world looks: its sky, far hills, ground, plants of ice and rock, and weather. Drawing only, no rules.
import { GEYSER, WORLD_H, WORLD_W, geyserState, groundY, rng, type Lander } from './engine';

type G = CanvasRenderingContext2D;
interface Look { sky: string[]; far: string; near: string; ground: string[]; edge: string; chip: string }
export const LOOKS: Look[] = [
  { sky: ['#05071a', '#0d1233', '#1a2048'], far: '#1d2450', near: '#2b3263', ground: ['#9aa0b8', '#4a5070'], edge: '#c8ccdc', chip: '#9aa0b8' },
  { sky: ['#03122b', '#0d3f63', '#3f93ac'], far: '#2c6f91', near: '#4f9bb8', ground: ['#eafaff', '#5b9dc4'], edge: '#ffffff', chip: '#8fe4ff' },
  { sky: ['#1c0a24', '#7a2a3a', '#e07b45'], far: '#8a3540', near: '#a8442f', ground: ['#d0673a', '#571f22'], edge: '#ffb27a', chip: '#ff9a62' },
  { sky: ['#0a1014', '#22343a', '#5a7672'], far: '#2b4044', near: '#374f50', ground: ['#76897f', '#26332f'], edge: '#b9cfc0', chip: '#b4d8c4' },
  { sky: ['#0d0308', '#3a0a14', '#9c2f14'], far: '#2a0a12', near: '#3d1016', ground: ['#4a3038', '#170b10'], edge: '#ff7a3a', chip: '#ff6a3a' },
];
const wave = (x: number, a: number, b: number) => Math.sin(x * 0.011 + a) * 0.5 + Math.sin(x * 0.027 + b) * 0.3 + Math.sin(x * 0.061 + a * 2) * 0.2;

/** Sky, moons and far hills. Drawn in screen pixels; `shift` is how far the camera has moved sideways. */
export function backdrop(g: G, w: number, W: number, H: number, clock: number, shift: number, stars: { x: number; y: number; s: number }[]) {
  const L = LOOKS[w], m = Math.min(W, H);
  const sky = g.createLinearGradient(0, 0, 0, H); L.sky.forEach((c, i) => sky.addColorStop(i / (L.sky.length - 1), c));
  g.fillStyle = sky; g.fillRect(0, 0, W, H);
  if (w !== 3) for (const s of stars) { const y = s.y * H * (w === 0 ? 0.8 : 0.45); g.fillStyle = `rgba(255,255,255,${0.3 + 0.3 * Math.sin(clock * 0.7 + s.x * 40)})`; g.fillRect(s.x * W, y, s.s, s.s); }
  const ball = (x: number, y: number, r: number, a: string, b: string) => { const q = g.createRadialGradient(x - r * 0.4, y - r * 0.4, r * 0.1, x, y, r); q.addColorStop(0, a); q.addColorStop(1, b); g.fillStyle = q; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); };
  if (w === 0) ball(W * 0.82, H * 0.2, m * 0.09, '#6f8fdc', '#243063');
  if (w === 1) {
    for (let k = 0; k < 3; k++) { // curtains of northern light
      const y0 = H * (0.12 + k * 0.07), q = g.createLinearGradient(0, y0 - 20, 0, y0 + H * 0.22); q.addColorStop(0, 'rgba(120,255,200,0)'); q.addColorStop(0.3, k % 2 ? 'rgba(150,170,255,0.22)' : 'rgba(110,255,200,0.24)'); q.addColorStop(1, 'rgba(120,255,220,0)');
      g.fillStyle = q; g.beginPath(); for (let x = 0; x <= W + 20; x += 20) g.lineTo(x, y0 + Math.sin(x * 0.008 + clock * 0.25 + k * 2) * H * 0.035); for (let x = W + 20; x >= 0; x -= 20) g.lineTo(x, y0 + H * 0.22 + Math.sin(x * 0.006 + clock * 0.2 + k) * H * 0.04); g.fill();
    }
    const x = W * 0.8, y = H * 0.24, r = m * 0.1; g.strokeStyle = 'rgba(225,240,255,0.75)'; g.lineWidth = r * 0.16;
    g.beginPath(); g.ellipse(x, y, r * 1.8, r * 0.42, -0.35, Math.PI, Math.PI * 2); g.stroke(); ball(x, y, r, '#f4e3c8', '#8a6f86'); g.beginPath(); g.ellipse(x, y, r * 1.8, r * 0.42, -0.35, 0, Math.PI); g.stroke();
  }
  if (w === 2) { const x = W * 0.74, y = H * 0.5, r = m * 0.13, q = g.createRadialGradient(x, y, r * 0.5, x, y, r * 3); q.addColorStop(0, 'rgba(255,220,150,0.6)'); q.addColorStop(1, 'rgba(255,180,100,0)'); g.fillStyle = q; g.fillRect(0, 0, W, H); g.fillStyle = '#ffe2a6'; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); ball(W * 0.2, H * 0.2, m * 0.035, '#f0c0a0', '#8a4050'); ball(W * 0.29, H * 0.27, m * 0.018, '#f0c0a0', '#8a4050'); }
  if (w === 3) {
    const flash = Math.max(0, Math.sin(clock * 0.9) * Math.sin(clock * 2.3 + 1) - 0.86) * 3; // a slow, soft glow behind the clouds, never a strobe
    if (flash > 0) { const q = g.createRadialGradient(W * 0.6, H * 0.12, 10, W * 0.6, H * 0.12, W * 0.5); q.addColorStop(0, `rgba(215,240,255,${flash})`); q.addColorStop(1, 'rgba(215,240,255,0)'); g.fillStyle = q; g.fillRect(0, 0, W, H * 0.7); }
    for (let k = 0; k < 14; k++) { const x = ((k * 211 + clock * (6 + k % 4 * 3)) % (W + 400)) - 200, y = H * (0.1 + (k % 5) * 0.035), r = m * (0.12 + (k % 3) * 0.04); g.fillStyle = k % 2 ? 'rgba(28,42,46,0.75)' : 'rgba(58,78,80,0.6)'; g.beginPath(); g.ellipse(x, y, r * 2, r * 0.6, 0, 0, 7); g.fill(); }
  }
  if (w === 4) { const q = g.createRadialGradient(W / 2, H * 1.05, 20, W / 2, H * 1.05, H); q.addColorStop(0, 'rgba(255,120,40,0.55)'); q.addColorStop(1, 'rgba(255,90,30,0)'); g.fillStyle = q; g.fillRect(0, 0, W, H); ball(W * 0.82, H * 0.2, m * 0.1, '#7a2a30', '#1c060c'); }
  // two rows of far hills, each with this world's own shape
  for (const [k, col, base, amp, move] of [[0, L.far, 0.66, 0.1, 0.12], [1, L.near, 0.75, 0.08, 0.28]] as const) {
    g.fillStyle = col; g.beginPath(); g.moveTo(0, H);
    for (let x = 0; x <= W + 8; x += 8) {
      const u = x + shift * move + k * 500; let v = wave(u, k * 3 + w, k + w * 2);
      if (w === 1) v = 1 - 2 * Math.abs(((u / 150 + 0.3 * Math.sin(u * 0.004)) % 1 + 1) % 1 - 0.5) + v * 0.3;          // sharp ice peaks
      if (w === 2) v = Math.max(-0.4, Math.min(0.8, wave(u, k * 3 + 2, k) * 4));                                          // flat-topped mesas
      if (w === 4) { const c = ((u % 420) + 420) % 420 - 210; v = 1.5 * Math.max(0, 1 - Math.max(18, Math.abs(c)) / 130) - 0.2 + v * 0.12; } // volcanoes
      g.lineTo(x, H * (base - amp * v));
    }
    g.lineTo(W + 8, H); g.fill();
    if (w === 4 && k === 0) for (let c = 210 - ((shift * move) % 420) - 420; c < W + 420; c += 420) { g.fillStyle = `rgba(255,130,50,${0.6 + 0.25 * Math.sin(clock * 1.3 + c)})`; g.beginPath(); g.ellipse(c, H * (base - amp * 1.1), 20, 5, 0, 0, 7); g.fill(); }
  }
}

interface Thing { x: number; s: number; k: number }
const made = new WeakMap<object, Thing[]>();
/** What stands on the ground, always clear of the pads. */
function things(l: Lander): Thing[] {
  let t = made.get(l.terrain); if (t) return t;
  const r = rng(l.mission.seed * 17 + 5); t = [];
  for (let x = -260; x < WORLD_W + 260; x += 18 + r() * 34) if (l.terrain.pads.every(p => { const more = p.raft ? p.raft.range + 30 : 24; return x < p.x0 - more || x > p.x1 + more; }) && l.terrain.geysers.every(q => Math.abs(q.x - x) > 26)) t.push({ x, s: 0.6 + r() * 0.8, k: r() });
  made.set(l.terrain, t); return t;
}

/** The ground and everything standing on it, in world units. */
export function ground(g: G, w: number, l: Lander, clock: number, line: number) {
  const L = LOOKS[w], t = l.terrain, first = t.pts[0], last = t.pts[t.pts.length - 1];
  const under = (x: number) => groundY({ pts: t.pts, pads: [] }, x);
  if (w) for (const q of things(l)) drawThing(g, w, q, under(q.x), clock);
  const shape = () => { g.beginPath(); g.moveTo(-3000, WORLD_H + 400); g.lineTo(-3000, first.y); for (const p of t.pts) g.lineTo(p.x, p.y); g.lineTo(WORLD_W + 3000, last.y); g.lineTo(WORLD_W + 3000, WORLD_H + 400); g.closePath(); };
  const gr = g.createLinearGradient(0, 420, 0, WORLD_H); L.ground.forEach((c, i) => gr.addColorStop(i, c)); g.fillStyle = gr; shape(); g.fill();
  g.save(); shape(); g.clip();
  if (w === 0) for (let i = 0; i < 18; i++) { g.fillStyle = 'rgba(40,44,70,0.35)'; g.beginPath(); g.ellipse((i * 211) % WORLD_W, 640 + ((i * 37) % 60), 14 + (i % 4) * 6, 4 + (i % 3) * 2, 0, 0, 7); g.fill(); }
  if (w === 1) for (let i = 0; i < 26; i++) { const x = -200 + i * 57, y = 560 + (i * 53) % 150; g.fillStyle = i % 2 ? 'rgba(255,255,255,0.28)' : 'rgba(40,120,170,0.18)'; g.beginPath(); g.moveTo(x, y); g.lineTo(x + 46, y - 26); g.lineTo(x + 70, y + 8); g.lineTo(x + 20, y + 34); g.fill(); }
  if (w === 2) for (let k = 0; k < 9; k++) { g.strokeStyle = k % 2 ? 'rgba(255,190,130,0.22)' : 'rgba(70,16,24,0.3)'; g.lineWidth = 7; g.beginPath(); for (let x = -300; x <= WORLD_W + 300; x += 40) g.lineTo(x, 470 + k * 30 + Math.sin(x * 0.012 + k) * 9); g.stroke(); }
  if (w === 3) for (let i = 0; i < 20; i++) { g.fillStyle = 'rgba(20,34,32,0.35)'; g.beginPath(); g.ellipse(-150 + i * 67, 610 + (i * 41) % 100, 34, 7, 0.1, 0, 7); g.fill(); }
  if (w === 4) for (let i = 0; i < 16; i++) { const x = -150 + i * 84, y = 590 + (i * 47) % 90; g.strokeStyle = `rgba(255,110,40,${0.45 + 0.25 * Math.sin(clock * 1.5 + i)})`; g.lineWidth = 2.5; g.beginPath(); g.moveTo(x, y); g.lineTo(x + 22, y + 14); g.lineTo(x + 36, y + 6); g.lineTo(x + 66, y + 30); g.moveTo(x + 22, y + 14); g.lineTo(x + 14, y + 38); g.stroke(); }
  g.restore();
  g.strokeStyle = L.edge; g.lineWidth = line; g.lineJoin = 'round'; g.beginPath(); g.moveTo(-3000, first.y); for (const p of t.pts) g.lineTo(p.x, p.y); g.lineTo(WORLD_W + 3000, last.y); g.stroke();
  // lava lakes under the floating pads
  for (const p of t.pads) if (p.raft) {
    const half = (p.x1 - p.x0) / 2, a = p.raft.cx - half - p.raft.range - 8, b = p.raft.cx + half + p.raft.range + 8, y = p.y + 9;
    const q = g.createLinearGradient(0, y - 4, 0, y + 26); q.addColorStop(0, '#ffe08a'); q.addColorStop(0.3, '#ff8a2a'); q.addColorStop(1, 'rgba(180,30,10,0)'); g.fillStyle = q;
    g.beginPath(); g.moveTo(a, y + 26); for (let x = a; x <= b; x += 6) g.lineTo(x, y + Math.sin(x * 0.12 + clock * 2.4) * 1.8); g.lineTo(b, y + 26); g.fill();
  }
}
function drawThing(g: G, w: number, q: Thing, y: number, clock: number) {
  const { x, s, k } = q, tri = (a: number, h: number, half: number, c1: string, c2: string) => { g.fillStyle = c1; g.beginPath(); g.moveTo(x + a - half, y + 8); g.lineTo(x + a + half * 0.2, y - h); g.lineTo(x + a, y + 8); g.fill(); g.fillStyle = c2; g.beginPath(); g.moveTo(x + a + half * 0.2, y - h); g.lineTo(x + a + half, y + 8); g.lineTo(x + a, y + 8); g.fill(); };
  if (w === 1) { if (k < 0.6) { tri(-6 * s, 15 * s, 5 * s, '#c9f3ff', '#7cc8ea'); tri(3 * s, 25 * s, 6 * s, '#e8fbff', '#86cdf0'); } }
  else if (w === 2) { if (k < 0.45) { const h = (12 + k * 40) * s; g.fillStyle = '#8f3a2a'; g.beginPath(); g.moveTo(x - 5 * s, y + 8); g.lineTo(x - 4 * s, y - h); g.lineTo(x + 4 * s, y - h); g.lineTo(x + 6 * s, y + 8); g.fill(); g.fillStyle = '#c9603a'; g.beginPath(); g.roundRect(x - 9 * s, y - h - 6 * s, 18 * s, 8 * s, 3); g.fill(); } else if (k < 0.7) { g.fillStyle = '#9c4230'; g.beginPath(); g.ellipse(x, y + 1, 9 * s, 6 * s, 0, 0, 7); g.fill(); } }
  else if (w === 3) { if (k < 0.55) { g.strokeStyle = '#4b6058'; g.lineWidth = 2; g.lineCap = 'round'; for (let i = -2; i <= 2; i++) { g.beginPath(); g.moveTo(x + i * 3, y + 3); g.quadraticCurveTo(x + i * 3, y - 6 * s, x + i * 4 + Math.sin(clock * 3 + x + i) * 3, y - 13 * s); g.stroke(); } } else if (k < 0.75) { g.fillStyle = '#50635b'; g.beginPath(); g.ellipse(x, y + 1, 10 * s, 7 * s, 0, 0, 7); g.fill(); } }
  else if (w === 4) { if (k < 0.55) { tri(0, (12 + k * 22) * s, 7 * s, '#3a222b', '#22131a'); g.strokeStyle = 'rgba(255,120,50,0.55)'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(x + 1.4 * s, y - (12 + k * 22) * s); g.lineTo(x + 7 * s, y + 6); g.stroke(); } }
}

/** Geysers and fuel cans. */
export function extras(g: G, l: Lander, clock: number) {
  for (const q of l.terrain.geysers) {
    const st = geyserState(q, l.time);
    g.fillStyle = '#d9f4ff'; g.beginPath(); g.ellipse(q.x, q.y + 2, 24, 7, 0, 0, 7); g.fill(); g.fillStyle = st === 'off' ? '#3f7fa6' : '#8ff0ff'; g.beginPath(); g.ellipse(q.x, q.y, 14, 4, 0, 0, 7); g.fill();
    if (st === 'warn') for (let i = 0; i < 7; i++) { const u = (clock * 1.8 + i / 7) % 1; g.fillStyle = `rgba(225,250,255,${0.9 * (1 - u)})`; g.beginPath(); g.arc(q.x + Math.sin(i * 2.4) * 13, q.y - u * 34, 3 + u * 4, 0, 7); g.fill(); }
    if (st !== 'on') continue;
    const grow = Math.min(1, ((l.time + q.phase) % GEYSER.every) / 0.35), h = GEYSER.high * grow, c = g.createLinearGradient(0, q.y, 0, q.y - h); c.addColorStop(0, 'rgba(215,248,255,0.75)'); c.addColorStop(0.5, 'rgba(190,236,255,0.32)'); c.addColorStop(1, 'rgba(190,236,255,0)');
    g.fillStyle = c; g.beginPath(); g.moveTo(q.x - 12, q.y); g.lineTo(q.x - GEYSER.half, q.y - h); g.lineTo(q.x + GEYSER.half, q.y - h); g.lineTo(q.x + 12, q.y); g.fill();
    for (let i = 0; i < 22; i++) { const u = (clock * 0.9 + i / 22) % 1; g.fillStyle = `rgba(255,255,255,${0.6 * (1 - u)})`; g.beginPath(); g.arc(q.x + Math.sin(i * 5.1) * (8 + 18 * u), q.y - u * h, 2.5 + 6 * u, 0, 7); g.fill(); }
  }
  for (const q of l.terrain.cans) if (!q.got) {
    const y = q.y + Math.sin(clock * 2 + q.x) * 4, glow = g.createRadialGradient(q.x, y, 4, q.x, y, 34); glow.addColorStop(0, 'rgba(255,225,120,0.55)'); glow.addColorStop(1, 'rgba(255,225,120,0)'); g.fillStyle = glow; g.beginPath(); g.arc(q.x, y, 34, 0, 7); g.fill();
    g.fillStyle = '#7a1626'; g.beginPath(); g.roundRect(q.x - 11, y - 13, 24, 28, 5); g.fill(); g.fillStyle = '#ff4d5e'; g.beginPath(); g.roundRect(q.x - 12, y - 14, 24, 28, 5); g.fill(); g.fillStyle = '#ffd8a0'; g.fillRect(q.x - 6, y - 19, 9, 5);
    g.fillStyle = '#fff'; g.beginPath(); g.moveTo(q.x, y - 8); g.quadraticCurveTo(q.x + 9, y + 3, q.x, y + 9); g.quadraticCurveTo(q.x - 9, y + 3, q.x, y - 8); g.fill();
  }
}

/** Snow, dust, rain and embers in front of everything, and streaks that move with the wind. Screen pixels. */
export function weather(g: G, w: number, W: number, H: number, clock: number, wind: number) {
  if (w === 1) for (let i = 0; i < 46; i++) { const x = ((i * 173 + clock * (wind * 9 + 8) + Math.sin(clock + i) * 14) % (W + 20) + W + 20) % (W + 20) - 10, y = (i * 97 + clock * (24 + i % 4 * 9)) % (H + 10); g.fillStyle = 'rgba(255,255,255,0.65)'; g.beginPath(); g.arc(x, y, 1 + (i % 3) * 0.6, 0, 7); g.fill(); }
  if (w === 4) for (let i = 0; i < 34; i++) { const x = ((i * 191 + clock * (wind * 9) + Math.sin(clock * 0.8 + i) * 24) % (W + 20) + W + 20) % (W + 20) - 10, u = (i * 0.137 + clock * (0.05 + i % 4 * 0.015)) % 1; g.fillStyle = `rgba(255,${130 + i % 4 * 25},60,${0.85 * (1 - u)})`; g.beginPath(); g.arc(x, H * (1 - u), 1.2 + (i % 3) * 0.7, 0, 7); g.fill(); }
  if (w === 3) { g.strokeStyle = 'rgba(190,220,225,0.22)'; g.lineWidth = 1.2; g.beginPath(); for (let i = 0; i < 70; i++) { const y = (i * 131 + clock * 620) % (H + 40) - 20, x = ((i * 89 + wind * y * 0.05) % (W + 60) + W + 60) % (W + 60) - 30; g.moveTo(x, y); g.lineTo(x + wind * 0.9, y + 17); } g.stroke(); }
  if (wind) { // longer and faster when it blows harder
    const len = 14 + Math.abs(wind) * 7, dir = Math.sign(wind); g.lineCap = 'round'; g.lineWidth = 2;
    for (let i = 0; i < 12; i++) { const x = ((i * 257 + drift * (0.8 + (i % 3) * 0.2)) % (W + 240) + W + 240) % (W + 240) - 120, y = H * (0.16 + ((i * 37) % 60) / 100); const q = g.createLinearGradient(x - dir * len, 0, x, 0); q.addColorStop(0, 'rgba(255,255,255,0)'); q.addColorStop(1, `rgba(255,255,255,${Math.min(0.5, 0.12 + Math.abs(wind) * 0.035)})`); g.strokeStyle = q; g.beginPath(); g.moveTo(x - dir * len, y); g.lineTo(x, y); g.stroke(); }
  }
}
let drift = 0;
/** Moves the wind streaks on. */
export function blow(wind: number, dt: number) { drift += wind * 34 * dt; }
