import './style.css';
import { LEG, Lander, MISSIONS, SAFE, WORLDS, WORLD_H, WORLD_W, advise, autopilot, brakeUse, driftPath, groundY, isOpen, worldOf, type Input } from './engine';
import { getPrefs, setMusic, setPlaying, setSfx, setThrust, sfx, unlock } from './audio';
import { saved } from './storage';
import { LOOKS, backdrop, blow, extras, ground, weather } from './scenery';

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const cv = $<HTMLCanvasElement>('scene');
const g = cv.getContext('2d')!;
const KEY = 'moon-lander';
const store = {
  get stars(): number[] { try { const v = JSON.parse(saved.getItem(`${KEY}.stars`) || '[]'); return Array.isArray(v) ? v : []; } catch { return []; } },
  set stars(v: number[]) { saved.setItem(`${KEY}.stars`, JSON.stringify(v)); },
  get scores(): number[] { try { const v = JSON.parse(saved.getItem(`${KEY}.scores`) || '[]'); return Array.isArray(v) ? v : []; } catch { return []; } },
  set scores(v: number[]) { saved.setItem(`${KEY}.scores`, JSON.stringify(v)); },
};
/** The first open mission not landed yet. */
const unlocked = () => { const s = store.stars, i = MISSIONS.findIndex((_, k) => !s[k] && isOpen(k, s)); return i < 0 ? MISSIONS.length - 1 : i; };

type State = 'menu' | 'play' | 'paused' | 'end';
let state = 'menu' as State;
let mi = 0;
let lander = new Lander(MISSIONS[2]);
let demo = true;
let auto = false; // tests only: the autopilot flies the player's lander
let endTimer = 0, lowWarned = false, fuelOutWarned = false;
let W = 0, H = 0, low = 0, dpr = 1, K = 1, zoom = 1, camX = WORLD_W / 2, camY = WORLD_H / 2, clock = 0, last = performance.now(), acc = 0, endT = 0, lowBeep = 0;
const keys = new Set<string>();
const touch = { left: false, right: false, thrust: false };
const coarse = matchMedia('(pointer: coarse)').matches;
const parts: { x: number; y: number; vx: number; vy: number; t: number; life: number; c: string; s: number }[] = [];
const stars = Array.from({ length: 140 }, (_, i) => ({ x: ((i * 7919) % 1000) / 1000, y: ((i * 104729) % 1000) / 1000, s: (i % 3) + 1 }));

function resize() {
  dpr = Math.min(2, devicePixelRatio || 1);
  W = innerWidth; H = innerHeight;
  cv.width = W * dpr; cv.height = H * dpr; cv.style.width = `${W}px`; cv.style.height = `${H}px`;
  // fit the whole world when the screen is wide; on tall phones fit the height and follow the lander sideways
  low = coarse && H > W ? 118 : 0; // upright phones: keep the ground above the buttons. Sideways ones get 44 pixels of sky, so the lander starts below the top row
  K = W / H >= WORLD_W / WORLD_H ? (H - (H < 520 ? 44 : 0)) / WORLD_H : Math.max(W / WORLD_W, (H - low) / (WORLD_H * 1.05));
}
addEventListener('resize', resize); resize();

