import * as THREE from 'three';
import { kinematicState } from '../../../shared/maps.js';
import { G, serverNow } from './G.js';

const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _m0 = new THREE.Matrix4();
const _m1 = new THREE.Matrix4();
const _v = new THREE.Vector3();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3(1, 1, 1);

const TILE_G = 26;

// state for any registered kinematic obstacle (including falling tiles)
export function stateAt(o, t) {
  if (o.type === 'tile') {
    const at = G.tiles[o.tileId];
    if (!at) return { p: o.pos, r: [0, 0, 0] };
    const fallT = (G.roundStart + t * 1000 - at) / 1000;
    if (fallT <= 0) return { p: o.pos, r: [0, 0, 0] };
    return { p: [o.pos[0], o.pos[1] - 0.5 * TILE_G * fallT * fallT, o.pos[2]], r: [fallT * 0.6, 0, fallT * 0.4] };
  }
  if (o.type === 'gate') {
    // the start gate sinks away once the round begins
    const k = Math.min(1, Math.max(0, t / 0.6));
    return { p: [o.pos[0], o.pos[1] - k * 6 - (t > 0.6 ? 500 : 0), o.pos[2]], r: [0, 0, 0] };
  }
  return kinematicState(o, t);
}

function matrixOf(o, t, out) {
  const s = stateAt(o, t);
  _e.set(s.r[0], s.r[1], s.r[2]);
  _q.setFromEuler(_e);
  _p.set(s.p[0], s.p[1], s.p[2]);
  return out.compose(_p, _q, _s);
}

// world-space velocity of the obstacle surface at `point` (THREE.Vector3)
export function pointVelocity(o, point, t, out = new THREE.Vector3()) {
  const h = 1 / 60;
  matrixOf(o, t, _m0);
  matrixOf(o, t + h, _m1);
  _v.copy(point).applyMatrix4(_m0.invert());
  _v.applyMatrix4(_m1);
  return out.copy(_v).sub(point).divideScalar(h);
}

// keep a smooth simulation clock locked to the shared server clock
export function advanceSimClock(dt) {
  const real = (serverNow() - G.roundStart) / 1000;
  G.simT += dt;
  const err = real - G.simT;
  if (Math.abs(err) > 0.3) G.simT = real;
  else G.simT += err * 0.08;
  return G.simT;
}

const _pos = { x: 0, y: 0, z: 0 };
const _rot = { x: 0, y: 0, z: 0, w: 1 };
export function updateKinematics(t) {
  for (const { o, body } of G.kin.values()) {
    if (!body) continue;
    const s = stateAt(o, t);
    _pos.x = s.p[0]; _pos.y = s.p[1]; _pos.z = s.p[2];
    _e.set(s.r[0], s.r[1], s.r[2]);
    _q.setFromEuler(_e);
    _rot.x = _q.x; _rot.y = _q.y; _rot.z = _q.z; _rot.w = _q.w;
    body.setNextKinematicTranslation(_pos);
    body.setNextKinematicRotation(_rot);
  }
}
