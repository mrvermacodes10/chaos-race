// Map definitions for CHAOS RACE. All moving obstacles are deterministic functions of
// round time t (seconds since round start), so every client sees the same state without
// streaming obstacle positions. Coordinates: y up, the course runs towards -z.

export const PAL = {
  cream: '#fff3dc', pink: '#ff6fae', hotpink: '#ff3d8b', orange: '#ff9a3d', yellow: '#ffd84a',
  lime: '#8be04e', mint: '#43e0c0', sky: '#4cc3ff', blue: '#3b7bff', purple: '#9d6bff',
  red: '#ff4d5e', white: '#ffffff', teal: '#22b7a6', lilac: '#c9a8ff', peach: '#ffb98a',
};

const TAU = Math.PI * 2;

// ---------- obstacle builders ----------
let _id = 0;
const nid = () => `o${_id++}`;
const box = (pos, size, color, extra = {}) => ({ id: nid(), type: 'box', pos, size, color, ...extra });
const cyl = (pos, r, h, color, extra = {}) => ({ id: nid(), type: 'cyl', pos, r, h, color, ...extra });
const mover = (shape, from, to, period, phase, dims, color, extra = {}) => ({
  id: nid(), type: 'mover', shape, from, to, period, phase, ...dims, color, ...extra,
});
const spinner = (pos, armLen, speed, extra = {}) => ({
  id: nid(), type: 'spinner', pos, armLen, speed, arms: 2, armR: 0.42, axis: 'y', phase: 0, color: PAL.red, hazard: true, ...extra,
});
const turntable = (pos, r, speed, color, extra = {}) => ({ id: nid(), type: 'turntable', pos, r, h: 1, speed, color, ...extra });
const pendulum = (pos, len, period, phase, extra = {}) => ({
  id: nid(), type: 'pendulum', pos, len, period, phase, amp: 1.05, axis: 'z', head: [2.6, 2.6, 2.6], color: PAL.purple, hazard: true, ...extra,
});
const bumper = (pos, r, strength, extra = {}) => ({ id: nid(), type: 'bumper', pos, r, strength, color: PAL.yellow, ...extra });
const tilter = (pos, size, axis, amp, period, phase, color, extra = {}) => ({
  id: nid(), type: 'tilter', pos, size, axis, amp, period, phase, color, slippery: true, ...extra,
});
const pusher = (pos, size, dir, dist, period, phase, extra = {}) => ({
  id: nid(), type: 'pusher', pos, size, dir, dist, period, phase, color: PAL.orange, hazard: true, ...extra,
});

function startArea(ob, z = 4) {
  ob.push(box([0, -1, z], [22, 2, 18], PAL.cream, { pattern: 'checker', accent: PAL.sky }));
  // side bumpers on the start pad edges, purely so the start feels enclosed
  ob.push(box([-11.6, 0.6, z], [1.2, 1.2, 18], PAL.pink, { rounded: true }));
  ob.push(box([11.6, 0.6, z], [1.2, 1.2, 18], PAL.pink, { rounded: true }));
  ob.push(box([0, 0.6, z + 9.4], [22, 1.2, 1.2], PAL.pink, { rounded: true }));
}
function spawnRow(z = 8, y = 1.2) {
  return [-7.5, -4.5, -1.5, 1.5, 4.5, 7.5].map((x) => [x, y, z]);
}
const cp = (z, width, spawn, y = 0) => ({ pos: [0, y + 5, z], size: [width, 26, 3], spawn });