// ---------- drawing ----------
function draw() {
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  const w = demo ? worldOf(MISSIONS.indexOf(lander.mission)) : worldOf(mi);
  backdrop(g, w, W, H, clock, (camX - WORLD_W / 2) * K, stars);
  // camera: zoom in near the ground
  const alt = lander.altitude;
  const wantZoom = state === 'menu' ? 1 : alt < 110 ? 1.9 : alt < 220 ? 1.35 : 1;
  zoom += (wantZoom - zoom) * 0.04;
  const S = K * zoom;
  const viewW = W / S, viewH = H / S;
  const tx = viewW >= WORLD_W ? WORLD_W / 2 : Math.max(viewW / 2, Math.min(WORLD_W - viewW / 2, lander.x));
  const floor = WORLD_H + (state === 'menu' ? 0 : low / S);
  const ty = viewH >= floor ? floor - viewH / 2 : Math.max(viewH / 2 - 120, Math.min(floor - viewH / 2, lander.y + viewH * 0.1));
  camX += (tx - camX) * 0.08; camY += (ty - camY) * 0.08;
  g.translate(W / 2, H / 2); g.scale(S, S); g.translate(-camX, -camY);
  const t = lander.terrain;
  ground(g, w, lander, clock, (w ? 3 : 2) / zoom);
  // the edges of the flying area
  g.strokeStyle = 'rgba(127,216,255,0.18)'; g.setLineDash([8, 10]); g.lineWidth = 2;
  for (const x of [0, WORLD_W]) { g.beginPath(); g.moveTo(x, -400); g.lineTo(x, groundY(t, x) - 6); g.stroke(); }
  g.setLineDash([]);
  extras(g, lander, clock);
  // pads with lights and multipliers
  for (const p of t.pads) {
    if (p.raft) { // a barge, with arrows for the way it is drifting
      g.fillStyle = '#5b6472'; g.beginPath(); g.moveTo(p.x0, p.y); g.lineTo(p.x1, p.y); g.lineTo(p.x1 - 9, p.y + 13); g.lineTo(p.x0 + 9, p.y + 13); g.fill();
      const cx = (p.x0 + p.x1) / 2, v = p.v ?? 0, d = Math.sign(v); if (Math.abs(v) > 1.5) { g.strokeStyle = '#ffd166'; g.lineWidth = 3; g.lineCap = 'round'; g.lineJoin = 'round'; for (const k of [0, 9]) { const x = (d > 0 ? p.x1 + 12 : p.x0 - 12) + d * k; g.beginPath(); g.moveTo(x - d * 4, p.y - 5); g.lineTo(x, p.y); g.lineTo(x - d * 4, p.y + 5); g.stroke(); } }
    }
    g.fillStyle = '#d8e8ff'; g.fillRect(p.x0, p.y - 2, p.x1 - p.x0, 5);
    const on = Math.sin(clock * 4) > 0;
    for (const x of [p.x0 + 3, p.x1 - 3]) { g.fillStyle = on ? '#7fd8ff' : '#2a5a80'; g.beginPath(); g.arc(x, p.y - 5, 3, 0, 7); g.fill(); }
    g.fillStyle = p.mult >= 4 ? '#ffd166' : '#ffffff'; g.font = '900 16px system-ui, sans-serif'; g.textAlign = 'center';
    g.lineWidth = 4; g.lineJoin = 'round'; g.strokeStyle = 'rgba(14,16,34,0.75)'; g.strokeText(`×${p.mult}`, (p.x0 + p.x1) / 2, p.y + (p.raft ? 32 : 22)); g.fillText(`×${p.mult}`, (p.x0 + p.x1) / 2, p.y + (p.raft ? 32 : 22));
  }
  // particles
  for (const p of parts) { g.globalAlpha = Math.max(0, 1 - p.t / p.life); g.fillStyle = p.c; g.beginPath(); g.arc(p.x, p.y, p.s, 0, 7); g.fill(); }
  g.globalAlpha = 1;
  if (state === 'play' || state === 'paused') drawAid();
  // lander
  if (!(lander.done?.kind === 'crashed')) drawLander();
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  weather(g, w, W, H, clock, lander.windNow);
  if (state !== 'menu' && (lander.mission.wind || lander.mission.gust)) windsock();
  // arrows at the screen edge pointing to pads that are out of view
  const used: { left: boolean; y: number }[] = [];
  if (state !== 'menu') for (const p of t.pads) {
    const a0 = W / 2 + (p.x0 - camX) * S, a1 = W / 2 + (p.x1 - camX) * S;
    if (a1 > 0 && a0 < W) continue;   // some of the pad is on screen
    const sx = (a0 + a1) / 2, left = sx <= 0;
    let sy = Math.max(90, Math.min(H - 140, H / 2 + (p.y - camY) * S));
    while (used.some(u => u.left === left && Math.abs(u.y - sy) < 22)) sy -= 22; // never on top of each other
    used.push({ left, y: sy });
    const ex = left ? 14 : W - 14;
    g.fillStyle = 'rgba(127,216,255,0.85)'; g.beginPath(); g.moveTo(ex, sy); g.lineTo(ex + (left ? 14 : -14), sy - 9); g.lineTo(ex + (left ? 14 : -14), sy + 9); g.fill();
    g.fillStyle = p.mult >= 4 ? '#ffd166' : '#fff'; g.font = '900 13px system-ui, sans-serif'; g.textAlign = left ? 'left' : 'right'; g.fillText(`×${p.mult}`, ex + (left ? 18 : -18), sy + 5);
  }
  // off-screen marker when the lander is above the view
  if (lander.y < camY - H / S / 2) { const x = W / 2 + (lander.x - camX) * S; g.fillStyle = '#7fd8ff'; g.beginPath(); g.moveTo(x, 66); g.lineTo(x - 8, 80); g.lineTo(x + 8, 80); g.fill(); }
}
/** The wind right now, kept on screen at the left edge. */
function windsock() {
  const x = 40, top = coarse && H > W ? 122 : 66, y = top + 38, v = lander.windNow, d = Math.sign(v) || 1, len = 8 + Math.abs(v) * 2.4;
  g.fillStyle = 'rgba(14,20,44,0.6)'; g.beginPath(); g.roundRect(10, top, 60, 62, 14); g.fill();
  g.strokeStyle = '#7fd8ff'; g.lineWidth = 4; g.lineCap = 'round'; g.lineJoin = 'round'; const a = x - d * len / 2, b = x + d * len / 2;
  g.beginPath(); g.moveTo(a, y - 16); g.lineTo(b, y - 16); g.moveTo(b - d * 7, y - 23); g.lineTo(b, y - 16); g.lineTo(b - d * 7, y - 9); g.stroke();
  g.fillStyle = '#fff'; g.font = '700 12px system-ui, sans-serif'; g.textAlign = 'center'; g.fillText('wind', x, y + 12);
}
/** A dotted line to where you would come down, and your speed next to the lander, so you never look away from it. */
function drawAid() {
  const l = lander, path = driftPath(l), risk = brakeUse(l), hot = risk > 0.55, col = hot ? '#ff8a7a' : path.pad ? '#7dffb0' : '#ffd166';
  g.fillStyle = col;
  let gone = 0, px = l.x, py = l.y;
  for (const p of path.pts) { gone += Math.hypot(p.x - px, p.y - py); px = p.x; py = p.y; if (gone < 16 / zoom || Math.hypot(p.x - l.x, p.y - l.y) < 24) continue; gone = 0; g.globalAlpha = 0.75; g.beginPath(); g.arc(p.x, p.y, 2.2 / Math.sqrt(zoom), 0, 7); g.fill(); }
  g.globalAlpha = 1;
  if (path.down) { const e = path.pts[path.pts.length - 1]; g.strokeStyle = col; g.lineWidth = 2.5 / zoom; g.beginPath(); g.ellipse(e.x, groundY(l.terrain, e.x), 15, 5, 0, 0, 7); g.stroke(); }
  // speed: green is safe to touch down
  const low = l.altitude < 130, side = Math.abs(l.slide) > SAFE.vx, tilt = Math.abs(l.angle) > SAFE.angle;
  const word = hot ? 'Fire!' : low && tilt ? 'Tilted' : low && side ? 'Sliding' : '';
  const k = 1 / (K * zoom), bad = l.vy > SAFE.vy, right = l.x < camX + W / (K * zoom) / 2 - 110 * k, x = l.x + (right ? 30 : -30);
  g.textAlign = right ? 'left' : 'right'; g.font = `900 ${19 * k}px system-ui, sans-serif`; g.fillStyle = bad ? '#ff8a7a' : '#7dffb0';
  g.fillText(`${l.vy > 0 ? '↓' : '↑'} ${Math.abs(Math.round(l.vy))}`, x, l.y + 2 * k);
  if (word) { g.font = `800 ${15 * k}px system-ui, sans-serif`; g.fillStyle = '#ffd166'; g.fillText(word, x, l.y + 20 * k); }
}
function drawLander() {
  const l = lander;
  g.save(); g.translate(l.x, l.y); g.rotate(l.angle);
  if (l.thrusting) {
    const f = 14 + Math.random() * 12;
    g.fillStyle = '#ffb347'; g.beginPath(); g.moveTo(-6, 9); g.lineTo(0, 9 + f); g.lineTo(6, 9); g.fill();
    g.fillStyle = '#fff3c4'; g.beginPath(); g.moveTo(-3, 9); g.lineTo(0, 9 + f * 0.5); g.lineTo(3, 9); g.fill();
  }
  g.strokeStyle = '#c8ccdc'; g.lineWidth = 2.5; g.lineCap = 'round';
  g.beginPath(); g.moveTo(-8, 4); g.lineTo(-LEG, LEG); g.moveTo(8, 4); g.lineTo(LEG, LEG); g.stroke();
  g.beginPath(); g.moveTo(-LEG - 4, LEG); g.lineTo(-LEG + 3, LEG); g.moveTo(LEG - 3, LEG); g.lineTo(LEG + 4, LEG); g.stroke();
  g.fillStyle = '#d8dcea'; g.beginPath(); g.moveTo(-11, -2); g.lineTo(11, -2); g.lineTo(9, 8); g.lineTo(-9, 8); g.closePath(); g.fill();
  g.fillStyle = '#eef1f8'; g.beginPath(); g.arc(0, -8, 9, 0, 7); g.fill();
  g.fillStyle = '#4a9cff'; g.beginPath(); g.arc(0, -9, 4.5, 0, 7); g.fill();
  g.fillStyle = 'rgba(255,255,255,0.6)'; g.beginPath(); g.arc(-1.5, -10.5, 1.5, 0, 7); g.fill();
  g.restore();
}

