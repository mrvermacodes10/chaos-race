// Regression: a qualified player who fell off the finish platform was refused a respawn and
// pulled back under the map forever, because onRespawn only accepted status 'racing'.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Room } from '../shared/room.js';
import { MAP_BY_ID, MAPS, respawnPoint, insideBox } from '../shared/maps.js';

function setup(mapId = 'sky-scramble') {
  let T = 1_000_000;
  const sent = [];
  const room = new Room('TEST01', { toAll: (e, d) => sent.push(['all', e, d]), toPlayer: (id, e, d) => sent.push([id, e, d]) }, { now: () => T });
  for (const id of ['a', 'b', 'c']) room.addPlayer({ id, token: id, name: id.toUpperCase() });
  room.settings.mapId = mapId;
  room.settings.qualifyLimit = 2; // so the round keeps going after A qualifies
  room.players.get('b').ready = room.players.get('c').ready = true;
  assert.ok(room.start('a').ok);
  T += 4100; room.tick();
  const step = (id, p, ms = 50) => { T += ms; room.onState(id, { p, r: 0, a: 1 }); };
  return { room, sent, step, advance: (ms) => { T += ms; } };
}

// walk player `id` along the course centre line, small plausible steps, until they qualify
function runToFinish({ room, step, advance }, id, map) {
  advance(map.minFinishTime * 1000);
  const p = room.players.get(id);
  const fz = map.finish.pos[2], fy = map.finish.pos[1] - map.finish.size[1] / 2 + 1.2;
  let [x, y, z] = p.pos;
  while (p.status === 'racing' && z > fz - 4) {
    // follow checkpoints in order so they register, then the finish
    const target = map.checkpoints.find((c, i) => i > p.cp)?.spawn || [0, fy, fz];
    const dx = target[0] - x, dy = target[1] - y, dz = target[2] - z;
    const d = Math.hypot(dx, dy, dz) || 1, s = Math.min(1.8, d);
    x += (dx / d) * s; y += (dy / d) * s; z += (dz / d) * s;
    step(id, [x, y, z]);
  }
  return p;
}

for (const map of MAPS.filter((m) => m.mode === 'race')) {
  test(`${map.name}: qualified player who falls off the finish respawns on the finish platform`, () => {
    const ctx = setup(map.id);
    const A = runToFinish(ctx, 'a', map);
    assert.equal(A.status, 'qualified');
    // knocked off the side of the finish platform, falling to the kill plane
    let [x, y, z] = A.pos;
    while (y > map.killY + 1) { x = Math.min(x + 1.5, 14); y -= 1.2; ctx.step('a', [x, y, z]); }
    ctx.sent.length = 0;
    ctx.room.onRespawn('a');
    const target = respawnPoint(map, { cp: A.cp, spawn: A.spawn, qualified: true });
    ctx.step('a', [target[0] + 2, target[1] + 0.3, target[2] + 0.5]); // client adds a small random offset
    const correction = ctx.sent.find(([to, ev]) => to === 'a' && ev === 'correct');
    assert.equal(correction, undefined, `server pulled the player back to ${JSON.stringify(correction?.[2]?.p)}`);
    assert.equal(A.status, 'qualified');
    assert.ok(insideBox(A.pos, map.finish, 0.5), 'respawned inside the finish area');
  });
}

test('finish respawn point sits just above a solid finish platform on every race map', () => {
  for (const map of MAPS.filter((m) => m.mode === 'race')) {
    const [x, y, z] = respawnPoint(map, { cp: 0, spawn: map.spawns[0], qualified: true });
    const floor = map.obstacles.find((o) => o.type === 'box' && Math.abs(x - o.pos[0]) < o.size[0] / 2 - 3 && Math.abs(z - o.pos[2]) < o.size[2] / 2 - 1);
    assert.ok(floor, `${map.name}: no platform under the finish respawn point`);
    const top = floor.pos[1] + floor.size[1] / 2;
    assert.ok(y - top > 0 && y - top < 1, `${map.name}: respawn y ${y} vs platform top ${top}`);
  }
});

test('racers who have not qualified still respawn at their last checkpoint (unchanged)', () => {
  const map = MAP_BY_ID['sky-scramble'];
  assert.deepEqual(respawnPoint(map, { cp: 1, spawn: [9, 9, 9], qualified: false }), map.checkpoints[1].spawn);
  assert.deepEqual(respawnPoint(map, { cp: -1, spawn: [9, 9, 9], qualified: false }), [9, 9, 9]);
});

test('survival players still cannot respawn', () => {
  const ctx = setup('last-tiles');
  ctx.room.onRespawn('a');
  assert.equal(ctx.room.players.get('a').respawnPending, false);
});

test('an eliminated player still cannot respawn', () => {
  const ctx = setup('sky-scramble');
  ctx.room.players.get('b').status = 'eliminated';
  ctx.room.onRespawn('b');
  assert.equal(ctx.room.players.get('b').respawnPending, false);
});