// ================================================================
// MAP 1 — SKY SCRAMBLE
// ================================================================
function skyScramble() {
  _id = 0;
  const ob = [];
  startArea(ob);

  // Section A — Sweeper Lane
  ob.push(box([0, -1, -23.5], [14, 2, 37], PAL.sky, { pattern: 'stripes', accent: PAL.white }));
  [[-12, 3.0, 0], [-19.5, 2.4, 0.4], [-27, 3.4, 0.15], [-34.5, 2.8, 0.7]].forEach(([z, per, ph]) => {
    ob.push(mover('box', [-5.2, 0.75, z], [5.2, 0.75, z], per, ph, { size: [3.4, 1.5, 1.5] }, PAL.orange, { hazard: true, rounded: true }));
  });
  // side pushers that try to shove you off the lane
  ob.push(pusher([-9.4, 0.8, -16], [2.5, 1.6, 3], [1, 0, 0], 4.2, 2.6, 0));
  ob.push(pusher([9.4, 0.8, -24], [2.5, 1.6, 3], [-1, 0, 0], 4.2, 2.6, 0.5));
  ob.push(pusher([-9.4, 0.8, -31], [2.5, 1.6, 3], [1, 0, 0], 4.2, 2.2, 0.25));

  // Section B — Hop Islands (3 lanes of floating discs, some bob, some drift)
  const rows = [-46.5, -52.5, -58.5, -64.5, -70.5, -76.5];
  const lanes = [-5, 0, 5];
  const islandColors = [PAL.lime, PAL.mint, PAL.yellow, PAL.pink];
  rows.forEach((z, ri) => {
    lanes.forEach((x, li) => {
      if ((ri + li) % 3 === 2 && ri > 0) return; // holes in the grid
      const c = islandColors[(ri + li) % islandColors.length];
      const kind = (ri * 3 + li) % 4;
      if (kind === 1) {
        ob.push(mover('cyl', [x, -1.6, z], [x, 0.0, z], 3.2, (ri + li) * 0.21, { r: 2.3, h: 1.2 }, c));
      } else if (kind === 3 && li !== 1) {
        ob.push(mover('cyl', [x - 1.6, -0.6, z], [x + 1.6, -0.6, z], 4, ri * 0.17, { r: 2.3, h: 1.2 }, c));
      } else {
        ob.push(cyl([x, -0.6, z], 2.3, 1.2, c));
      }
    });
  });

  // Landing pad + Spin Plaza
  ob.push(box([0, -1, -81.5], [12, 2, 6], PAL.cream, { pattern: 'checker', accent: PAL.pink }));
  ob.push(cyl([0, -1, -97], 13.5, 2, PAL.lilac, { pattern: 'rings', accent: PAL.white }));
  ob.push(cyl([0, 1.5, -97], 1.3, 3, PAL.white, { decorRing: PAL.red }));
  ob.push(spinner([0, 0.6, -97], 13.2, 1.05, { color: PAL.red }));
  ob.push(spinner([0, 2.6, -97], 9, -0.7, { color: PAL.blue, arms: 3, armR: 0.38 }));
  [[-9, -89], [9, -89], [-9, -105], [9, -105]].forEach(([x, z]) => ob.push(bumper([x, 0.2, z], 1.3, 13)));

  // Section D — Hammer Bridges
  ob.push(box([0, -1, -112.5], [14, 2, 4], PAL.cream));
  ob.push(box([-3.6, -1, -129], [2.6, 2, 30], PAL.yellow, { pattern: 'stripes', accent: PAL.orange }));
  ob.push(box([3.6, -1, -129], [2.6, 2, 30], PAL.yellow, { pattern: 'stripes', accent: PAL.orange }));
  [[-118, 2.9, 0], [-125, 3.3, 0.5], [-132, 2.7, 0.25], [-139, 3.1, 0.75]].forEach(([z, per, ph]) => {
    ob.push(pendulum([0, 10.5, z], 8.6, per, ph));
  });
  ob.push({ id: nid(), type: 'gantry', pos: [0, 10.5, -128.5], length: 26, width: 18 });

  // Checkpoint pad
  ob.push(box([0, -1, -148], [16, 2, 8], PAL.cream, { pattern: 'checker', accent: PAL.mint }));

  // Section E — Turntables
  ob.push(turntable([0, -0.5, -158], 5.5, 0.9, PAL.mint));
  ob.push(turntable([4, -0.5, -170.5], 5.5, -0.8, PAL.sky));
  ob.push(turntable([-3, -0.5, -183], 5.5, 0.7, PAL.pink));
  ob.push(spinner([-3, 0.55, -183], 5.2, -1.6, { color: PAL.orange, arms: 2 }));

  // Section F — Shuttle Gap
  ob.push(box([0, -1, -192.5], [14, 2, 6], PAL.cream));
  [[-199, 0], [-205.5, 0.33], [-212, 0.66]].forEach(([z, ph]) => {
    ob.push(mover('box', [-6, -0.5, z], [6, -0.5, z], 4.2, ph, { size: [5, 1, 5] }, PAL.blue, { rounded: true }));
  });
  ob.push(box([9.2, -0.5, -205.5], [1.1, 1, 19], PAL.red, { rounded: true })); // risky tightrope
  ob.push(pusher([13.2, 0.7, -205.5], [2, 1.4, 2.4], [-1, 0, 0], 3, 2.4, 0.3));

  // Section G — Bounce Wall up to the upper deck
  ob.push(box([0, -1, -222], [18, 2, 16], PAL.cream, { pattern: 'checker', accent: PAL.yellow }));
  [-6, -2, 2, 6].forEach((x) => ob.push(bumper([x, 0.2, -227.6], 1.35, 20.5)));
  // side staircase alternative (harder, slower)
  [0, 1, 2, 3, 4].forEach((i) => ob.push(box([-10.5, -1 + 1.25 * (i + 1), -219 - i * 2.4], [3, 2, 2.4], PAL.peach, { rounded: true })));
  ob.push(box([0, 2, -240], [18, 8, 18], PAL.pink, { pattern: 'stripes', accent: PAL.white }));
  ob.push(spinner([0, 6.6, -236], 5.6, 1.7, { color: PAL.blue, arms: 3 }));
  ob.push(spinner([-5, 6.6, -244.5], 4, -2.0, { color: PAL.red, arms: 2 }));
  ob.push(spinner([5, 6.6, -244.5], 4, 2.0, { color: PAL.red, arms: 2 }));

  // Finish
  ob.push(box([0, 4, -258.5], [22, 4, 13], PAL.cream, { pattern: 'checker', accent: PAL.purple }));
  ob.push({ id: nid(), type: 'arch', pos: [0, 6, -254.5], width: 20, label: 'FINISH', finish: true });

  return {
    id: 'sky-scramble',
    name: 'Sky Scramble',
    mode: 'race',
    blurb: 'A candy-coloured gauntlet floating above the clouds. Sweepers, spinners, hammers and a bounce wall stand between you and the crown.',
    timeLimit: 180,
    minFinishTime: 22,
    killY: -18,
    spawns: spawnRow(),
    gate: { pos: [0, 2, -5.4], size: [22, 4, 0.6] },
    checkpoints: [
      cp(-40, 16, [0, 1.2, -39]),
      cp(-81.5, 30, [0, 1.2, -81]),
      cp(-147, 30, [0, 1.2, -147]),
      cp(-219, 30, [0, 1.2, -218]),
    ],
    finish: { pos: [0, 9, -259.5], size: [22, 8, 10] },
    obstacles: ob,
    theme: { top: '#3f8cff', mid: '#8fd0ff', horizon: '#ffd6ec', fog: '#cfe7ff', sun: '#fff4d6' },
    length: 262,
  };
}

