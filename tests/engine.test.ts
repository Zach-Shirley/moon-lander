import { describe, it, expect } from 'vitest';
import { Lander, MISSIONS, SAFE, autopilot, groundY, makeTerrain } from '../src/engine';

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
