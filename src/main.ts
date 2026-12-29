import './style.css';
import { LEG, Lander, MISSIONS, SAFE, WORLD_H, WORLD_W, advise, autopilot, brakeUse, driftPath, groundY, type Input } from './engine';
import { getPrefs, setMusic, setPlaying, setSfx, setThrust, sfx, unlock } from './audio';
import { saved } from './storage';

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
const unlocked = () => { const s = store.stars; let i = 0; while (s[i]) i++; return Math.min(MISSIONS.length - 1, i); };

type State = 'menu' | 'play' | 'paused' | 'end';
let state = 'menu' as State;
let mi = 0;
let lander = new Lander(MISSIONS[2]);
let demo = true;
let auto = false; // tests only: the autopilot flies the player's lander
let endTimer = 0, lowWarned = false, fuelOutWarned = false;
let W = 0, H = 0, dpr = 1, K = 1, zoom = 1, camX = WORLD_W / 2, camY = WORLD_H / 2, clock = 0, last = performance.now(), acc = 0, endT = 0, lowBeep = 0;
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
  K = W / H >= WORLD_W / WORLD_H ? H / WORLD_H : Math.max(W / WORLD_W, H / (WORLD_H * 1.05));
}
addEventListener('resize', resize); resize();

// ---------- drawing ----------
function draw() {
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  const sky = g.createLinearGradient(0, 0, 0, H); sky.addColorStop(0, '#05071a'); sky.addColorStop(1, '#1a2048');
  g.fillStyle = sky; g.fillRect(0, 0, W, H);
  for (const s of stars) { g.fillStyle = `rgba(255,255,255,${0.3 + 0.3 * Math.sin(clock * 0.7 + s.x * 40)})`; g.fillRect(s.x * W, s.y * H * 0.8, s.s, s.s); }
  // big planet in the sky
  g.fillStyle = '#2a3566'; g.beginPath(); g.arc(W * 0.82, H * 0.18, Math.min(W, H) * 0.09, 0, 7); g.fill();
  g.fillStyle = 'rgba(120,160,255,0.25)'; g.beginPath(); g.arc(W * 0.82 - Math.min(W, H) * 0.03, H * 0.18 - Math.min(W, H) * 0.02, Math.min(W, H) * 0.06, 0, 7); g.fill();
  // camera: zoom in near the ground
  const alt = lander.altitude;
  const wantZoom = state === 'menu' ? 1 : alt < 110 ? 1.9 : alt < 220 ? 1.35 : 1;
  zoom += (wantZoom - zoom) * 0.04;
  const S = K * zoom;
  const viewW = W / S, viewH = H / S;
  const tx = viewW >= WORLD_W ? WORLD_W / 2 : Math.max(viewW / 2, Math.min(WORLD_W - viewW / 2, lander.x));
  const ty = viewH >= WORLD_H ? WORLD_H - viewH / 2 : Math.max(viewH / 2 - 120, Math.min(WORLD_H - viewH / 2, lander.y + viewH * 0.1));
  camX += (tx - camX) * 0.08; camY += (ty - camY) * 0.08;
  g.translate(W / 2, H / 2); g.scale(S, S); g.translate(-camX, -camY);
  const t = lander.terrain;
  // ground
  const first = t.pts[0], lastP = t.pts[t.pts.length - 1];
  g.beginPath(); g.moveTo(-3000, WORLD_H + 400); g.lineTo(-3000, first.y);
  for (const p of t.pts) g.lineTo(p.x, p.y);
  g.lineTo(WORLD_W + 3000, lastP.y); g.lineTo(WORLD_W + 3000, WORLD_H + 400); g.closePath();
  const gr = g.createLinearGradient(0, 420, 0, WORLD_H); gr.addColorStop(0, '#9aa0b8'); gr.addColorStop(1, '#4a5070');
  g.fillStyle = gr; g.fill();
  g.strokeStyle = '#c8ccdc'; g.lineWidth = 2 / zoom; g.beginPath(); g.moveTo(-3000, first.y); t.pts.forEach(p => g.lineTo(p.x, p.y)); g.lineTo(WORLD_W + 3000, lastP.y); g.stroke();
  // the edges of the flying area
  g.strokeStyle = 'rgba(127,216,255,0.18)'; g.setLineDash([8, 10]); g.lineWidth = 2;
  for (const x of [0, WORLD_W]) { g.beginPath(); g.moveTo(x, -400); g.lineTo(x, groundY(t, x) - 6); g.stroke(); }
  g.setLineDash([]);
  // craters
  for (let i = 0; i < 18; i++) { const cx = (i * 211) % WORLD_W, cy = 640 + ((i * 37) % 60); g.fillStyle = 'rgba(40,44,70,0.35)'; g.beginPath(); g.ellipse(cx, cy, 14 + (i % 4) * 6, 4 + (i % 3) * 2, 0, 0, 7); g.fill(); }
  // pads with lights and multipliers
  for (const p of t.pads) {
    g.fillStyle = '#d8e8ff'; g.fillRect(p.x0, p.y - 2, p.x1 - p.x0, 5);
    const on = Math.sin(clock * 4) > 0;
    for (const x of [p.x0 + 3, p.x1 - 3]) { g.fillStyle = on ? '#7fd8ff' : '#2a5a80'; g.beginPath(); g.arc(x, p.y - 5, 3, 0, 7); g.fill(); }
    g.fillStyle = p.mult >= 4 ? '#ffd166' : '#ffffff'; g.font = '900 16px system-ui, sans-serif'; g.textAlign = 'center';
    g.fillText(`×${p.mult}`, (p.x0 + p.x1) / 2, p.y + 22);
  }
  // wind flag
  if (lander.mission.wind || lander.mission.gust) {
    const fx = 40, fy = 120, w = lander.windNow;
    g.strokeStyle = '#ccd'; g.lineWidth = 2; g.beginPath(); g.moveTo(fx, fy); g.lineTo(fx, fy - 40); g.stroke();
    g.fillStyle = '#ff7a7a'; g.beginPath(); g.moveTo(fx, fy - 40);
    for (let i = 0; i <= 6; i++) g.lineTo(fx + Math.sign(w) * i * (Math.abs(w) * 2.2) / 6, fy - 40 + Math.sin(clock * 6 + i) * 2);
    g.lineTo(fx, fy - 26); g.fill();
    g.fillStyle = '#fff'; g.font = '700 12px system-ui, sans-serif'; g.textAlign = 'left'; g.fillText(`wind ${w > 0 ? '→' : '←'}`, fx + 4, fy + 14);
  }
  // particles
  for (const p of parts) { g.globalAlpha = Math.max(0, 1 - p.t / p.life); g.fillStyle = p.c; g.beginPath(); g.arc(p.x, p.y, p.s, 0, 7); g.fill(); }
  g.globalAlpha = 1;
  if (state === 'play' || state === 'paused') drawAid();
  // lander
  if (!(lander.done?.kind === 'crashed')) drawLander();
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  // arrows at the screen edge pointing to pads that are out of view
  if (state !== 'menu') for (const p of t.pads) {
    const a0 = W / 2 + (p.x0 - camX) * S, a1 = W / 2 + (p.x1 - camX) * S;
    if (a1 > 0 && a0 < W) continue;   // some of the pad is on screen
    const sx = (a0 + a1) / 2, sy = Math.max(90, Math.min(H - 140, H / 2 + (p.y - camY) * S));
    const left = sx <= 0, ex = left ? 14 : W - 14;
    g.fillStyle = 'rgba(127,216,255,0.85)'; g.beginPath(); g.moveTo(ex, sy); g.lineTo(ex + (left ? 14 : -14), sy - 9); g.lineTo(ex + (left ? 14 : -14), sy + 9); g.fill();
    g.fillStyle = p.mult >= 4 ? '#ffd166' : '#fff'; g.font = '900 13px system-ui, sans-serif'; g.textAlign = left ? 'left' : 'right'; g.fillText(`×${p.mult}`, ex + (left ? 18 : -18), sy + 5);
  }
  // off-screen marker when the lander is above the view
  if (lander.y < camY - H / S / 2) { const x = W / 2 + (lander.x - camX) * S; g.fillStyle = '#7fd8ff'; g.beginPath(); g.moveTo(x, 66); g.lineTo(x - 8, 80); g.lineTo(x + 8, 80); g.fill(); }
}
/** A dotted line to where you would come down, and your speed next to the lander, so you never look away from it. */
function drawAid() {
  const l = lander, path = driftPath(l), risk = brakeUse(l), hot = risk > 0.55, col = hot ? '#ff8a7a' : path.pad ? '#7dffb0' : '#ffd166';
  g.fillStyle = col;
  let gone = 0, px = l.x, py = l.y;
  for (const p of path.pts) { gone += Math.hypot(p.x - px, p.y - py); px = p.x; py = p.y; if (gone < 16 / zoom || Math.hypot(p.x - l.x, p.y - l.y) < 24) continue; gone = 0; g.globalAlpha = 0.75; g.beginPath(); g.arc(p.x, p.y, 2.2 / Math.sqrt(zoom), 0, 7); g.fill(); }
  g.globalAlpha = 1;
  if (path.pts.length) { const e = path.pts[path.pts.length - 1]; g.strokeStyle = col; g.lineWidth = 2.5 / zoom; g.beginPath(); g.ellipse(e.x, groundY(l.terrain, e.x), 15, 5, 0, 0, 7); g.stroke(); }
  // speed: green is safe to touch down
  const low = l.altitude < 130, side = Math.abs(l.vx) > SAFE.vx, tilt = Math.abs(l.angle) > SAFE.angle;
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
  const dt = Math.min(0.05, (now - last) / 1000); last = now; clock += dt;
  if (state === 'play' || state === 'menu' || (state === 'end' && endT < 3)) {
    acc += dt;
    while (acc >= STEP) {
      acc -= STEP;
      const was = lander.done;
      lander.step(STEP, input());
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
  if (d.kind === 'landed') {   // save right away, so a quick R can't lose the result
    const st = store.stars, sc = store.scores;
    prevBest = { stars: st[mi] || 0, score: sc[mi] || 0 };
    if (d.stars > prevBest.stars) { st[mi] = d.stars; store.stars = st; }
    if (d.score > prevBest.score) { sc[mi] = d.score; store.scores = sc; }
  }
  endTimer = window.setTimeout(showEnd, d.kind === 'landed' ? 900 : 1400);
}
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
    $('end-text').textContent = `Pad ×${d.pad.mult}, ${Math.round(lander.fuel)} fuel left.` + (tips.length ? ` For more stars: ${tips.join(' and ')}.` : ' A perfect landing!') + (prevScore && d.score > prevScore ? ' New best!' : '');
    $('end-primary').textContent = mi < MISSIONS.length - 1 ? 'Next mission' : 'Missions';
    $('end-missions').hidden = mi === MISSIONS.length - 1;
    for (let i = 0; i < d.stars; i++) setTimeout(() => sfx('star', i), 300 + i * 200);
  } else {
    $('end-title').textContent = 'Crashed!';
    $('end-stars').textContent = '';
    $('end-score').textContent = '💥';
    const tip: Record<string, string> = { 'Missed the pad': 'Steer over a flat pad before you touch down.', 'Crashed into the ground': 'Keep clear of the hills and land feet first.', 'Not upright enough': 'Turn the lander straight up just before touchdown.', 'Came down too fast': `Fire the engine to slow down: Down must be ${SAFE.vy} or less (green).`, 'Sliding sideways too fast': `Stop drifting first: Side must be ${SAFE.vx} or less (green).` };
    const empty = lander.fuel <= 0;
    $('end-text').textContent = empty ? `Out of fuel! ${d.reason}. Fire the engine in short bursts to make the fuel last.` : `${d.reason}. ${tip[d.reason] || ''}`;
    $('end-primary').textContent = 'Try again'; $('end-missions').hidden = false;
  }
  $('hud').hidden = true;
  show('end');
}
function hud() {
  $('h-mission').textContent = W < 460 ? `M${mi + 1}` : `Mission ${mi + 1}`;
  const f = lander.fuel / lander.maxFuel, fuel = $('h-fuel');
  (fuel.firstElementChild as HTMLElement).style.width = `${f * 100}%`;
  fuel.classList.toggle('low', f < 0.2);
  const vy = Math.round(lander.vy), vx = Math.round(Math.abs(lander.vx));
  $('h-vy').textContent = `${vy > 0 ? '↓' : '↑'}${Math.abs(vy)}`;
  $('h-vx').textContent = `↔${vx}`;
  $('p-vy').classList.toggle('ok', lander.vy <= SAFE.vy); $('p-vy').classList.toggle('bad', lander.vy > SAFE.vy);
  $('p-vx').classList.toggle('ok', vx <= SAFE.vx); $('p-vx').classList.toggle('bad', vx > SAFE.vx);
}
// ---------- the first mission teaches itself ----------
let said = '', saidT = 0;
function coach() {
  const el = $('coach'), on = state === 'play' && mi === 0 && !store.stars[0];
  el.hidden = !on;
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
  banner(`${i + 1}. ${MISSIONS[i].name}`);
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
  const st = store.stars, sc = store.scores, open = unlocked();
  $('mission-grid').innerHTML = MISSIONS.map((m, i) => {
    const ok = i <= open, s = st[i] || 0;
    return `<button class="level" type="button" data-i="${i}" ${ok ? '' : 'disabled'}><b>${i + 1}</b><span>${m.name}</span>${ok ? `<span class="st">${'★'.repeat(s)}<i>${'★'.repeat(3 - s)}</i></span><em>${sc[i] ? `best ${sc[i]}` : m.gust ? 'gusts!' : m.wind ? 'wind!' : `gravity ${m.gravity}`}</em>` : '<span class="lock">🔒</span>'}</button>`;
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
