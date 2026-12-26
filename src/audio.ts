// All sound is synthesised with Web Audio: no audio files.
// Music: an original, slow and spacey synth-pad piece in A minor with a soft arpeggio.

import { saved } from './storage';

let ctx: AudioContext | null = null;
let master: GainNode, sfxBus: GainNode, musicBus: GainNode, verb: ConvolverNode;
const KEY = 'moon-lander';
const prefs = { music: saved.getItem(`${KEY}.music`) !== '0', sfx: saved.getItem(`${KEY}.sfx`) !== '0' };
const MUSIC_VOL = 0.32;

function ensure() {
  if (ctx) return ctx;
  const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  if (!AC) return null;
  ctx = new AC();
  master = ctx.createGain(); master.gain.value = 0.85; master.connect(ctx.destination);
  verb = ctx.createConvolver();
  const len = ctx.sampleRate * 2.5, buf = ctx.createBuffer(2, len, ctx.sampleRate);
  for (let ch = 0; ch < 2; ch++) { const d = buf.getChannelData(ch); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.5); }
  verb.buffer = buf;
  const wet = ctx.createGain(); wet.gain.value = 0.4; verb.connect(wet).connect(master);
  sfxBus = ctx.createGain(); sfxBus.gain.value = prefs.sfx ? 0.8 : 0; sfxBus.connect(master);
  musicBus = ctx.createGain(); musicBus.gain.value = prefs.music ? MUSIC_VOL : 0; musicBus.connect(master); musicBus.connect(verb);
  return ctx;
}
export function unlock() {
  const c = ensure();
  if (c && c.state === 'suspended') c.resume();
  if (c && !timer) startMusic();
}
export const getPrefs = () => ({ ...prefs });
export function setMusic(on: boolean) {
  prefs.music = on; saved.setItem(`${KEY}.music`, on ? '1' : '0');
  if (ctx) musicBus.gain.setTargetAtTime(on ? MUSIC_VOL : 0, ctx.currentTime, 0.1);
}
export function setSfx(on: boolean) {
  prefs.sfx = on; saved.setItem(`${KEY}.sfx`, on ? '1' : '0');
  if (ctx) sfxBus.gain.setTargetAtTime(on ? 0.8 : 0, ctx.currentTime, 0.05);
}

const mtof = (m: number) => 440 * 2 ** ((m - 69) / 12);
function tone(bus: AudioNode, t: number, f: number, vol: number, dur: number, type: OscillatorType = 'sine', f2?: number) {
  const c = ctx!;
  const o = c.createOscillator(); o.type = type; o.frequency.setValueAtTime(f, t);
  if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + dur);
  const g = c.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.005); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(bus); o.start(t); o.stop(t + dur + 0.05);
}
// music-box tine: sine plus a bright, fast-decaying overtone
function tine(bus: AudioNode, t: number, f: number, vol: number) {
  tone(bus, t, f, vol, 1.4, 'sine');
  tone(bus, t, f * 4.02, vol * 0.25, 0.25, 'sine');
}
function noiseHit(t: number, vol: number, dur: number, freq: number) {
  const c = ctx!;
  const b = c.createBuffer(1, c.sampleRate * dur, c.sampleRate);
  const d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  const n = c.createBufferSource(); n.buffer = b;
  const f = c.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = freq;
  const g = c.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  n.connect(f).connect(g).connect(sfxBus); n.start(t);
}