// ================================================================
// MAP 2 — SPIN CYCLE
// ================================================================
function spinCycle() {
  _id = 0;
  const ob = [];
  startArea(ob);
  ob.push(box([0, -1, -24], [14, 2, 38], PAL.purple, { pattern: 'stripes', accent: PAL.lilac }));
  [[-12, 1.3, PAL.red], [-24, -1.6, PAL.orange], [-36, 1.9, PAL.red]].forEach(([z, s, c]) => ob.push(spinner([0, 0.6, z], 7, s, { color: c })));
  ob.push(spinner([0, 2.4, -30], 7, -0.9, { color: PAL.blue }));

  // turntable chain
  const discs = [[-3, -50], [3.5, -61], [-3, -72], [3.5, -83], [0, -94]];
  discs.forEach(([x, z], i) => {
    ob.push(turntable([x, -0.5, z], 5, i % 2 ? -1.1 : 1.0, [PAL.mint, PAL.sky, PAL.yellow, PAL.pink, PAL.lime][i]));
    if (i % 2 === 1) ob.push(spinner([x, 0.55, z], 4.6, i % 4 === 1 ? 1.8 : -1.8, { color: PAL.orange }));
  });
  ob.push(box([0, -1, -104], [12, 2, 6], PAL.cream, { pattern: 'checker', accent: PAL.purple }));

  // The Blender
  ob.push(turntable([0, -1, -120], 12, 0.35, PAL.lilac, { h: 2, pattern: 'rings' }));
  ob.push(cyl([0, 1.6, -120], 1.2, 3.2, PAL.white, { decorRing: PAL.blue }));
  ob.push(spinner([0, 0.6, -120], 11.6, 1.2, { color: PAL.red, arms: 2 }));
  ob.push(spinner([0, 2.3, -120], 11.6, -0.8, { color: PAL.blue, arms: 2, phase: Math.PI / 2 }));

  // Windmill walk
  ob.push(box([0, -1, -147], [10, 2, 22], PAL.sky, { pattern: 'stripes', accent: PAL.white }));
  ob.push(spinner([0, 4.5, -141], 5.6, 1.4, { axis: 'z', arms: 4, color: PAL.yellow, armR: 0.5 }));
  ob.push(spinner([0, 4.5, -152], 5.6, -1.2, { axis: 'z', arms: 4, color: PAL.orange, armR: 0.5, phase: 0.4 }));

  ob.push(box([0, -1, -166], [20, 2, 14], PAL.cream, { pattern: 'checker', accent: PAL.mint }));
  ob.push({ id: nid(), type: 'arch', pos: [0, 0, -163], width: 18, label: 'FINISH', finish: true });

  return {
    id: 'spin-cycle',
    name: 'Spin Cycle',
    mode: 'race',
    blurb: 'Everything spins. Propellers, turntables, a giant blender and windmills. Keep your lunch down.',
    timeLimit: 150,
    minFinishTime: 15,
    killY: -18,
    spawns: spawnRow(),
    gate: { pos: [0, 2, -5.4], size: [22, 4, 0.6] },
    checkpoints: [cp(-42, 16, [0, 1.2, -40]), cp(-104, 30, [0, 1.2, -104]), cp(-137, 30, [0, 1.2, -137.5])],
    finish: { pos: [0, 3, -168], size: [20, 8, 10] },
    obstacles: ob,
    theme: { top: '#6a4bff', mid: '#b49bff', horizon: '#ffd0f0', fog: '#e2d6ff', sun: '#fff0f8' },
    length: 168,
  };
}

