// CHAOS RACE multiplayer server — Express + Socket.IO.
// Serves the built client (if present) and hosts private rooms of up to 6 players.
import express from 'express';
import http from 'node:http';
import path from 'node:path';
import fs from 'node:fs';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { Server } from 'socket.io';
import { Room } from '../shared/room.js';
import { ROOM_CODE_ALPHABET, ROOM_CODE_LENGTH, SNAPSHOT_HZ, MAX_PLAYERS } from '../shared/constants.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT) || 3001;
const ORIGINS = (process.env.CLIENT_ORIGINS || '').split(',').map((s) => s.trim()).filter(Boolean);
const CLIENT_DIST = process.env.CLIENT_DIST || path.resolve(__dirname, '../client/dist');
const log = (...a) => console.log(new Date().toISOString(), ...a);

const app = express();
app.disable('x-powered-by');
const rooms = new Map();

app.get('/health', (_req, res) => {
  res.set('Access-Control-Allow-Origin', '*');
  res.json({ ok: true, rooms: rooms.size, players: [...rooms.values()].reduce((n, r) => n + r.size, 0), uptime: Math.round(process.uptime()) });
});

if (fs.existsSync(CLIENT_DIST)) {
  app.use(express.static(CLIENT_DIST, { maxAge: '1h', index: false }));
  app.use((req, res, next) => (req.method === 'GET' && !req.path.startsWith('/socket.io') ? res.sendFile(path.join(CLIENT_DIST, 'index.html')) : next()));
  log('serving client from', CLIENT_DIST);
} else {
  app.get('/', (_req, res) => res.type('text').send('CHAOS RACE server is running. Client build not found.'));
}

const server = http.createServer(app);
const io = new Server(server, {
  cors: { origin: ORIGINS.length ? ORIGINS : true, methods: ['GET', 'POST'] },
  pingInterval: 10000,
  pingTimeout: 15000,
  maxHttpBufferSize: 1e5,
});

function newCode() {
  for (;;) {
    let c = '';
    const bytes = crypto.randomBytes(ROOM_CODE_LENGTH);
    for (let i = 0; i < ROOM_CODE_LENGTH; i++) c += ROOM_CODE_ALPHABET[bytes[i] % ROOM_CODE_ALPHABET.length];
    if (!rooms.has(c)) return c;
  }
}

function makeRoom() {
  const code = newCode();
  const room = new Room(code, {
    toAll: (ev, data) => io.to(code).emit(ev, data),
    toPlayer: (id, ev, data) => io.to(`p:${id}`).emit(ev, data),
  }, {
    log,
    onEmpty: () => { rooms.delete(code); log(`[${code}] room closed`); },
  });
  rooms.set(code, room);
  log(`[${code}] room created (${rooms.size} rooms)`);
  return room;
}

const ERR = {
  ROOM_NOT_FOUND: 'No room with that code. Check the code and try again.',
  ROOM_FULL: `That room is full (${MAX_PLAYERS}/${MAX_PLAYERS} players).`,
  BAD_CODE: 'Room codes are 6 letters or numbers.',
  NOT_HOST: 'Only the host can do that.',
  NOT_READY: 'Everyone needs to be ready first.',
};
const fail = (ack, error, extra = {}) => typeof ack === 'function' && ack({ ok: false, error, message: ERR[error] || error, ...extra });

// playerId -> the socket that currently controls that player. A player who reconnects gets a
// new socket before the server may have noticed the old one died; the old socket is detached
// so its late 'disconnect' (or stray events) can't mark the reconnected player offline.
const owners = new Map();

