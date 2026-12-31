// Moon Lander rules: steer a little lander down onto a flat landing pad.
// Turn it, fire the main engine against gravity, and touch down slowly and upright.
// Smaller pads score more. Every mission has its own ground, fuel, gravity and wind.

export const WORLD_W = 1000;
export const WORLD_H = 720;
export const LEG = 13;             // feet are this far below and beside the centre
export const WIND_K = 0.45;       // wind strength to sideways push
export const SAFE = { vy: 24, vx: 14, angle: 0.26 };

/** A pad may float: it slides `range` either side of `cx`, moving at `v` right now. */
export interface Pad { x0: number; x1: number; y: number; mult: number; raft?: { cx: number; range: number }; v?: number }
/** A geyser blows for GEYSER.on seconds in every GEYSER.every and pushes a lander in its column upwards. */
export interface Geyser { x: number; y: number; phase: number }
export interface Can { x: number; y: number; got: boolean }
export const GEYSER = { every: 6, on: 2.6, warn: 1, half: 28, high: 520 };
export const CAN_FUEL = 45;
export const RAFT_TIME = 36, RAFT_EXTRA = 22;
/** Four missions each. `new` is said once, on the world's first mission. */
export const WORLDS = [
  { name: 'Grey Moon', what: 'Learn to land', new: '' },
  { name: 'Ice Moon', what: 'Geysers throw you upwards', new: 'Geysers throw you upwards. Time it for a free lift' },
  { name: 'Red Rocks', what: 'Fuel cans to fly through', new: 'Fly through a fuel can to refill' },
  { name: 'Storm Moon', what: 'Wind and gusts', new: 'The streaks show which way the wind pushes' },
  { name: 'Fire Moon', what: 'Pads that float on lava', new: 'One pad floats. Match its speed, then touch down' },
];
export const worldOf = (i: number) => Math.floor(i / 4);
/** A mission opens after the one before it. A world also opens once any two missions of the world before are landed. */
export function isOpen(i: number, stars: number[]) {
  if (i === 0 || stars[i] || stars[i - 1]) return true;
  return i % 4 === 0 && [1, 2, 3, 4].filter(k => stars[i - k]).length >= 2;
}
export interface Mission { geysers?: number; cans?: number; raft?: number; name: string; seed: number; gravity: number; fuel: number; wind: number; pads: number[]; rough: number; startX: number; startVx: number; gust?: number }