// ---------- loop ----------
const STEP = 1 / 120;
function input(): Input {
  if (demo || auto) return autopilot(lander);
  return {
    left: keys.has('ArrowLeft') || keys.has('KeyA') || touch.left,
    right: keys.has('ArrowRight') || keys.has('KeyD') || touch.right,
    thrust: keys.has('ArrowUp') || keys.has('KeyW') || keys.has('Space') || touch.thrust,
  };
}
function frame(now: number) {
  const dt = Math.min(0.05, (now - last) / 1000); last = now; clock += dt; blow(lander.windNow, dt);
  if (state === 'play' || state === 'menu' || (state === 'end' && endT < 3)) {
    acc += dt;
    while (acc >= STEP) {
      acc -= STEP;
      const was = lander.done;
      lander.step(STEP, input());
      if (lander.picked && !demo) { sfx('star', 1); banner('Fuel!'); lowWarned = false; }
      if (!was && lander.done) landedOrCrashed();
    }
    if (lander.thrusting) {
      const a = lander.angle;
      for (let i = 0; i < 2; i++) parts.push({ x: lander.x - Math.sin(a) * 12, y: lander.y + Math.cos(a) * 12, vx: -Math.sin(a) * 90 + (Math.random() - 0.5) * 40, vy: Math.cos(a) * 90 + (Math.random() - 0.5) * 30, t: 0, life: 0.5, c: Math.random() < 0.5 ? '#ffb347' : '#fff3c4', s: 2 + Math.random() * 2 });
      if (lander.altitude < 60) for (let i = 0; i < 2; i++) parts.push({ x: lander.x + (Math.random() - 0.5) * 50, y: lander.y + LEG + lander.altitude, vx: (Math.random() - 0.5) * 120, vy: -Math.random() * 30, t: 0, life: 0.8, c: 'rgba(200,204,220,0.8)', s: 2 + Math.random() * 3 });
    }
    if (!demo) {
      setThrust(state === 'play' && lander.thrusting);
      if (state === 'play' && lander.fuel > 0 && lander.fuel < lander.maxFuel * 0.2) { lowBeep -= dt; if (lowBeep <= 0) { sfx('low'); lowBeep = 0.8; } if (!lowWarned) { lowWarned = true; banner('Low fuel!'); } }
      if (state === 'play' && lander.fuel <= 0 && !fuelOutWarned) { fuelOutWarned = true; banner('Out of fuel!'); }
    }
    if (state === 'end') endT += dt;
    if (demo && lander.done) { endT += dt; if (endT > 2) { lander = new Lander(MISSIONS[Math.floor(Math.random() * MISSIONS.length)]); endT = 0; } }
  }
  for (const p of parts) { p.t += dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 20 * dt; }
  for (let i = parts.length - 1; i >= 0; i--) if (parts[i].t > parts[i].life) parts.splice(i, 1);
  draw();
  if (state === 'play') hud();
  coach();
  requestAnimationFrame(frame);
}
function landedOrCrashed() {
  const d = lander.done!;
  if (d.kind === 'crashed') {
    for (let i = 0; i < 60; i++) { const a = Math.random() * 6.28, sp = 40 + Math.random() * 160; parts.push({ x: lander.x, y: lander.y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 60, t: 0, life: 1 + Math.random(), c: ['#ffb347', '#ff6a4a', '#d8dcea', '#eef1f8'][i % 4], s: 2 + Math.random() * 3 }); }
  }
  if (demo) return;
  setThrust(false);
  if (d.kind === 'crashed') sfx('crash'); else sfx('land');
  state = 'end'; endT = 0;
  opened = '';
  if (d.kind === 'landed') {   // save right away, so a quick R can't lose the result
    const st = store.stars, sc = store.scores;
    prevBest = { stars: st[mi] || 0, score: sc[mi] || 0 };
    if (d.stars > prevBest.stars) { st[mi] = d.stars; store.stars = st; }
    const next = (worldOf(mi) + 1) * 4;
    if (next < MISSIONS.length && !prevBest.stars && isOpen(next, store.stars)) { const before = store.stars; before[mi] = 0; if (!isOpen(next, before)) opened = WORLDS[worldOf(next)].name; }
    if (d.score > prevBest.score) { sc[mi] = d.score; store.scores = sc; }
  }
  endTimer = window.setTimeout(showEnd, d.kind === 'landed' ? 900 : 1400);
}
let opened = '';
let prevBest = { stars: 0, score: 0 };
function showEnd() {
  endTimer = 0;
  const d = lander.done;
  if (!d || state !== 'end') return;
  $('touch-l').hidden = $('touch-r').hidden = true;
  if (d.kind === 'landed') {
    const prevScore = prevBest.score;
    const allDone = MISSIONS.every((_, i) => store.stars[i]);
    $('end-title').textContent = allDone && mi === MISSIONS.length - 1 ? 'All missions done!' : 'Landed!';
    $('end-stars').innerHTML = '★'.repeat(d.stars) + `<i style="color:rgba(255,255,255,.25);font-style:normal">${'★'.repeat(3 - d.stars)}</i>`;
    $('end-score').textContent = d.score.toLocaleString();
    const tips = [];
    if (d.soft <= 0.45) tips.push('touch down more gently');
    if (lander.fuel / lander.maxFuel <= 0.3) tips.push('save more fuel');
    $('end-text').textContent = `Pad ×${d.pad.mult}, ${Math.round(lander.fuel)} fuel left.` + (tips.length ? ` For more stars: ${tips.join(' and ')}.` : ' A perfect landing!') + (prevScore && d.score > prevScore ? ' New best!' : '') + (opened ? ` ${opened} is open!` : '');
    $('end-primary').textContent = mi < MISSIONS.length - 1 ? 'Next mission' : 'Missions';
    $('end-missions').hidden = mi === MISSIONS.length - 1; $('end-retry').hidden = false;
    for (let i = 0; i < d.stars; i++) setTimeout(() => sfx('star', i), 300 + i * 200);
  } else {
    $('end-title').textContent = 'Crashed!';
    $('end-stars').textContent = '';
    $('end-score').textContent = '💥';
    const tip: Record<string, string> = { 'Missed the pad': 'Steer over a flat pad before you touch down.', 'Crashed into the ground': 'Keep clear of the hills and land feet first.', 'Not upright enough': 'Turn the lander straight up just before touchdown.', 'Came down too fast': `Fire the engine to slow down: Down must be ${SAFE.vy} or less (green).`, 'Sliding sideways too fast': `Stop drifting first: Side must be ${SAFE.vx} or less (green).` };
    const empty = lander.fuel <= 0;
    $('end-text').textContent = empty ? `Out of fuel! ${d.reason}. Fire the engine in short bursts to make the fuel last.` : `${d.reason}. ${tip[d.reason] || ''}`;
    $('end-primary').textContent = 'Try again'; $('end-missions').hidden = false;
    $('end-retry').hidden = true;   // the big button already does it
  }
  $('hud').hidden = true;
  show('end');
}
function hud() {
  $('h-mission').textContent = W < 460 ? `M${mi + 1}` : `Mission ${mi + 1}`;
  const f = lander.fuel / lander.maxFuel, fuel = $('h-fuel');
  (fuel.firstElementChild as HTMLElement).style.width = `${f * 100}%`;
  fuel.classList.toggle('low', f < 0.2);
  const vy = Math.round(lander.vy), vx = Math.round(Math.abs(lander.slide));
  $('h-vy').textContent = `${vy > 0 ? '↓' : '↑'}${Math.abs(vy)}`;
  $('h-vx').textContent = `↔${vx}`;
  $('p-vy').classList.toggle('ok', lander.vy <= SAFE.vy); $('p-vy').classList.toggle('bad', lander.vy > SAFE.vy);
  $('p-vx').classList.toggle('ok', vx <= SAFE.vx); $('p-vx').classList.toggle('bad', vx > SAFE.vx);
}
// ---------- the first mission teaches itself ----------
let said = '', saidT = 0;
function coach() {
  const el = $('coach'), fresh = mi > 0 && mi % 4 === 0 && !store.stars[mi], on = state === 'play' && ((mi === 0 && !store.stars[0]) || (fresh && lander.time < 8));
  el.hidden = !on; el.classList.toggle('world', fresh);
  if (on && fresh) { const text = WORLDS[worldOf(mi)].new; if (said !== text) { said = text; el.textContent = text; } return; } // what is new on this world
  if (!on) { said = ''; return; }
  const a = advise(lander), hand = coarse, fire = hand ? 'ENGINE' : '↑';
  const text = lander.fuel >= lander.maxFuel - 0.5 ? `Hold ${fire} to slow your fall`
    : a === 'burn' ? `Too fast! Hold ${fire}`
    : a === 'upright' ? 'Turn the lander upright'
    : a === 'left' ? `Lean left ${hand ? '⟲' : '←'} a little, then fire`
    : a === 'right' ? `Lean right ${hand ? '⟳' : '→'} a little, then fire`
    : a === 'gentle' ? 'Gently now. Keep the number green'
    : 'Good. Short bursts, all the way down';
  if (text === said || (clock - saidT < 0.9 && a !== 'burn')) return; // long enough to read
  said = text; saidT = clock; el.textContent = text;
}
function banner(text: string) { const b = $('banner'); b.textContent = text; b.classList.remove('show'); void b.offsetWidth; b.classList.add('show'); }