// ================================================================
// MAP 3 — LAST TILES (survival)
// ================================================================
function lastTiles() {
  _id = 0;
  const ob = [];
  const N = 8, S = 3.2, G = 0.18;
  const half = ((N - 1) * (S + G)) / 2;
  const layers = [{ y: 0, color: PAL.sky }, { y: -12, color: PAL.pink }];
  let tid = 0;
  layers.forEach((L, li) => {
    for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) {
      const x = -half + i * (S + G), z = -half + j * (S + G);
      const alt = (i + j) % 2 === 0;
      ob.push({ id: nid(), type: 'tile', tileId: tid++, pos: [x, L.y - 0.4, z], size: [S, 0.8, S], color: alt ? L.color : PAL.white, layer: li });
    }
  });
  // holdUntilGo: the sweeper waits (arms parked between spawn points) until the round starts
  ob.push(spinner([0, 0.6, 0], 12, 0.6, { color: PAL.red, arms: 2, floating: true, holdUntilGo: true, phase: Math.PI / 6 }));
  const spawns = [];
  for (let k = 0; k < 6; k++) {
    const a = (k / 6) * TAU;
    spawns.push([Math.cos(a) * 8, 1.4, Math.sin(a) * 8]);
  }
  return {
    id: 'last-tiles',
    name: 'Last Tiles',
    mode: 'survival',
    blurb: 'Tiles drop a moment after you step on them. Two floors, one sweeper, last bean standing wins.',
    timeLimit: 120,
    minFinishTime: 0,
    killY: -26,
    spawns,
    gate: null,
    checkpoints: [],
    finish: null,
    obstacles: ob,
    tileCount: tid,
    tileFallDelay: 0.75,
    theme: { top: '#1f7bd6', mid: '#77c8ff', horizon: '#ffe3c2', fog: '#d4ecff', sun: '#fff1cf' },
    length: 1,
  };
}

