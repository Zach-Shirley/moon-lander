import { describe, it, expect } from 'vitest';
import { CAN_FUEL, GEYSER, Lander, MISSIONS, SAFE, WORLDS, geyserState, isOpen, raftAt, worldOf, advise, autopilot, brakeUse, driftPath, groundY, makeTerrain, type Advice } from '../src/engine';

const DT = 1 / 120;
const none = { left: false, right: false, thrust: false };
function fly(l: Lander, ctrl: (l: Lander) => { left: boolean; right: boolean; thrust: boolean }, secs = 90) { for (let i = 0; i < secs / DT && !l.done; i++) l.step(DT, ctrl(l)); return l; }

describe('Moon Lander', () => {
  it('every mission has flat pads above the ground line and inside the world', () => {
    for (const m of MISSIONS) {
      const t = makeTerrain(m);
      expect(t.pads.length).toBe(m.pads.length);
      for (const p of t.pads) {
        expect(p.x0).toBeGreaterThan(20); expect(p.x1).toBeLessThan(980);
        expect(groundY(t, (p.x0 + p.x1) / 2)).toBeCloseTo(p.y, 5);
      }
      // pads don't overlap
      const s = [...t.pads].sort((a, b) => a.x0 - b.x0);
      for (let i = 1; i < s.length; i++) expect(s[i].x0).toBeGreaterThan(s[i - 1].x1 + 20);
    }
  });
  it('falling with no engine crashes', () => {
    const l = fly(new Lander(MISSIONS[0]), () => none);
    expect(l.done?.kind).toBe('crashed');
  });
  it('the engine uses fuel, and an empty tank gives no thrust', () => {
    const l = new Lander(MISSIONS[0]);
    for (let i = 0; i < 120; i++) l.step(DT, { left: false, right: false, thrust: true });
    expect(l.fuel).toBeLessThan(l.maxFuel - 9);
    expect(l.vy).toBeLessThan(0);
    l.fuel = 0; const vy = l.vy;
    for (let i = 0; i < 60; i++) l.step(DT, { left: false, right: false, thrust: true });
    expect(l.vy).toBeGreaterThan(vy);
  });
  it('touching a pad too fast crashes; slowly and upright lands', () => {
    const m = MISSIONS[0], t = makeTerrain(m), pad = t.pads[0], cx = (pad.x0 + pad.x1) / 2;
    const fast = new Lander(m); fast.x = cx; fast.vx = 0; fast.y = pad.y - 60; fast.vy = SAFE.vy + 20;
    fly(fast, () => none); expect(fast.done?.kind).toBe('crashed');
    const slow = new Lander(m); slow.x = cx; slow.vx = 0; slow.y = pad.y - 16; slow.vy = 8;
    fly(slow, () => none); expect(slow.done?.kind).toBe('landed');
    const tilted = new Lander(m); tilted.x = cx; tilted.vx = 0; tilted.y = pad.y - 18; tilted.vy = 5; tilted.angle = 0.5;
    fly(tilted, () => none); expect(tilted.done?.kind).toBe('crashed');
  });
  it('the dotted path ends where an unpowered lander comes down', () => {
    for (const m of MISSIONS.filter(x => !x.gust)) {
      const l = new Lander(m), p = driftPath(l);
      if (p.x < 40 || p.x > 960) continue; // it would meet the side wall
      fly(l, () => none);
      expect(Math.abs(l.x - p.x), m.name).toBeLessThan(12);
    }
  });
  it('the brake warning comes while there is still time to stop', () => {
    const l = new Lander(MISSIONS[0]); l.x = (l.terrain.pads[0].x0 + l.terrain.pads[0].x1) / 2; l.vx = 0;
    while (brakeUse(l) < 0.55) l.step(DT, none);
    fly(l, x => ({ ...none, thrust: x.vy > 12 }));
    expect(l.done?.kind).toBe('landed');
  });
  it('a fast slide is told to lean against it, never along it', () => {
    for (const vx of [76, -76]) for (let x = 100; x <= 900; x += 50) {
      const l = new Lander(MISSIONS[0]); l.x = x; l.vx = vx; l.vy = 5;
      expect(advise(l)).toBe(vx > 0 ? 'left' : 'right');
    }
  });
  it('a beginner who only follows the advice, a third of a second late, lands the first mission', () => {
    let landed = 0;
    for (let k = 0; k < 40; k++) {
      const l = new Lander(MISSIONS[0]); l.x = 200 + k * 15; let a: Advice = 'bursts', due = 0.33, thrust = false;
      fly(l, x => {
        if (x.time >= due) { due += 0.33; a = advise(x); thrust = a === 'burn' || x.vy > (x.altitude < 60 ? 12 : 30) || ((a === 'left' || a === 'right') && x.vy > -5); }
        const d = x.angle - (a === 'left' ? -0.3 : a === 'right' ? 0.3 : 0);
        return { left: d > 0.06, right: d < -0.06, thrust: thrust && (a === 'burn' || Math.abs(d) < 0.3) };
      });
      if (l.done?.kind === 'landed') landed++;
    }
    console.log(`following the advice: ${landed}/40`);
    expect(landed).toBeGreaterThanOrEqual(36);
  });
  it('there are five worlds of four, and the first and fourth keep the plain rules', () => {
    expect(WORLDS.length * 4).toBe(MISSIONS.length); expect(worldOf(19)).toBe(4);
    MISSIONS.forEach((m, i) => { const t = makeTerrain(m), w = worldOf(i); expect(t.geysers.length > 0, m.name).toBe(w === 1); expect(t.cans.length > 0, m.name).toBe(w === 2); expect(t.pads.some(p => p.raft), m.name).toBe(w === 4); expect(t.pads.filter(p => !p.raft).length).toBeGreaterThan(0); });
  });
  it('any two landings open the next world, and an old save keeps everything it had open', () => {
    expect(isOpen(4, [3, 0, 1])).toBe(true); expect(isOpen(4, [3])).toBe(false); expect(isOpen(5, [3, 1, 1])).toBe(false); expect(isOpen(8, [1, 1, 1, 1])).toBe(false);
    for (let n = 0; n <= 20; n++) { const st = Array(n).fill(1); for (let i = 0; i <= Math.min(19, n); i++) expect(isOpen(i, st)).toBe(true); }
  });
  it('geysers stand clear of pads and lift a lander only while they blow', () => {
    for (const m of MISSIONS.slice(4, 8)) for (const q of makeTerrain(m).geysers) {
      for (const p of makeTerrain(m).pads) expect(q.x < p.x0 - GEYSER.half || q.x > p.x1 + GEYSER.half).toBe(true);
      const speed = (blowing: boolean) => { const l = new Lander(m); l.time = 0; while ((geyserState(q, l.time) === 'on') !== blowing || (geyserState(q, l.time + 0.5) === 'on') !== blowing) l.time += 0.05; l.x = q.x; l.y = q.y - 150; l.vx = 0; for (let i = 0; i < 60; i++) l.step(DT, none); return l.vy; };
      expect(speed(true)).toBeLessThan(0); expect(speed(false)).toBeGreaterThan(5);
    }
  });
  it('a fuel can refills once, never past a full tank', () => {
    const l = new Lander(MISSIONS[8]), c = l.terrain.cans[0]; l.fuel = 20; l.x = c.x; l.y = c.y; l.step(DT, none);
    expect(l.picked).toBe(1); expect(l.fuel).toBeCloseTo(20 + CAN_FUEL); l.step(DT, none); expect(l.picked).toBe(0);
    const k = new Lander(MISSIONS[8]); k.x = c.x; k.y = c.y; k.step(DT, none); expect(k.fuel).toBe(k.maxFuel);
  });
  it('a floating pad drifts below the safe landing speed, stays clear of its neighbours, and can be landed on', () => {
    for (const m of MISSIONS.slice(16)) {
      const l = new Lander(m), p = l.terrain.pads.find(q => q.raft)!; let ok = 0;
      for (let t = 0; t < 20; t += 0.5) { const r = raftAt(p, t); expect(Math.abs(r.v)).toBeLessThan(SAFE.vx - 3); const half = (p.x1 - p.x0) / 2; for (const q of l.terrain.pads) if (q !== p) expect(r.cx + half < q.x0 - 20 || r.cx - half > q.x1 + 20).toBe(true); }
      for (let k = 0; k < 10; k++) { const s = new Lander(m), q = s.terrain.pads.find(z => z.raft)!; s.time = k * 2; s.terrain.pads = [q]; if (fly(s, x => autopilot(x)).done?.kind === 'landed') ok++; }
      console.log(`${m.name}: floating pad landed ${ok}/10`); expect(ok, m.name).toBeGreaterThanOrEqual(5);
    }
  });
  it('the autopilot lands on every mission', () => {
    for (const m of MISSIONS) {
      const l = fly(new Lander(m), x => autopilot(x));
      const near = l.done?.kind === 'landed' ? null : fly(new Lander(m), x => autopilot(x, 'near'));
      const ok = l.done?.kind === 'landed' || near?.done?.kind === 'landed';
      console.log(m.name, l.done?.kind, l.done?.kind === 'landed' ? `x${l.done.pad.mult} stars ${l.done.stars} fuel ${Math.round(l.fuel)}` : (l.done as { reason?: string })?.reason, near ? `near: ${near.done?.kind}` : '');
      expect(ok, m.name).toBe(true);
    }
  });
});
