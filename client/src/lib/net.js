// Networking: real Socket.IO connection for online rooms, or an in-memory transport that
// runs the shared Room logic locally for offline Practice mode.
import { io } from 'socket.io-client';
import { useStore } from './store.js';
import { G, emit, resetRound, serverNow } from '../game/G.js';
import { Room } from '../../../shared/room.js';
import { sfx } from './audio.js';

// Production: VITE_SERVER_URL if set (separate static host), else the page's own origin
// (the Node server serves the client). Development: same origin, proxied by Vite.
export const SERVER_URL = import.meta.env.VITE_SERVER_URL || window.location.origin;

let sock = null;
let mode = null; // 'online' | 'practice'
let session = { code: null };

function token() {
  let t = sessionStorage.getItem('cr_token');
  if (!t) {
    t = Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => b.toString(16).padStart(2, '0')).join('');
    sessionStorage.setItem('cr_token', t);
  }
  return t;
}

const S = () => useStore.getState();
const nameOf = (id) => S().room?.players.find((p) => p.id === id)?.name || 'Someone';
const ord = (n) => { const s = ['th', 'st', 'nd', 'rd'], v = n % 100; return n + (s[(v - 20) % 10] || s[v] || s[0]); };
export { ord };

// ---------------- local (practice) transport ----------------
class LocalSocket {
  constructor() {
    this.h = new Map();
    this.connected = true;
    this.pid = 'me';
    const fire = (ev, d) => {
      const data = d === undefined ? d : JSON.parse(JSON.stringify(d));
      queueMicrotask(() => this.h.get(ev)?.forEach((f) => f(data)));
    };
    this.room = new Room('SOLO42', { toAll: fire, toPlayer: (_id, ev, d) => fire(ev, d) });
    this.timer = setInterval(() => this.room.tick(), 1000 / 15);
  }
  on(ev, f) { if (!this.h.has(ev)) this.h.set(ev, new Set()); this.h.get(ev).add(f); }
  off() {}
  emit(ev, d, ack) {
    const r = this.room, id = this.pid;
    const reply = (x) => ack && queueMicrotask(() => ack(x));
    switch (ev) {
      case 'room:create': {
        const res = r.addPlayer({ id, token: 'me', ...(d?.profile || {}) });
        return reply({ ok: res.ok, code: r.code, playerId: id, room: r.publicState() });
      }
      case 'lobby:ready': return r.setReady(id, d);
      case 'lobby:profile': return r.setProfile(id, d || {});
      case 'lobby:settings': return reply(r.updateSettings(id, d || {}));
      case 'lobby:start': return reply(r.start(id));
      case 'match:again': return reply(r.playAgain(id));
      case 'match:lobby': return reply(r.backToLobby(id));
      case 'state': return r.onState(id, d);
      case 'respawn': return r.onRespawn(id);
      case 'fell': return r.onFell(id);
      case 'tile': return r.onTileTouch(id, d);
      case 'room:leave': return reply({ ok: true });
      default: return reply({ ok: false });
    }
  }
  disconnect() { clearInterval(this.timer); this.connected = false; }
}