// ================================================================
// MAP 4 — TILTED TOWERS
// ================================================================
function tiltedTowers() {
  _id = 0;
  const ob = [];
  startArea(ob);
  // seesaw lane
  ob.push(box([0, -1, -8.5], [14, 2, 3], PAL.cream));
  [[-15, 'x', 0], [-24, 'x', 0.5], [-33, 'z', 0.25]].forEach(([z, ax, ph], i) => {
    ob.push(tilter([0, -0.5, z], [10, 1, 8], ax, 0.32, 3.4 + i * 0.3, ph, [PAL.lime, PAL.yellow, PAL.mint][i], { rounded: true }));
  });
  ob.push(box([0, -1, -42], [12, 2, 5], PAL.cream, { pattern: 'checker', accent: PAL.orange }));

  // the tower climb — tilting steps spiralling upward
  const steps = [];
  let y = 0;
  for (let i = 0; i < 9; i++) {
    y += 1.1;
    const a = i * 0.75;
    const x = Math.sin(a) * 6;
    const z = -48 - i * 5.2;
    steps.push([x, y, z]);
    ob.push(tilter([x, y - 0.5, z], [4.6, 1, 4.6], i % 2 ? 'x' : 'z', 0.22, 2.6 + (i % 3) * 0.4, i * 0.13, [PAL.peach, PAL.pink, PAL.lilac][i % 3], { rounded: true }));
    if (i % 3 === 2) ob.push(cyl([x, y - 6, z], 0.7, 10, PAL.white, { noCollide: true }));
  }
  const topY = y;
  ob.push(box([0, topY - 1, -100], [14, 2, 8], PAL.cream, { pattern: 'checker', accent: PAL.purple }));

  // wobbly bridge across: a line of small tilters + pendulums
  for (let i = 0; i < 5; i++) {
    ob.push(tilter([0, topY - 0.5, -108.5 - i * 4.6], [5, 1, 4], 'z', 0.38, 2.2 + i * 0.25, i * 0.3, i % 2 ? PAL.sky : PAL.mint));
  }
  ob.push(pendulum([0, topY + 9, -113], 7.5, 3.0, 0.1, { axis: 'z' }));
  ob.push(pendulum([0, topY + 9, -122], 7.5, 2.7, 0.6, { axis: 'z' }));
  ob.push({ id: nid(), type: 'gantry', pos: [0, topY + 9, -117.5], length: 16, width: 16 });

  ob.push(box([0, topY - 1, -138], [20, 2, 14], PAL.cream, { pattern: 'checker', accent: PAL.yellow }));
  ob.push({ id: nid(), type: 'arch', pos: [0, topY, -135], width: 18, label: 'FINISH', finish: true });

  return {
    id: 'tilted-towers',
    name: 'Tilted Towers',
    mode: 'race',
    blurb: 'Slippery seesaws, a wobbling spiral staircase and a bridge that will not sit still. Balance is everything.',
    timeLimit: 170,
    minFinishTime: 15,
    killY: -18,
    spawns: spawnRow(),
    gate: { pos: [0, 2, -5.4], size: [22, 4, 0.6] },
    checkpoints: [cp(-42, 16, [0, 1.2, -42]), cp(-100, 40, [0, topY + 1.2, -100], topY)],
    finish: { pos: [0, topY + 3, -140], size: [20, 8, 10] },
    obstacles: ob,
    theme: { top: '#ff7a59', mid: '#ffb38a', horizon: '#ffe9b8', fog: '#ffe1c7', sun: '#fff5d0' },
    length: 140,
  };
}