// pads: multipliers of the pads to place (narrower for bigger numbers)
export const MISSIONS: Mission[] = [
  { name: 'First steps', seed: 11, gravity: 14, fuel: 160, wind: 0, pads: [1, 2], rough: 0.5, startX: 300, startVx: 0 },
  { name: 'Drift', seed: 23, gravity: 16, fuel: 150, wind: 0, pads: [1, 2, 3], rough: 0.7, startX: 150, startVx: 22 },
  { name: 'Crater rim', seed: 37, gravity: 18, fuel: 140, wind: 0, pads: [2, 3], rough: 0.9, startX: 820, startVx: -18 },
  { name: 'Long glide', seed: 41, gravity: 18, fuel: 140, wind: 0, pads: [2, 4], rough: 0.9, startX: 120, startVx: 40 },
  { name: 'Breezy', seed: 53, gravity: 18, fuel: 140, wind: 5, pads: [1, 3], rough: 1, startX: 500, startVx: 0, geysers: 2 },
  { name: 'Valley', seed: 67, gravity: 20, fuel: 135, wind: 0, pads: [2, 3, 5], rough: 1.2, startX: 900, startVx: -30, geysers: 2 },
  { name: 'Heavy moon', seed: 71, gravity: 26, fuel: 150, wind: 0, pads: [1, 3], rough: 1, startX: 250, startVx: 15, geysers: 3 },
  { name: 'Crosswind', seed: 83, gravity: 20, fuel: 135, wind: -9, pads: [2, 4], rough: 1.1, startX: 700, startVx: 0, geysers: 3 },
  { name: 'Peaks', seed: 97, gravity: 20, fuel: 130, wind: 0, pads: [3, 5], rough: 1.6, startX: 100, startVx: 30, cans: 2 },
  { name: 'Low fuel', seed: 101, gravity: 18, fuel: 95, wind: 0, pads: [1, 2, 4], rough: 1.1, startX: 520, startVx: 0, cans: 2 },
  { name: 'Gusty peaks', seed: 113, gravity: 22, fuel: 130, wind: 8, pads: [2, 5], rough: 1.5, startX: 880, startVx: -25, cans: 2 },
  { name: 'Pinpoint', seed: 127, gravity: 22, fuel: 120, wind: -6, pads: [5], rough: 1.6, startX: 160, startVx: 35, cans: 2 },
  // the second set: gusts (wind that rises and falls), heavier moons and thinner fuel
  { name: 'Gusts', seed: 131, gravity: 20, fuel: 135, wind: 0, gust: 6, pads: [2, 4], rough: 1.2, startX: 500, startVx: 0 },
  { name: 'Canyon', seed: 139, gravity: 20, fuel: 130, wind: 0, pads: [3], rough: 2, startX: 150, startVx: 30 },
  { name: 'Heavy weather', seed: 163, gravity: 28, fuel: 150, wind: 7, pads: [2, 4], rough: 1.3, startX: 760, startVx: -20 },
  { name: 'Needle', seed: 181, gravity: 22, fuel: 140, wind: -3, gust: 4, pads: [5], rough: 1.8, startX: 850, startVx: -30 },
  { name: 'Dust devils', seed: 151, gravity: 22, fuel: 130, wind: -4, gust: 8, pads: [3, 5], rough: 1.4, startX: 200, startVx: 20, raft: 0 },
  { name: 'Gale', seed: 149, gravity: 20, fuel: 135, wind: 8, pads: [2, 4], rough: 1.2, startX: 820, startVx: 0, raft: 0 },
  { name: 'Running on fumes', seed: 173, gravity: 20, fuel: 100, wind: 0, pads: [1, 3], rough: 1.3, startX: 120, startVx: 35, raft: 0 },
  { name: 'Last light', seed: 191, gravity: 26, fuel: 120, wind: 8, gust: 6, pads: [4, 5], rough: 1.8, startX: 140, startVx: 25, raft: 0 },
];
const PAD_W: Record<number, number> = { 1: 120, 2: 95, 3: 78, 4: 64, 5: 54 };