// ---------------- event wiring ----------------
function wire(s) {
  s.on('room:update', (room) => {
    const st = S();
    const prevHost = st.room?.hostId;
    const before = st.room?.players || [];
    if (st.room && st.room.code === room.code) {
      for (const p of room.players) {
        const was = before.find((b) => b.id === p.id);
        if (!was && p.id !== st.myId) { st.toast(`${p.name} joined`, 'good'); sfx('join'); }
        else if (was && was.connected && !p.connected) st.toast(`${p.name} disconnected`, 'bad');
        else if (was && !was.connected && p.connected) st.toast(`${p.name} is back`, 'good');
      }
      for (const b of before) if (!room.players.some((p) => p.id === b.id) && b.connected) st.toast(`${b.name} left`, 'bad');
    }
    useStore.setState({ room });
    if (prevHost && room.hostId !== prevHost && room.hostId === st.myId && mode === 'online') st.toast('You are now the host', 'good');
  });

  s.on('match:start', (info) => {
    G.roundStart = info.startAt;
    resetRound();
    G.tiles = { ...(info.tiles || {}) };
    const me = info.participants.find((p) => p.id === S().myId);
    useStore.setState({
      match: {
        ...info,
        qualified: Object.fromEntries(info.participants.filter((p) => p.status === 'qualified').map((p) => [p.id, p.place])),
        eliminated: Object.fromEntries(info.participants.filter((p) => p.status === 'eliminated').map((p) => [p.id, true])),
        spectator: !me || me.status === 'eliminated',
        resume: info.state === 'playing' && me ? me.pos : null,
      },
      results: null,
      myCp: me?.cp ?? -1,
      paused: false,
    });
    emit('match:start', info);
  });

  s.on('match:go', () => { emit('match:go'); });

  s.on('snap', (snap) => {
    const myId = S().myId;
    for (const [id, x, y, z, yaw, anim] of snap.s) {
      if (id === myId) continue;
      let r = G.remote.get(id);
      if (!r) { r = { buf: [], pos: null, yaw, anim, speed: 0 }; G.remote.set(id, r); }
      r.buf.push({ t: snap.t, p: [x, y, z], yaw, anim });
      if (r.buf.length > 40) r.buf.shift();
    }
    // drop players that are no longer in snapshots (eliminated / left)
    const ids = new Set(snap.s.map((e) => e[0]));
    for (const id of [...G.remote.keys()]) if (!ids.has(id)) G.remote.delete(id);
  });

  s.on('player:checkpoint', ({ cp }) => {
    useStore.setState({ myCp: cp });
    S().toast('Checkpoint reached!', 'good', 1800);
    sfx('checkpoint');
    emit('checkpoint', cp);
  });

  s.on('player:qualified', ({ id, place }) => {
    const m = S().match;
    if (!m) return;
    useStore.setState({ match: { ...m, qualified: { ...m.qualified, [id]: place } } });
    emit('anyQualified', id);
    if (id === S().myId) {
      S().showBanner(`QUALIFIED! ${ord(place).toUpperCase()}`, 'good', 3200);
      sfx('qualify');
      emit('qualified');
    } else {
      S().toast(`${nameOf(id)} qualified (${ord(place)})`, 'info');
      sfx('ding');
    }
  });

  s.on('player:eliminated', ({ id }) => {
    const m = S().match;
    if (!m) return;
    useStore.setState({ match: { ...m, eliminated: { ...m.eliminated, [id]: true } } });
    if (id === S().myId) {
      S().showBanner('ELIMINATED', 'bad', 3000);
      sfx('eliminated');
    } else {
      S().toast(`${nameOf(id)} was eliminated`, 'bad');
    }
  });

  s.on('tile:fall', ({ id, at }) => { G.tiles[id] = at; });

  s.on('match:end', (results) => {
    useStore.setState({ results });
    const me = S().myId;
    if (results.winners.includes(me)) sfx('victory');
    else if (results.results.find((r) => r.id === me)?.status === 'qualified') sfx('qualify');
    else sfx('lose');
    emit('match:end', results);
  });

  s.on('match:lobby', () => {
    useStore.setState({ match: null, results: null, paused: false, screen: 'lobby' });
    document.exitPointerLock?.();
  });

  s.on('correct', ({ p }) => { G.local.correction = p; });
}

// ---------------- clock sync ----------------
async function syncClock(s) {
  if (mode !== 'online') { G.clockOffset = 0; return; }
  let best = null;
  for (let i = 0; i < 6; i++) {
    const t0 = Date.now();
    const st = await new Promise((res) => {
      const to = setTimeout(() => res(null), 3000);
      s.emit('t', t0, (serverT) => { clearTimeout(to); res(serverT); });
    });
    const t1 = Date.now();
    if (st == null) continue;
    const rtt = t1 - t0;
    if (!best || rtt < best.rtt) best = { rtt, offset: st - (t0 + t1) / 2 };
  }
  if (best) { G.clockOffset = best.offset; S().setConn({ ping: Math.round(best.rtt) }); }
}

