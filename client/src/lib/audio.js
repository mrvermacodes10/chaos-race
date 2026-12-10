// All CHAOS RACE audio is synthesised at runtime with the Web Audio API — original sounds,
// zero asset downloads, zero licensing questions.
let ctx = null, master, musicGain, sfxGain, noiseBuf;
let settings = { music: 0.45, sfx: 0.8, muted: false };

function init() {
  if (ctx) return;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  ctx = new AC();
  const comp = ctx.createDynamicsCompressor();
  comp.threshold.value = -14; comp.ratio.value = 4;
  master = ctx.createGain();
  musicGain = ctx.createGain();
  sfxGain = ctx.createGain();
  musicGain.connect(master); sfxGain.connect(master); master.connect(comp); comp.connect(ctx.destination);
  noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 1.5, ctx.sampleRate);
  const d = noiseBuf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  apply();
}

function apply() {
  if (!ctx) return;
  master.gain.value = settings.muted ? 0 : 1;
  musicGain.gain.value = settings.music * 0.55;
  sfxGain.gain.value = settings.sfx;
}

export function applyAudioSettings(s) { settings = { ...settings, ...s }; apply(); }
export function unlockAudio() {
  init();
  if (ctx && ctx.state === 'suspended') ctx.resume();
  if (pendingTrack && !musicTimer) playMusic(pendingTrack);
}

function tone({ f = 440, to = null, dur = 0.15, type = 'sine', vol = 0.3, at = 0, attack = 0.005, dest = sfxGain, vib = 0 }) {
  if (!ctx) return;
  const t = ctx.currentTime + at;
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = type;
  o.frequency.setValueAtTime(f, t);
  if (to) o.frequency.exponentialRampToValueAtTime(to, t + dur);
  if (vib) {
    const l = ctx.createOscillator(), lg = ctx.createGain();
    l.frequency.value = 18; lg.gain.value = vib; l.connect(lg); lg.connect(o.frequency); l.start(t); l.stop(t + dur + 0.05);
  }
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g); g.connect(dest);
  o.start(t); o.stop(t + dur + 0.05);
}

function noise({ dur = 0.2, vol = 0.3, type = 'lowpass', f = 1000, to = null, q = 1, at = 0, dest = sfxGain }) {
  if (!ctx) return;
  const t = ctx.currentTime + at;
  const s = ctx.createBufferSource();
  s.buffer = noiseBuf;
  const fl = ctx.createBiquadFilter();
  fl.type = type; fl.frequency.setValueAtTime(f, t); fl.Q.value = q;
  if (to) fl.frequency.exponentialRampToValueAtTime(to, t + dur);
  const g = ctx.createGain();
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  s.connect(fl); fl.connect(g); g.connect(dest);
  s.start(t, Math.random()); s.stop(t + dur + 0.05);
}

const last = {};
export function sfx(name) {
  if (!ctx || settings.muted) return;
  const now = performance.now();
  if (last[name] && now - last[name] < 45) return; // de-dupe bursts
  last[name] = now;
  switch (name) {
    case 'click': tone({ f: 620, to: 920, dur: 0.07, type: 'square', vol: 0.12 }); break;
    case 'hover': tone({ f: 1250, dur: 0.035, type: 'sine', vol: 0.06 }); break;
    case 'back': tone({ f: 700, to: 420, dur: 0.09, type: 'square', vol: 0.1 }); break;
    case 'beep': tone({ f: 523, dur: 0.18, type: 'square', vol: 0.18 }); break;
    case 'go': [523, 659, 784, 1047].forEach((f, i) => tone({ f, dur: 0.45, type: 'square', vol: 0.11, at: i * 0.015 })); break;
    case 'jump': tone({ f: 280, to: 640, dur: 0.14, type: 'triangle', vol: 0.22 }); break;
    case 'land': noise({ dur: 0.09, vol: 0.18, f: 700 }); tone({ f: 130, to: 70, dur: 0.1, type: 'sine', vol: 0.18 }); break;
    case 'dive': noise({ dur: 0.28, vol: 0.22, type: 'bandpass', f: 500, to: 2400, q: 2 }); tone({ f: 420, to: 220, dur: 0.18, type: 'triangle', vol: 0.12 }); break;
    case 'hit': tone({ f: 190, to: 55, dur: 0.22, type: 'sawtooth', vol: 0.2 }); noise({ dur: 0.14, vol: 0.25, f: 1800 }); break;
    case 'bump': tone({ f: 240, to: 160, dur: 0.1, type: 'sine', vol: 0.18 }); break;
    case 'boing': tone({ f: 180, to: 760, dur: 0.38, type: 'sine', vol: 0.3, vib: 30 }); break;
    case 'checkpoint': [660, 880, 1320].forEach((f, i) => tone({ f, dur: 0.16, type: 'triangle', vol: 0.18, at: i * 0.07 })); break;
    case 'ding': tone({ f: 1320, dur: 0.25, type: 'sine', vol: 0.12 }); tone({ f: 1980, dur: 0.2, type: 'sine', vol: 0.05, at: 0.02 }); break;
    case 'qualify': [523, 659, 784, 1047, 1319].forEach((f, i) => tone({ f, dur: 0.22, type: 'square', vol: 0.12, at: i * 0.08 })); break;
    case 'eliminated': tone({ f: 420, to: 110, dur: 0.7, type: 'sawtooth', vol: 0.16 }); tone({ f: 300, to: 80, dur: 0.7, type: 'square', vol: 0.06, at: 0.1 }); break;
    case 'victory': {
      const seq = [[523, 0], [659, 0.12], [784, 0.24], [1047, 0.36], [784, 0.52], [1047, 0.64]];
      seq.forEach(([f, at]) => { tone({ f, dur: 0.22, type: 'square', vol: 0.13, at }); tone({ f: f / 2, dur: 0.22, type: 'triangle', vol: 0.12, at }); });
      [1047, 1319, 1568].forEach((f) => tone({ f, dur: 0.9, type: 'triangle', vol: 0.09, at: 0.8 }));
      break;
    }
    case 'lose': tone({ f: 392, dur: 0.3, type: 'triangle', vol: 0.16 }); tone({ f: 311, dur: 0.5, type: 'triangle', vol: 0.16, at: 0.3 }); break;
    case 'respawn': noise({ dur: 0.35, vol: 0.2, type: 'bandpass', f: 2600, to: 400, q: 1.5 }); tone({ f: 880, to: 1760, dur: 0.25, type: 'sine', vol: 0.1, at: 0.1 }); break;
    case 'fall': tone({ f: 900, to: 200, dur: 0.6, type: 'sine', vol: 0.12 }); break;
    case 'crack': noise({ dur: 0.12, vol: 0.2, type: 'highpass', f: 1800 }); break;
    case 'whoosh': noise({ dur: 0.3, vol: 0.12, type: 'bandpass', f: 800, to: 1600, q: 3 }); break;
    case 'join': tone({ f: 660, dur: 0.1, type: 'triangle', vol: 0.15 }); tone({ f: 990, dur: 0.14, type: 'triangle', vol: 0.15, at: 0.08 }); break;
    case 'ready': tone({ f: 880, dur: 0.08, type: 'square', vol: 0.1 }); tone({ f: 1320, dur: 0.12, type: 'square', vol: 0.1, at: 0.07 }); break;
    default: break;
  }
}

