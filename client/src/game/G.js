// Mutable, non-React game state shared between the network layer and the render loop.
import * as THREE from 'three';

const listeners = new Map();

export const G = {
  clockOffset: 0, // serverTime = Date.now() + clockOffset
  roundStart: 0,
  local: {
    pos: new THREE.Vector3(),
    vel: new THREE.Vector3(),
    yaw: Math.PI,
    anim: 0,
    alive: true,
    correction: null,
    respawnRequest: false,
  },
  cam: { yaw: 0, pitch: 0.32, dist: 7.5 },
  remote: new Map(), // id -> { buf: [{t,p:[x,y,z],yaw,anim}], pos: Vector3, yaw, anim, speed }
  tiles: {}, // tileId -> serverTime when it drops
  spectateId: null,
  kin: new Map(), // obstacle id -> { o, body }
  simT: 0,
};

export const serverNow = () => Date.now() + G.clockOffset;
export const roundTime = () => (serverNow() - G.roundStart) / 1000;

export function on(ev, fn) {
  if (!listeners.has(ev)) listeners.set(ev, new Set());
  listeners.get(ev).add(fn);
  return () => listeners.get(ev).delete(fn);
}
export function emit(ev, data) {
  listeners.get(ev)?.forEach((fn) => fn(data));
}

export function resetRound() {
  G.remote.clear();
  G.tiles = {};
  G.spectateId = null;
  G.local.alive = true;
  G.local.correction = null;
}
