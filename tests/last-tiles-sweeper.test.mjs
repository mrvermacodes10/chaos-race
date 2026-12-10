// Regression: on Last Tiles the sweeper used to rotate during the countdown (round time < 0)
// while controls were locked, knocking players off before GO.
import test from 'node:test';
import assert from 'node:assert/strict';
import { MAP_BY_ID, MAPS, kinematicState } from '../shared/maps.js';

const map = MAP_BY_ID['last-tiles'];
const sweeper = map.obstacles.find((o) => o.type === 'spinner');

// distance from point (x,z) to an arm segment from the hub out to armLen at world angle `a`
// (arms run along local +x and the body rotates about y, so local +x maps to (cos a, -sin a))
function distToArm(x, z, o, a) {
  const dx = Math.cos(a), dz = -Math.sin(a);
  const along = Math.max(0, Math.min(o.armLen, x * dx + z * dz));
  return Math.hypot(x - along * dx, z - along * dz);
}
function minClearance(t) {
  const a0 = kinematicState(sweeper, t).r[1];
  let min = Infinity;
  for (const [x, , z] of map.spawns) {
    for (let k = 0; k < sweeper.arms; k++) min = Math.min(min, distToArm(x, z, sweeper, a0 + (k / sweeper.arms) * Math.PI * 2));
  }
  return min;
}

test('Last Tiles sweeper does not move during the countdown', () => {
  const atGo = kinematicState(sweeper, 0).r;
  for (const t of [-4, -3.2, -2, -1, -0.5, -0.01]) assert.deepEqual(kinematicState(sweeper, t).r, atGo, `moved at t=${t}`);
});

test('Last Tiles sweeper starts moving after GO', () => {
  assert.notDeepEqual(kinematicState(sweeper, 0.5).r, kinematicState(sweeper, 0).r);
});

test('parked sweeper arms are clear of every spawn point', () => {
  const playerRadius = 0.45;
  const clearance = minClearance(-2) - sweeper.armR - playerRadius;
  assert.ok(clearance > 1.5, `only ${clearance.toFixed(2)}m between an arm and a spawned player`);
});

test('other maps keep their obstacles moving during the countdown (no gameplay change)', () => {
  for (const m of MAPS) {
    if (m.id === 'last-tiles') continue;
    for (const o of m.obstacles.filter((x) => x.type === 'spinner')) {
      assert.ok(!o.holdUntilGo, `${m.name} ${o.id} unexpectedly frozen`);
      assert.notDeepEqual(kinematicState(o, -2).r, kinematicState(o, 0).r, `${m.name} ${o.id}`);
    }
  }
});