// ---------------- music sequencer ----------------
const NOTE = (n) => 440 * Math.pow(2, (n - 69) / 12);
const TRACKS = {
  menu: { bpm: 104, prog: [[60, 64, 67], [57, 60, 64], [53, 57, 60], [55, 59, 62]], drums: 'soft', lead: 'sine' },
  race: { bpm: 136, prog: [[60, 64, 67], [55, 59, 62], [57, 60, 64], [53, 57, 60]], drums: 'full', lead: 'square' },
  results: { bpm: 118, prog: [[65, 69, 72], [67, 71, 74], [64, 67, 71], [69, 72, 76]], drums: 'soft', lead: 'triangle' },
};
let musicTimer = null, pendingTrack = null, curTrack = null, step = 0, nextTime = 0;

export function playMusic(name) {
  pendingTrack = name;
  if (!ctx) return; // will start on first user gesture
  if (curTrack === name && musicTimer) return;
  stopMusic();
  if (!name) return;
  curTrack = name;
  step = 0;
  nextTime = ctx.currentTime + 0.08;
  musicTimer = setInterval(schedule, 25);
}
export function stopMusic() {
  if (musicTimer) clearInterval(musicTimer);
  musicTimer = null; curTrack = null;
}

function schedule() {
  const tr = TRACKS[curTrack];
  if (!tr || !ctx) return;
  const sixteenth = 60 / tr.bpm / 4;
  while (nextTime < ctx.currentTime + 0.12) {
    const at = nextTime - ctx.currentTime;
    const bar = Math.floor(step / 16) % tr.prog.length;
    const s = step % 16;
    const chord = tr.prog[bar];
    const mg = musicGain;
    // bass
    if (s % 4 === 0 || (tr.drums === 'full' && s % 8 === 6)) tone({ f: NOTE(chord[0] - 24), dur: sixteenth * 2.2, type: 'triangle', vol: 0.32, at, dest: mg });
    // arpeggio
    const arp = [0, 1, 2, 1, 2, 0, 1, 2];
    if (s % 2 === 0) {
      const n = chord[arp[(s / 2) % 8]] + (s >= 8 ? 12 : 0);
      tone({ f: NOTE(n), dur: sixteenth * 1.6, type: tr.lead, vol: tr.lead === 'square' ? 0.05 : 0.09, at, dest: mg });
    }
    // little melody hook every other bar
    if (Math.floor(step / 16) % 2 === 1 && (s === 0 || s === 6 || s === 10)) {
      tone({ f: NOTE(chord[s === 0 ? 2 : s === 6 ? 1 : 0] + 12), dur: sixteenth * 3, type: 'triangle', vol: 0.08, at, dest: mg });
    }
    // drums
    if (tr.drums === 'full') {
      if (s % 4 === 0) tone({ f: 150, to: 45, dur: 0.16, type: 'sine', vol: 0.5, at, dest: mg });
      if (s % 8 === 4) noise({ dur: 0.12, vol: 0.22, type: 'bandpass', f: 1800, q: 0.8, at, dest: mg });
      if (s % 2 === 0) noise({ dur: 0.03, vol: 0.07, type: 'highpass', f: 7000, at, dest: mg });
    } else {
      if (s === 0 || s === 8) tone({ f: 120, to: 50, dur: 0.14, type: 'sine', vol: 0.25, at, dest: mg });
      if (s % 4 === 2) noise({ dur: 0.025, vol: 0.04, type: 'highpass', f: 8000, at, dest: mg });
    }
    nextTime += sixteenth;
    step++;
  }
}
