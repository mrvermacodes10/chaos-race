// Regression: when a player reconnected on a new socket before the server noticed the old one
// had died, the old socket's later 'disconnect' marked the (connected) player offline, and in
// the lobby they were purged 30s later.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

// socket.io-client is already a client dependency; borrow it rather than adding a package
const { io } = createRequire(new URL('../client/package.json', import.meta.url))('socket.io-client');
const SERVER = fileURLToPath(new URL('../server/index.js', import.meta.url));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

let proc, URL_;
test.before(async () => {
  const port = 40000 + Math.floor(Math.random() * 20000);
  URL_ = `http://localhost:${port}`;
  proc = spawn(process.execPath, [SERVER], { env: { ...process.env, PORT: String(port), CLIENT_DIST: '/nonexistent' }, stdio: ['ignore', 'pipe', 'inherit'] });
  await new Promise((resolve, reject) => {
    proc.stdout.on('data', (d) => String(d).includes('listening') && resolve());
    proc.on('exit', (c) => reject(new Error('server exited ' + c)));
  });
});
test.after(() => proc?.kill());

const clients = [];
const cli = async () => {
  const s = io(URL_, { transports: ['websocket'], forceNew: true, reconnection: false });
  s.ev = []; s.onAny((e, d) => s.ev.push([e, d])); clients.push(s);
  await new Promise((r) => s.on('connect', r));
  return s;
};
const call = (s, ev, d) => new Promise((r) => s.emit(ev, d, r));
const roomOf = (s) => s.ev.filter(([e]) => e === 'room:update').at(-1)?.[1];
test.afterEach(() => { while (clients.length) clients.pop().close(); });

async function hostAndGuest() {
  const host = await cli();
  const c = await call(host, 'room:create', { token: 'host-tab', profile: { name: 'Host' } });
  const oldSock = await cli();
  const j = await call(oldSock, 'room:join', { code: c.code, token: 'guest-tab', profile: { name: 'Guest' } });
  return { host, code: c.code, guestId: j.playerId, oldSock };
}
const guestIn = (host, id) => roomOf(host).players.find((p) => p.id === id);

test('old socket closing after a reconnect does not mark the player offline', async () => {
  const { host, code, guestId, oldSock } = await hostAndGuest();
  const newSock = await cli();
  const r = await call(newSock, 'room:join', { code, token: 'guest-tab' });
  assert.ok(r.ok && r.rejoined && r.playerId === guestId);
  oldSock.close(); // the old connection finally dies
  await sleep(300);
  assert.equal(guestIn(host, guestId).connected, true);
});

test('the new socket controls the player after a takeover', async () => {
  const { host, code, guestId } = await hostAndGuest();
  const newSock = await cli();
  await call(newSock, 'room:join', { code, token: 'guest-tab' });
  newSock.emit('lobby:ready', true);
  await sleep(200);
  assert.equal(guestIn(host, guestId).ready, true);
});

test('stray events from the replaced socket are ignored', async () => {
  const { host, code, guestId, oldSock } = await hostAndGuest();
  const newSock = await cli();
  await call(newSock, 'room:join', { code, token: 'guest-tab' });
  oldSock.emit('lobby:ready', true);
  await call(oldSock, 'room:leave', {});
  await sleep(200);
  const g = guestIn(host, guestId);
  assert.ok(g, 'player was removed by the old socket');
  assert.equal(g.ready, false);
});

test('replaced socket stops receiving room updates', async () => {
  const { code, oldSock } = await hostAndGuest();
  const newSock = await cli();
  await call(newSock, 'room:join', { code, token: 'guest-tab' });
  await sleep(100);
  const before = oldSock.ev.length;
  newSock.emit('lobby:ready', true);
  await sleep(200);
  assert.equal(oldSock.ev.length, before);
});

test('a normal disconnect still marks the player offline (unchanged)', async () => {
  const { host, guestId, oldSock } = await hostAndGuest();
  oldSock.close();
  await sleep(300);
  assert.equal(guestIn(host, guestId).connected, false);
});

test('a player can reconnect after a normal disconnect (unchanged)', async () => {
  const { host, code, guestId, oldSock } = await hostAndGuest();
  oldSock.close();
  await sleep(200);
  const back = await cli();
  const r = await call(back, 'room:join', { code, token: 'guest-tab' });
  await sleep(200);
  assert.ok(r.rejoined);
  assert.equal(guestIn(host, guestId).connected, true);
});

test('leaving a room still removes the player (unchanged)', async () => {
  const { host, guestId, oldSock } = await hostAndGuest();
  await call(oldSock, 'room:leave', {});
  await sleep(200);
  assert.equal(guestIn(host, guestId), undefined);
});