export const MAPS = [skyScramble(), spinCycle(), lastTiles(), tiltedTowers()];
export const MAP_BY_ID = Object.fromEntries(MAPS.map((m) => [m.id, m]));
export const DEFAULT_MAP = 'sky-scramble';

// ---------- deterministic kinematics ----------
const ease = (x) => 0.5 - 0.5 * Math.cos(x);

// Returns { p: [x,y,z], r: [rx,ry,rz] } (Euler XYZ) for moving obstacles at time t.
export function kinematicState(o, t) {
  switch (o.type) {
    case 'mover': {
      const k = ease((TAU * t) / o.period + o.phase * TAU);
      return { p: [0, 1, 2].map((i) => o.from[i] + (o.to[i] - o.from[i]) * k), r: [0, 0, 0] };
    }
    case 'pusher': {
      // quick punch out, hold, slow retract
      let u = ((t / o.period + o.phase) % 1 + 1) % 1;
      let k;
      if (u < 0.12) k = u / 0.12;
      else if (u < 0.35) k = 1;
      else if (u < 0.8) k = 1 - (u - 0.35) / 0.45;
      else k = 0;
      k = k * k * (3 - 2 * k);
      return { p: [0, 1, 2].map((i) => o.pos[i] + o.dir[i] * o.dist * k), r: [0, 0, 0] };
    }
    case 'spinner': {
      // t is negative during the countdown; obstacles flagged holdUntilGo stay still until GO
      const a = o.speed * (o.holdUntilGo ? Math.max(0, t) : t) + (o.phase || 0);
      if (o.axis === 'z') return { p: o.pos, r: [0, 0, a] };
      if (o.axis === 'x') return { p: o.pos, r: [a, 0, 0] };
      return { p: o.pos, r: [0, a, 0] };
    }
    case 'turntable':
      return { p: o.pos, r: [0, o.speed * t, 0] };
    case 'pendulum': {
      const a = o.amp * Math.sin((TAU * t) / o.period + o.phase * TAU);
      return o.axis === 'x' ? { p: o.pos, r: [a, 0, 0] } : { p: o.pos, r: [0, 0, a] };
    }
    case 'tilter': {
      const a = o.amp * Math.sin((TAU * t) / o.period + o.phase * TAU);
      return o.axis === 'x' ? { p: o.pos, r: [a, 0, 0] } : { p: o.pos, r: [0, 0, a] };
    }
    default:
      return { p: o.pos, r: [0, 0, 0] };
  }
}

export const KINEMATIC_TYPES = new Set(['mover', 'pusher', 'spinner', 'turntable', 'pendulum', 'tilter']);

export function insideBox(p, b, pad = 0) {
  return (
    Math.abs(p[0] - b.pos[0]) <= b.size[0] / 2 + pad &&
    Math.abs(p[1] - b.pos[1]) <= b.size[1] / 2 + pad &&
    Math.abs(p[2] - b.pos[2]) <= b.size[2] / 2 + pad
  );
}

// Where a racer reappears after falling off. Used by both the server (to validate the
// teleport) and the client (to perform it). Qualified players go back to the finish platform;
// everyone else to their last checkpoint, or their start spot.
export function respawnPoint(map, { cp = -1, spawn, qualified = false }) {
  if (map.mode !== 'race') return spawn;
  if (qualified && map.finish) {
    const f = map.finish;
    return [f.pos[0], f.pos[1] - f.size[1] / 2 + 1.2, f.pos[2]];
  }
  return cp >= 0 && map.checkpoints[cp] ? map.checkpoints[cp].spawn : spawn;
}

// progress metric for ordering racers who did not finish (higher = further)
export function progressOf(map, pos, cp) {
  if (map.mode !== 'race') return 0;
  return (cp + 1) * 1000 + Math.max(0, -pos[2]);
}