export type Sfx = 'land' | 'crash' | 'low' | 'click' | 'star' | 'start';
export function sfx(kind: Sfx, x = 0) {
  const c = ensure(); if (!c || !prefs.sfx) return;
  const t = c.currentTime + 0.005;
  switch (kind) {
    case 'land': tone(sfxBus, t, 160, 0.08, 0.15, 'triangle', 90); [69, 73, 76, 81].forEach((m, i) => tine(sfxBus, t + 0.15 + i * 0.09, mtof(m), 0.06)); break;
    case 'star': tine(sfxBus, t, mtof(88 + x * 2), 0.07); break;
    case 'crash': noiseHit(t, 0.3, 0.9, 260); tone(sfxBus, t, 110, 0.18, 0.7, 'sawtooth', 30); noiseHit(t + 0.1, 0.12, 0.6, 900); break;
    case 'low': tone(sfxBus, t, mtof(81), 0.04, 0.08, 'square'); break;
    case 'start': tone(sfxBus, t, mtof(69), 0.05, 0.15, 'sine'); tone(sfxBus, t + 0.12, mtof(76), 0.05, 0.2, 'sine'); break;
    case 'click': tone(sfxBus, t, mtof(84), 0.04, 0.06, 'square'); break;
  }
}

// ---- engine roar: looped noise through a low-pass, faded in while thrusting ----
let roar: { g: GainNode; f: BiquadFilterNode } | null = null;
export function setThrust(on: boolean) {
  const c = ensure(); if (!c) return;
  if (!roar) {
    const b = c.createBuffer(1, c.sampleRate, c.sampleRate), d = b.getChannelData(0);
    let v = 0; for (let i = 0; i < d.length; i++) { v = v * 0.96 + (Math.random() * 2 - 1) * 0.3; d[i] = v; }
    const n = c.createBufferSource(); n.buffer = b; n.loop = true;
    const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 500;
    const g = c.createGain(); g.gain.value = 0;
    n.connect(f).connect(g).connect(sfxBus); n.start();
    roar = { g, f };
  }
  roar.g.gain.setTargetAtTime(on ? 0.35 : 0, c.currentTime, on ? 0.04 : 0.08);
  roar.f.frequency.setTargetAtTime(on ? 700 : 300, c.currentTime, 0.1);
}

// ---- music: A minor, slow pads and a soft arpeggio, 70 BPM ----
let timer = 0, step = 0, next = 0, playing = false;
const BPM = 70;
export function setPlaying(on: boolean) { playing = on; }
function pad(t: number, f: number, vol: number, dur: number) {
  const c = ctx!, o = c.createOscillator(), o2 = c.createOscillator(), g = c.createGain(), lp = c.createBiquadFilter();
  o.type = 'sawtooth'; o2.type = 'sawtooth'; o.frequency.value = f; o2.frequency.value = f * 1.006; lp.type = 'lowpass'; lp.frequency.value = 700;
  g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + dur * 0.4); g.gain.linearRampToValueAtTime(0.0001, t + dur);
  o.connect(lp); o2.connect(lp); lp.connect(g).connect(musicBus); o.start(t); o2.start(t); o.stop(t + dur + 0.05); o2.stop(t + dur + 0.05);
}
// Am – F – C – G
const CH = [[57, 60, 64], [53, 57, 60], [48, 52, 55], [55, 59, 62]];
function scheduleStep(t: number, s: number) {
  const bar = Math.floor(s / 8) % 4, pos = s % 8;
  const ch = CH[bar];
  if (pos === 0) for (const n of ch) pad(t, mtof(n), 0.014, 60 / BPM * 4.2);
  if (pos === 0) tone(musicBus, t, mtof(ch[0] - 24), 0.06, 2.5, 'sine');
  const arp = [0, 1, 2, 1, 2, 0, 1, 2][pos];
  if (playing || pos % 2 === 0) tine(musicBus, t, mtof(ch[arp] + 24), 0.02);
}
function startMusic() {
  const c = ctx!;
  next = c.currentTime + 0.1;
  timer = window.setInterval(() => {
    if (c.state !== 'running') return;
    while (next < c.currentTime + 0.25) { scheduleStep(next, step++); next += 60 / BPM / 2; }
  }, 40);
}
document.addEventListener('visibilitychange', () => {
  if (!ctx) return;
  if (document.hidden) ctx.suspend(); else { ctx.resume(); next = ctx.currentTime + 0.1; }
});