// ---------- states ----------
function start(i: number) {
  clearTimeout(endTimer); endTimer = 0; lowWarned = fuelOutWarned = false;
  mi = i; demo = false; lander = new Lander(MISSIONS[i]); parts.length = 0; acc = 0; zoom = 1;
  state = 'play'; hideAll(); $('hud').hidden = false;
  $('touch-l').hidden = $('touch-r').hidden = !coarse;
  setPlaying(true); sfx('start'); hud();
  banner(i % 4 || store.stars[i] ? `${i + 1}. ${MISSIONS[i].name}` : WORLDS[worldOf(i)].name);
  saved.setItem(`${KEY}.last`, String(i));
}
function pause() { if (state !== 'play') return; state = 'paused'; setPlaying(false); setThrust(false); show('paused'); (document.activeElement as HTMLElement | null)?.blur(); }
function resume() { if (state !== 'paused') return; state = 'play'; hideAll(); setPlaying(true); last = performance.now(); acc = 0; }
const OVERLAYS = ['menu', 'missions', 'how', 'paused', 'end'];
function show(id: string) { for (const o of OVERLAYS) $(o).hidden = o !== id; $(id).querySelector<HTMLElement>('.btn.primary, .level:not(:disabled)')?.focus({ preventScroll: true }); }
function hideAll() { for (const o of OVERLAYS) $(o).hidden = true; }
function syncToggles() { const p = getPrefs(); $('music-btn').setAttribute('aria-pressed', String(p.music)); $('sfx-btn').setAttribute('aria-pressed', String(p.sfx)); }
function openMenu() {
  state = 'menu'; demo = true; setPlaying(false); setThrust(false); endT = 0;
  lander = new Lander(MISSIONS[Math.floor(Math.random() * MISSIONS.length)]); zoom = 1;
  $('hud').hidden = true; $('touch-l').hidden = $('touch-r').hidden = true;
  const st = store.stars, total = st.reduce((a, b) => a + (b || 0), 0), done = st.filter(Boolean).length;
  $('records').textContent = done ? `${done}/${MISSIONS.length} missions · ${total}/${MISSIONS.length * 3} ★ · total ${store.scores.reduce((a, b) => a + (b || 0), 0).toLocaleString()} pts` : '';
  $('play').textContent = done ? (done === MISSIONS.length ? 'Fly again' : `Fly mission ${unlocked() + 1}`) : 'Fly';
  syncToggles(); show('menu');
}
function openMissions() {
  const st = store.stars, sc = store.scores;
  $('mission-grid').innerHTML = MISSIONS.map((m, i) => {
    const ok = isOpen(i, st), s = st[i] || 0, k = worldOf(i), wd = WORLDS[k];
    const head = i % 4 ? '' : `<h3 style="--w:${LOOKS[k].chip}">${wd.name}<small>${ok ? wd.what : `Land any 2 missions on ${WORLDS[k - 1].name}`}</small></h3>`;
    return `${head}<button style="--w:${LOOKS[k].chip}" class="level" type="button" data-i="${i}" ${ok ? '' : 'disabled'}><b>${i + 1}</b><span>${m.name}</span>${ok ? `<span class="st">${'★'.repeat(s)}<i>${'★'.repeat(3 - s)}</i></span><em>${sc[i] ? `best ${sc[i]}` : m.gust ? 'gusts!' : m.wind ? 'wind!' : `gravity ${m.gravity}`}</em>` : '<span class="lock">🔒</span>'}</button>`;
  }).join('');
  $('mission-grid').querySelectorAll<HTMLButtonElement>('.level').forEach(b => b.addEventListener('click', () => { unlock(); sfx('click'); start(Number(b.dataset.i)); }));
  show('missions');
}