// ---------------- public API ----------------
export function connectOnline() {
  if (sock && mode === 'online' && sock.connected) return Promise.resolve();
  disconnect();
  mode = 'online';
  S().setConn({ status: 'connecting', mode: 'online', message: '', slow: false });
  return new Promise((resolve, reject) => {
    const s = io(SERVER_URL, { transports: ['websocket', 'polling'], reconnection: true, reconnectionDelay: 800, reconnectionDelayMax: 4000, timeout: 20000 });
    sock = s;
    wire(s);
    let settled = false;
    const slowTimer = setTimeout(() => S().setConn({ slow: true }), 3500);
    const failTimer = setTimeout(() => {
      if (settled) return;
      settled = true;
      S().setConn({ status: 'error', message: 'Could not reach the game server. Free hosting may still be waking up — try again in a minute, or play Practice offline.' });
      s.disconnect();
      reject(new Error('timeout'));
    }, 75000);
    s.on('connect', async () => {
      clearTimeout(slowTimer);
      S().setConn({ status: 'connected', slow: false, message: '' });
      await syncClock(s);
      if (!settled) { settled = true; clearTimeout(failTimer); resolve(); return; }
      // reconnect after a drop: rejoin the same room with our tab token
      if (session.code) {
        s.emit('room:join', { code: session.code, token: token(), profile: S().profile }, (res) => {
          if (res?.ok) { useStore.setState({ myId: res.playerId, room: res.room }); S().toast('Reconnected', 'good'); }
          else { S().toast('Lost your room: ' + (res?.message || 'unknown error'), 'bad', 4000); leaveRoom(true); }
        });
      }
    });
    s.on('disconnect', (reason) => {
      if (mode !== 'online' || reason === 'io client disconnect') return;
      S().setConn({ status: 'reconnecting' });
      S().toast('Connection lost — reconnecting…', 'bad', 3000);
    });
    s.on('connect_error', () => { S().setConn({ slow: true }); });
  });
}

function call(ev, data) {
  return new Promise((resolve) => {
    if (!sock) return resolve({ ok: false, message: 'Not connected' });
    const to = setTimeout(() => resolve({ ok: false, message: 'The server did not respond. Check your connection.' }), 10000);
    sock.emit(ev, data, (res) => { clearTimeout(to); resolve(res || { ok: false }); });
  });
}

export async function createRoom() {
  await connectOnline();
  const res = await call('room:create', { profile: S().profile, token: token() });
  if (res.ok) enterRoom(res);
  return res;
}

export async function joinRoom(code) {
  await connectOnline();
  const res = await call('room:join', { code, profile: S().profile, token: token() });
  if (res.ok) enterRoom(res);
  return res;
}

export async function startPractice() {
  disconnect();
  mode = 'practice';
  G.clockOffset = 0;
  sock = new LocalSocket();
  wire(sock);
  S().setConn({ status: 'connected', mode: 'practice', message: '', slow: false });
  const res = await call('room:create', { profile: S().profile });
  if (res.ok) enterRoom(res);
  return res;
}

function enterRoom(res) {
  session.code = res.code;
  useStore.setState({ myId: res.playerId, room: res.room, screen: 'lobby', match: null, results: null });
}

export async function leaveRoom(silent = false) {
  if (sock && !silent) await call('room:leave', {});
  session.code = null;
  disconnect();
  useStore.setState({ room: null, match: null, results: null, myId: null, screen: 'play', paused: false });
  document.exitPointerLock?.();
}

function disconnect() {
  if (sock) { try { sock.disconnect(); } catch { /* ignore */ } }
  sock = null;
  mode = null;
  S().setConn({ status: 'idle', mode: null });
}

export const isPractice = () => mode === 'practice';
// lightweight inspection hook (used by automated play tests; exposes no secrets)
if (typeof window !== 'undefined') window.CR = { G, store: useStore, get sock() { return sock; } };
export const setReady = (r) => sock?.emit('lobby:ready', r);
export const sendProfile = (p) => sock?.emit('lobby:profile', p);
export const updateSettings = (s) => call('lobby:settings', s);
export const startMatch = () => call('lobby:start', {});
export const playAgain = () => call('match:again', {});
export const backToLobby = () => call('match:lobby', {});

let lastSend = 0;
export function sendState(p, yaw, anim) {
  const now = performance.now();
  if (!sock || now - lastSend < 50) return;
  lastSend = now;
  sock.emit('state', { p: [+p.x.toFixed(2), +p.y.toFixed(2), +p.z.toFixed(2)], r: +yaw.toFixed(2), a: anim });
}
export const sendRespawn = () => sock?.emit('respawn');
export const sendFell = () => sock?.emit('fell');
export const sendTile = (id) => sock?.emit('tile', id);
export { serverNow };
