// Regression: pressing Tab while racing switched the camera to another player for the rest of
// the round, with no label and no way back.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spectateRole, nextSpectateTarget } from '../client/src/game/spectate.js';

const ids = ['p1', 'p2', 'p3'];
const racing = { spectator: false, eliminated: false, alive: true, qualified: false };

test('roles', () => {
  assert.equal(spectateRole(racing), 'racing');
  assert.equal(spectateRole({ ...racing, qualified: true }), 'qualified');
  assert.equal(spectateRole({ ...racing, eliminated: true }), 'out');
  assert.equal(spectateRole({ ...racing, alive: false }), 'out');
  assert.equal(spectateRole({ ...racing, spectator: true }), 'out');
});

test('Tab does nothing while racing', () => {
  assert.equal(nextSpectateTarget({ role: 'racing', ids, current: null }), null);
});

test('eliminated players cycle through the remaining players', () => {
  let cur = null; const seen = [];
  for (let i = 0; i < 4; i++) { cur = nextSpectateTarget({ role: 'out', ids, current: cur }); seen.push(cur); }
  assert.deepEqual(seen, ['p1', 'p2', 'p3', 'p1']);
});

test('qualified players cycle through others and back to their own bean', () => {
  let cur = null; const seen = [];
  for (let i = 0; i < 5; i++) { cur = nextSpectateTarget({ role: 'qualified', ids, current: cur }); seen.push(cur); }
  assert.deepEqual(seen, ['p1', 'p2', 'p3', null, 'p1']);
});

test('nobody left to watch', () => {
  assert.equal(nextSpectateTarget({ role: 'out', ids: [], current: 'gone' }), null);
  assert.equal(nextSpectateTarget({ role: 'qualified', ids: [], current: 'gone' }), null);
});

test('a watched player who left is skipped', () => {
  assert.equal(nextSpectateTarget({ role: 'out', ids, current: 'left-the-room' }), 'p1');
});