const click = (id: string, fn: () => void) => $(id).addEventListener('click', () => { unlock(); sfx('click'); fn(); });
click('play', () => start(store.stars.filter(Boolean).length === MISSIONS.length ? 0 : unlocked()));
click('missions-btn', openMissions);
click('missions-back', openMenu);
click('how-btn', () => show('how'));
click('how-close', openMenu);
click('pause', pause);
click('resume', resume);
click('retry', () => start(mi));
click('quit', openMenu);
click('end-primary', () => { if (lander.done?.kind === 'landed') { if (mi < MISSIONS.length - 1) start(mi + 1); else openMissions(); } else start(mi); });
click('end-retry', () => start(mi));
click('end-missions', openMissions);
click('music-btn', () => { setMusic(!getPrefs().music); syncToggles(); });
click('sfx-btn', () => { setSfx(!getPrefs().sfx); syncToggles(); });

for (const [id, k] of [['t-left', 'left'], ['t-right', 'right'], ['t-thrust', 'thrust']] as const) {
  const el = $(id);
  const set = (on: boolean) => { touch[k] = on; el.classList.toggle('on', on); };
  el.addEventListener('pointerdown', e => { e.preventDefault(); unlock(); set(true); try { el.setPointerCapture(e.pointerId); } catch { /* synthetic */ } });
  for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) el.addEventListener(ev, () => set(false));
  el.addEventListener('contextmenu', e => e.preventDefault());
}
const GAME_KEYS = ['ArrowUp', 'ArrowLeft', 'ArrowRight', 'ArrowDown', 'KeyW', 'KeyA', 'KeyD', 'Space'];
addEventListener('keydown', e => {
  unlock();
  if (GAME_KEYS.includes(e.code) && state === 'play') { e.preventDefault(); keys.add(e.code); }
  if (e.code === 'Escape' || e.code === 'KeyP') { if (state === 'play') return pause(); if (state === 'paused') return resume(); if (!$('how').hidden || !$('missions').hidden) return openMenu(); }
  if (e.code === 'KeyR' && (state === 'play' || state === 'end')) start(mi);
  if (state === 'end' && e.code === 'Enter' && document.activeElement === document.body) $('end-primary').click();
});
addEventListener('keyup', e => keys.delete(e.code));
addEventListener('blur', () => { keys.clear(); pause(); });
document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });

if ('serviceWorker' in navigator && import.meta.env.PROD) navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`).catch(() => {});
(window as unknown as Record<string, unknown>).__lander = { get state() { return state; }, get lander() { return lander; }, start, autopilot(on: boolean) { auto = on; } };

openMenu();
requestAnimationFrame(frame);