io.on('connection', (socket) => {
  let room = null;
  let pid = null;
  let lastState = 0;

  const detach = () => {
    if (room) { socket.leave(room.code); socket.leave(`p:${pid}`); }
    if (pid && owners.get(pid) === socket) owners.delete(pid);
    room = null; pid = null;
  };
  socket.data.detach = detach;

  const attach = (r, playerId) => {
    const prev = owners.get(playerId);
    if (prev && prev !== socket) prev.data.detach?.();
    owners.set(playerId, socket);
    room = r; pid = playerId;
    socket.join(r.code);
    socket.join(`p:${playerId}`);
  };

  socket.on('t', (_t0, ack) => typeof ack === 'function' && ack(Date.now()));

  socket.on('room:create', (data = {}, ack) => {
    if (room) return fail(ack, 'ALREADY_IN_ROOM');
    const r = makeRoom();
    const id = crypto.randomUUID();
    const res = r.addPlayer({ id, token: String(data.token || id), ...(data.profile || {}) });
    if (!res.ok) return fail(ack, res.error);
    attach(r, id);
    r.broadcastRoom();
    ack?.({ ok: true, code: r.code, playerId: id, room: r.publicState() });
  });

  socket.on('room:join', (data = {}, ack) => {
    if (room) return fail(ack, 'ALREADY_IN_ROOM');
    const code = String(data.code || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (code.length !== ROOM_CODE_LENGTH) return fail(ack, 'BAD_CODE');
    const r = rooms.get(code);
    if (!r) return fail(ack, 'ROOM_NOT_FOUND');
    // reconnect path: same browser tab token
    if (data.token) {
      const existing = r.findByToken(String(data.token));
      if (existing) {
        attach(r, existing.id);
        r.reconnect(existing.token);
        log(`[${code}] ${existing.name} reconnected`);
        return ack?.({ ok: true, code, playerId: existing.id, room: r.publicState(), rejoined: true });
      }
    }
    const id = crypto.randomUUID();
    const res = r.addPlayer({ id, token: String(data.token || id), ...(data.profile || {}) });
    if (!res.ok) return fail(ack, res.error);
    attach(r, id);
    r.broadcastRoom();
    if (r.state !== 'lobby' && r.round) socket.emit('match:start', r.matchInfo(id));
    log(`[${code}] ${res.player.name} joined (${r.size}/${MAX_PLAYERS})`);
    ack?.({ ok: true, code, playerId: id, room: r.publicState() });
  });

  socket.on('room:leave', (_d, ack) => {
    if (room && pid) room.leave(pid);
    detach();
    ack?.({ ok: true });
  });

  socket.on('lobby:ready', (ready) => room?.setReady(pid, ready));
  socket.on('lobby:profile', (p) => room?.setProfile(pid, p || {}));
  socket.on('lobby:settings', (s, ack) => { const r = room?.updateSettings(pid, s || {}); ack?.(r); });
  socket.on('lobby:start', (_d, ack) => {
    if (!room) return fail(ack, 'ROOM_NOT_FOUND');
    const r = room.start(pid);
    ack?.(r.ok ? r : { ...r, message: ERR[r.error] || r.error });
  });
  socket.on('match:again', (_d, ack) => ack?.(room?.playAgain(pid)));
  socket.on('match:lobby', (_d, ack) => ack?.(room?.backToLobby(pid)));

  socket.on('state', (s) => {
    const now = Date.now();
    if (now - lastState < 25) return; // cap ~40/s per client
    lastState = now;
    room?.onState(pid, s);
  });
  socket.on('respawn', () => room?.onRespawn(pid));
  socket.on('fell', () => room?.onFell(pid));
  socket.on('tile', (id) => Number.isInteger(id) && room?.onTileTouch(pid, id));

  socket.on('disconnect', () => {
    if (room && pid) {
      const p = room.players.get(pid);
      if (p) log(`[${room.code}] ${p.name} disconnected`);
      room.disconnect(pid);
      detach();
    }
  });
});

setInterval(() => {
  for (const r of rooms.values()) {
    try { r.tick(); } catch (e) { log('tick error', e); }
  }
}, 1000 / SNAPSHOT_HZ);

server.listen(PORT, () => log(`CHAOS RACE server listening on :${PORT}`, ORIGINS.length ? `origins=${ORIGINS.join(',')}` : 'origins=*'));