export function rng(seed: number) {
  let s = seed >>> 0 || 1;
  return () => { s ^= s << 13; s >>>= 0; s ^= s >> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
}

/** Ground: a polyline across the world, with flat pads cut into it. y grows downwards. */
export function makeTerrain(m: Mission) {
  const r = rng(m.seed);
  const pts: { x: number; y: number }[] = [];
  const STEP = 25;
  let y = 560;
  for (let x = 0; x <= WORLD_W; x += STEP) {
    y += (r() - 0.5) * 70 * m.rough;
    y = Math.max(420, Math.min(680, y + (590 - y) * 0.12));
    pts.push({ x, y });
  }
  // place pads in separate thirds of the world, away from the edges
  const pads: Pad[] = [];
  const slots = [...Array(m.pads.length).keys()];
  m.pads.forEach((mult, i) => {
    const w = PAD_W[mult];
    const span = (WORLD_W - 160) / m.pads.length;
    const cx = 80 + span * slots[i] + span * (0.3 + r() * 0.4);
    const x0 = Math.round(cx - w / 2), x1 = Math.round(cx + w / 2);
    const inPad = pts.filter(p => p.x >= x0 - STEP && p.x <= x1 + STEP);
    const py = Math.round(inPad.reduce((a, p) => a + p.y, 0) / Math.max(1, inPad.length));
    pads.push({ x0, x1, y: py, mult });
  });
  if (m.raft !== undefined) { // this pad floats: as far each way as its neighbours and the world's edge allow
    const p = pads[m.raft], others = pads.filter(q => q !== p);
    p.x0 -= RAFT_EXTRA; p.x1 += RAFT_EXTRA; // longer than a still pad of the same worth, to make up for the drift
    const range = Math.min(28, p.x0 - 60, WORLD_W - 60 - p.x1, ...others.map(q => (q.x0 > p.x1 ? q.x0 - p.x1 : p.x0 - q.x1) - 50));
    p.raft = { cx: (p.x0 + p.x1) / 2, range: Math.max(16, range) };
  }
  // rebuild the polyline with the pads flat
  const out: { x: number; y: number }[] = [];
  for (const p of pts) {
    const pad = pads.find(pd => { const more = pd.raft ? pd.raft.range + 12 : 4; return p.x >= pd.x0 - more && p.x <= pd.x1 + more; });
    if (!pad) out.push(p);
  }
  for (const pd of pads) {
    if (!pd.raft) { out.push({ x: pd.x0, y: pd.y }, { x: pd.x1, y: pd.y }); continue; }
    const a = pd.x0 - pd.raft.range - 8, b = pd.x1 + pd.raft.range + 8; // a lava lake for it to float on
    out.push({ x: a - 3, y: pd.y - 4 }, { x: a, y: pd.y + 14 }, { x: b, y: pd.y + 14 }, { x: b + 3, y: pd.y - 4 });
  }
  out.sort((a, b) => a.x - b.x);
  // extras come from their own random numbers, so the ground stays as it always was
  const e = rng(m.seed * 31 + 7), ground = { pts: out, pads }, geysers: Geyser[] = [], cans: Can[] = [];
  const best = pads.reduce((p, q) => (q.mult > p.mult ? q : p)), mid = (best.x0 + best.x1) / 2, from = Math.sign(m.startX - mid) || 1;
  const clearOf = (x: number) => x > 40 && x < WORLD_W - 40 && pads.every(p => x < p.x0 - GEYSER.half - 6 || x > p.x1 + GEYSER.half + 6) && geysers.every(q => Math.abs(q.x - x) > 90);
  // the first geyser stands on the way to the best pad, the next beside it on the side you arrive from
  const tries = [(m.startX + mid) / 2, m.startX + (mid - m.startX) * 0.4, from > 0 ? best.x1 + 48 : best.x0 - 48, from > 0 ? best.x0 - 48 : best.x1 + 48];
  for (let i = 0; i < 400 && geysers.length < (m.geysers ?? 0); i++) { const x = Math.round(tries.shift() ?? 80 + e() * (WORLD_W - 160)); if (clearOf(x)) geysers.push({ x, y: groundY(ground, x), phase: geysers.length * 2.3 + e() * 2 }); }
  // cans hang below the easy way over, and past the best pad: worth a detour when fuel is short
  const spots = [m.startX + (mid - m.startX) * 0.6 || mid + 120, mid - from * 130];
  for (const x0 of spots.slice(0, m.cans ?? 0)) { const x = Math.round(Math.max(60, Math.min(WORLD_W - 60, x0))); cans.push({ x, y: Math.round(Math.min(groundY(ground, x - 30), groundY(ground, x), groundY(ground, x + 30)) - 170), got: false }); }
  return { ...ground, geysers, cans };
}
/** Where a floating pad's middle is at a given time, and how fast it moves. */
export function raftAt(p: Pad, time: number) { const r = p.raft!, w = 2 * Math.PI / RAFT_TIME; return { cx: r.cx + r.range * Math.sin(time * w), v: r.range * w * Math.cos(time * w) }; }
/** 1 while blowing, a little while it bubbles as a warning, 0 when quiet. */
export function geyserState(q: Geyser, time: number): 'on' | 'warn' | 'off' { const t = (time + q.phase) % GEYSER.every; return t < GEYSER.on ? 'on' : t > GEYSER.every - GEYSER.warn ? 'warn' : 'off'; }
/** Upward push at a point: strongest at the ground, fading out at the top of the column. */
function geyserPush(t: { geysers: Geyser[] }, gravity: number, x: number, y: number, time: number) {
  for (const q of t.geysers) if (Math.abs(x - q.x) < GEYSER.half && y > q.y - GEYSER.high && geyserState(q, time) === 'on') return gravity * 2.2 * (1 - 0.7 * (q.y - y) / GEYSER.high);
  return 0;
}
export type Terrain = ReturnType<typeof makeTerrain>;

export function groundY(t: { pts: { x: number; y: number }[]; pads: Pad[] }, x: number, time?: number) {
  const p = t.pts;
  for (const q of t.pads) if (q.raft) { const half = (q.x1 - q.x0) / 2, cx = time === undefined ? q.x0 + half : raftAt(q, time).cx; if (Math.abs(x - cx) <= half) return q.y; }
  if (x <= p[0].x) return p[0].y;
  for (let i = 1; i < p.length; i++) if (x <= p[i].x) { const a = p[i - 1], b = p[i]; return a.y + (b.y - a.y) * (x - a.x) / (b.x - a.x || 1); }
  return p[p.length - 1].y;
}

export interface Input { left: boolean; right: boolean; thrust: boolean }
export type Outcome = { kind: 'landed'; pad: Pad; score: number; stars: number; soft: number } | { kind: 'crashed'; reason: string };

export class Lander {
  x: number; y = 70; vx: number; vy = 0; angle = 0;   // angle 0 = upright, positive = tilted right
  fuel: number; maxFuel: number;
  thrusting = false;
  done: Outcome | null = null;
  time = 0;
  terrain: Terrain;
  constructor(public mission: Mission) {
    this.terrain = makeTerrain(mission);
    this.x = mission.startX; this.vx = mission.startVx;
    this.fuel = this.maxFuel = mission.fuel;
    this.moveRafts();
  }
  /** wind right now: steady wind plus any gusts */
  get windNow() { const m = this.mission; return m.wind + (m.gust ?? 0) * Math.sin(this.time * 0.55 + m.seed); }
  private moveRafts() { for (const p of this.terrain.pads) if (p.raft) { const half = (p.x1 - p.x0) / 2, r = raftAt(p, this.time); p.x0 = r.cx - half; p.x1 = r.cx + half; p.v = r.v; } }
  /** Sideways speed that matters for landing: measured against a floating pad when close above it. */
  get slide() { const p = this.terrain.pads.find(q => q.raft && this.x > q.x0 - 30 && this.x < q.x1 + 30 && q.y - this.y < 220); return this.vx - (p?.v ?? 0); }
  /** Fuel cans picked up on the last step. */
  picked = 0;
  get altitude() { return groundY(this.terrain, this.x) - (this.y + LEG); }
  step(dt: number, inp: Input) {
    if (this.done) return;
    this.time += dt; this.moveRafts(); this.picked = 0;
    const turn = 2.0;
    if (inp.left) this.angle -= turn * dt;
    if (inp.right) this.angle += turn * dt;
    this.angle = Math.max(-1.6, Math.min(1.6, this.angle));
    this.thrusting = inp.thrust && this.fuel > 0;
    let ax = this.windNow * WIND_K, ay = this.mission.gravity;
    if (this.thrusting) {
      const T = this.mission.gravity * 2.3 + 10;
      ax += Math.sin(this.angle) * T; ay -= Math.cos(this.angle) * T;
      this.fuel = Math.max(0, this.fuel - 10 * dt);
    }
    ay -= geyserPush(this.terrain, this.mission.gravity, this.x, this.y, this.time);
    this.vx += ax * dt; this.vy += ay * dt;
    this.x += this.vx * dt; this.y += this.vy * dt;
    // soft side walls
    if (this.x < 12) { this.x = 12; this.vx = Math.abs(this.vx) * 0.4; }
    if (this.x > WORLD_W - 12) { this.x = WORLD_W - 12; this.vx = -Math.abs(this.vx) * 0.4; }
    if (this.y < -200) { this.y = -200; this.vy = Math.max(0, this.vy); }
    for (const q of this.terrain.cans) if (!q.got && Math.hypot(q.x - this.x, q.y - this.y) < 34) { q.got = true; this.picked++; this.fuel = Math.min(this.maxFuel, this.fuel + CAN_FUEL); }
    this.vyAtTouch = this.vy;
    this.collide();
  }
  private collide() {
    // check the two feet and the top of the body against the ground
    const c = Math.cos(this.angle), s = Math.sin(this.angle);
    const local = [[-LEG, LEG], [LEG, LEG], [0, -12], [-10, 0], [10, 0]];
    const pts = local.map(([lx, ly]) => ({ x: this.x + lx * c - ly * s, y: this.y + lx * s + ly * c }));
    const touching = pts.filter(p => p.y >= groundY(this.terrain, p.x));
    if (!touching.length) return;
    const feet = pts.slice(0, 2);
    const pad = this.terrain.pads.find(pd => feet.every(f => f.x >= pd.x0 - 2 && f.x <= pd.x1 + 2));
    const bodyHit = touching.some(p => p !== feet[0] && p !== feet[1]);
    if (!pad) return this.crash(bodyHit ? 'Crashed into the ground' : 'Missed the pad');
    if (bodyHit || Math.abs(this.angle) > SAFE.angle) return this.crash('Not upright enough');
    if (this.vy > SAFE.vy) return this.crash('Came down too fast');
    if (Math.abs(this.vx - (pad.v ?? 0)) > SAFE.vx) return this.crash('Sliding sideways too fast');
    // landed: settle onto the pad
    this.y = pad.y - LEG; this.vy = 0; this.vx = 0;
    const soft = Math.max(0, 1 - this.lastVy() / SAFE.vy);
    const fuelBit = this.fuel / this.maxFuel;
    const stars = 1 + (soft > 0.45 ? 1 : 0) + (fuelBit > 0.3 ? 1 : 0);
    const score = Math.round((100 + soft * 100 + fuelBit * 200) * pad.mult);
    this.done = { kind: 'landed', pad, score, stars, soft };
  }
  private vyAtTouch = 0;
  private lastVy() { return this.vyAtTouch; }
  private crash(reason: string) { this.done = { kind: 'crashed', reason }; this.vx = 0; this.vy = 0; }
}

/** Where the lander comes down if the engine stays off: points along the way, and whether that is on a pad. */
export function driftPath(l: Lander) {
  const pts: { x: number; y: number }[] = [], dt = 0.05, ax = l.windNow * WIND_K;
  let { x, y, vx, vy } = l, down = false, when = l.time;
  for (let i = 0; i < 300; i++) {
    const at = l.time + (i + 1) * dt;
    vx += ax * dt; vy += (l.mission.gravity - geyserPush(l.terrain, l.mission.gravity, x, y, at)) * dt; x += vx * dt; y += vy * dt;
    if (x < 12 || x > WORLD_W - 12) break;
    const gy = groundY(l.terrain, x, at) - LEG;
    pts.push({ x, y: Math.min(y, gy) }); when = at;
    if (y >= gy) { down = true; break; }
  }
  const end = pts[pts.length - 1] ?? { x: l.x, y: l.y };
  return { pts, x: end.x, down, pad: l.terrain.pads.find(p => { const half = (p.x1 - p.x0) / 2, cx = p.raft ? raftAt(p, when).cx : p.x0 + half; return Math.abs(end.x - cx) <= half - LEG; }) ?? null };
}
/** How much of the height left it would take to brake to a safe speed. Near 1 means fire now; above 1 is too late. */
export function brakeUse(l: Lander) {
  if (l.vy <= SAFE.vy) return 0;
  const push = l.mission.gravity * 1.3 + 10; // engine minus gravity, flying upright
  return (l.vy * l.vy - SAFE.vy * SAFE.vy) / (2 * push) / Math.max(1, l.altitude);
}
export type Advice = 'burn' | 'upright' | 'left' | 'right' | 'gentle' | 'bursts';
/** The one thing a learner should do next. */
export function advise(l: Lander): Advice {
  if (l.altitude < 60 && Math.abs(l.angle) > SAFE.angle * 0.7) return 'upright';
  if (brakeUse(l) > 0.55 || l.vy > 60) return 'burn';
  if (Math.abs(l.vx) > 40) return l.vx > 0 ? 'left' : 'right'; // stop a fast slide before anything else
  const pad = l.terrain.pads.reduce((a, b) => (Math.abs((b.x0 + b.x1) / 2 - l.x) < Math.abs((a.x0 + a.x1) / 2 - l.x) ? b : a));
  const cx = (pad.x0 + pad.x1) / 2, half = (pad.x1 - pad.x0) / 2 - LEG;
  // where it will be in a couple of seconds, not where it is
  const off = l.x + l.vx * 2 - cx;
  if (Math.abs(off) > half * 0.8) return off > 0 ? 'left' : 'right';
  return l.altitude < 60 ? 'gentle' : 'bursts';
}

/** An autopilot: picks the best pad it can reach and flies a careful descent onto it. */
export function autopilot(l: Lander, prefer = 'best'): Input {
  const pads = l.terrain.pads;
  const pad = prefer === 'best' ? pads.reduce((a, b) => (b.mult > a.mult ? b : a)) : pads.reduce((a, b) => (Math.abs((b.x0 + b.x1) / 2 - l.x) < Math.abs((a.x0 + a.x1) / 2 - l.x) ? b : a));
  const cx = (pad.x0 + pad.x1) / 2, dx = cx + (pad.v ?? 0) * 0.8 - l.x;
  const height = pad.y - (l.y + LEG);
  // highest point between us and the pad: stay above it while travelling
  let ridge = pad.y;
  const lo = Math.min(l.x, cx), hi = Math.max(l.x, cx);
  for (const p of l.terrain.pts) if (p.x > lo - 30 && p.x < hi + 30) ridge = Math.min(ridge, p.y);
  const clear = ridge - (l.y + LEG);
  const over = Math.abs(dx) < (pad.x1 - pad.x0) / 2 - LEG - 4;
  // horizontal: wanted sideways speed shrinks as we get close
  const wantVx = Math.max(-45, Math.min(45, dx * 0.35)) + (pad.v ?? 0);
  const errVx = wantVx - l.vx;
  // vertical: wanted fall speed depends on height (and stays slow while crossing ridges)
  let wantVy = over ? Math.min(40, 8 + height * 0.12) : clear < 70 ? -12 : Math.min(30, 4 + clear * 0.08);
  if (over && height < 40) wantVy = Math.min(wantVy, 9);
  const errVy = l.vy - wantVy;   // positive: falling too fast
  // desired tilt: lean toward the needed sideways push; upright when close to touchdown
  // lean a little into the wind so it doesn't push us off (thrust averages about gravity when hovering)
  const T = l.mission.gravity * 2.3 + 10, windLean = -Math.asin(Math.max(-0.5, Math.min(0.5, (l.windNow * WIND_K) / T * (T / l.mission.gravity) * 0.9)));
  let wantA = Math.max(-0.6, Math.min(0.6, errVx * 0.03 + windLean * 0.5));
  if (over && height < 30) wantA = Math.max(-0.15, Math.min(0.15, errVx * 0.02 + windLean * 0.7));
  if (!over && height < 25 && clear < 25) wantA = 0;
  const steer = wantA - l.angle;
  const thrust = errVy > 0 || (Math.abs(errVx) > 6 && Math.abs(l.angle) > 0.15 && errVy > -10);
  return { left: steer < -0.04, right: steer > 0.04, thrust };
}
