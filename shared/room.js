// Transport-agnostic room + match logic. The Node server drives this with Socket.IO;
// the browser's offline Practice mode drives the exact same class in-memory.
import {
  MAX_PLAYERS, COUNTDOWN_MS, RESULTS_AUTO_LOBBY_MS, RECONNECT_GRACE_MS, MAX_PLAUSIBLE_SPEED,
  sanitizeName, sanitizeColor, sanitizeHat, sanitizeFace,
} from './constants.js';
import { MAP_BY_ID, DEFAULT_MAP, insideBox, progressOf, respawnPoint } from './maps.js';

const r2 = (n) => Math.round(n * 100) / 100;

export class Room {
  /**
   * @param {string} code
   * @param {{toAll:(ev:string,data:any)=>void,toPlayer:(id:string,ev:string,data:any)=>void}} transport
   * @param {{now?:()=>number,onEmpty?:()=>void,log?:(...a:any[])=>void}} opts
   */
  constructor(code, transport, opts = {}) {
    this.code = code;
    this.t = transport;
    this.now = opts.now || (() => Date.now());
    this.onEmpty = opts.onEmpty || (() => {});
    this.log = opts.log || (() => {});
    this.players = new Map();
    this.order = 0;
    this.hostId = null;
    this.state = 'lobby';
    this.settings = { mapId: DEFAULT_MAP, qualifyLimit: 0 }; // 0 = auto
    this.round = null;
    this.createdAt = this.now();
    this.lastSnap = 0;
  }

  // ---------------- membership ----------------
  get size() { return this.players.size; }
  connectedPlayers() { return [...this.players.values()].filter((p) => p.connected); }

  addPlayer({ id, token, name, color, hat, face }) {
    if (this.players.size >= MAX_PLAYERS) return { ok: false, error: 'ROOM_FULL' };
    const p = {
      id, token,
      name: this.uniqueName(sanitizeName(name)),
      color: sanitizeColor(color), hat: sanitizeHat(hat), face: sanitizeFace(face),
      ready: false, connected: true, joinOrder: this.order++, disconnectedAt: 0,
      // match fields
      status: 'idle', cp: -1, pos: null, lastAt: 0, yaw: 0, anim: 0,
      respawnPending: false, strikes: 0, finishTime: 0, place: 0, elimAt: 0, spawn: null,
    };
    this.players.set(id, p);
    if (!this.hostId || !this.players.get(this.hostId)?.connected) this.hostId = id;
    this.broadcastRoom();
    if (this.state !== 'lobby' && this.round) {
      p.status = 'spectating';
      this.t.toPlayer(id, 'match:start', this.matchInfo());
      if (this.state === 'results') this.t.toPlayer(id, 'match:end', this.round.results);
    }
    return { ok: true, player: p };
  }

  uniqueName(name) {
    const names = new Set([...this.players.values()].map((p) => p.name.toLowerCase()));
    if (!names.has(name.toLowerCase())) return name;
    for (let i = 2; i < 10; i++) {
      const n = `${name.slice(0, 14)}${i}`;
      if (!names.has(n.toLowerCase())) return n;
    }
    return name.slice(0, 12) + Math.floor(Math.random() * 999);
  }

  findByToken(token) {
    for (const p of this.players.values()) if (p.token === token) return p;
    return null;
  }

  reconnect(token) {
    const p = this.findByToken(token);
    if (!p) return null;
    p.connected = true;
    p.disconnectedAt = 0;
    if (!this.hostId || !this.players.get(this.hostId)?.connected) this.hostId = p.id;
    this.broadcastRoom();
    if (this.state !== 'lobby' && this.round) {
      this.t.toPlayer(p.id, 'match:start', this.matchInfo(p.id));
      if (this.state === 'results') this.t.toPlayer(p.id, 'match:end', this.round.results);
    }
    return p;
  }

  disconnect(id) {
    const p = this.players.get(id);
    if (!p) return;
    p.connected = false;
    p.disconnectedAt = this.now();
    p.ready = false;
    this.reassignHost();
    this.broadcastRoom();
    this.checkRoundEnd();
    this.checkEmpty();
  }

  leave(id) {
    const p = this.players.get(id);
    if (!p) return;
    this.players.delete(id);
    if (this.round) this.round.participants = this.round.participants.filter((x) => x !== id);
    this.reassignHost();
    this.broadcastRoom();
    this.checkRoundEnd();
    this.checkEmpty();
  }

  reassignHost() {
    const host = this.players.get(this.hostId);
    if (host && host.connected) return;
    const next = this.connectedPlayers().sort((a, b) => a.joinOrder - b.joinOrder)[0];
    this.hostId = next ? next.id : null;
  }

  checkEmpty() {
    if (this.players.size === 0) this.onEmpty();
  }

  // ---------------- lobby ----------------
  setReady(id, ready) {
    const p = this.players.get(id);
    if (!p || this.state !== 'lobby') return;
    p.ready = !!ready;
    this.broadcastRoom();
  }

  setProfile(id, prof) {
    const p = this.players.get(id);
    if (!p || this.state !== 'lobby') return;
    if (prof.name !== undefined) {
      const n = sanitizeName(prof.name);
      if (n.toLowerCase() !== p.name.toLowerCase()) p.name = this.uniqueName(n);
    }
    if (prof.color !== undefined) p.color = sanitizeColor(prof.color);
    if (prof.hat !== undefined) p.hat = sanitizeHat(prof.hat);
    if (prof.face !== undefined) p.face = sanitizeFace(prof.face);
    this.broadcastRoom();
  }

  updateSettings(id, s) {
    if (id !== this.hostId || this.state !== 'lobby') return { ok: false, error: 'NOT_HOST' };
    if (s.mapId && MAP_BY_ID[s.mapId]) this.settings.mapId = s.mapId;
    if (s.qualifyLimit !== undefined) {
      const q = Math.max(0, Math.min(MAX_PLAYERS, Math.floor(Number(s.qualifyLimit) || 0)));
      this.settings.qualifyLimit = q;
    }
    this.broadcastRoom();
    return { ok: true };
  }

  canStart() {
    const conn = this.connectedPlayers();
    if (conn.length === 0) return { ok: false, error: 'NO_PLAYERS' };
    const notReady = conn.filter((p) => p.id !== this.hostId && !p.ready);
    if (notReady.length) return { ok: false, error: 'NOT_READY', names: notReady.map((p) => p.name) };
    return { ok: true };
  }

  start(id, { skipReady = false } = {}) {
    if (id !== this.hostId) return { ok: false, error: 'NOT_HOST' };
    if (this.state !== 'lobby' && this.state !== 'results') return { ok: false, error: 'ALREADY_STARTED' };
    if (!skipReady) {
      const c = this.canStart();
      if (!c.ok) return c;
    }
    const map = MAP_BY_ID[this.settings.mapId];
    const parts = this.connectedPlayers().sort((a, b) => a.joinOrder - b.joinOrder);
    const n = parts.length;
    let q = this.settings.qualifyLimit;
    if (map.mode === 'race') {
      if (!q) q = n <= 1 ? 1 : Math.max(1, Math.floor((n * 2) / 3));
      q = Math.min(q, n);
    } else {
      if (!q) q = n > 1 ? 1 : 0;
      q = Math.min(q, Math.max(0, n - 1));
    }
    const startAt = this.now() + COUNTDOWN_MS;
    // shuffle spawn slots so nobody always gets the same lane
    const slots = map.spawns.map((_, i) => i).sort(() => Math.random() - 0.5);
    this.round = {
      mapId: map.id, startAt, endAt: startAt + map.timeLimit * 1000, qualifyLimit: q,
      participants: parts.map((p) => p.id), finishOrder: [], elimOrder: [], tiles: {}, ended: false, results: null,
    };
    parts.forEach((p, i) => {
      const s = map.spawns[slots[i % slots.length]];
      Object.assign(p, {
        status: 'racing', cp: -1, pos: [...s], spawn: [...s], lastAt: this.now(), yaw: map.mode === 'race' ? Math.PI : 0,
        anim: 0, respawnPending: false, strikes: 0, finishTime: 0, place: 0, elimAt: 0, ready: false,
      });
    });
    for (const p of this.players.values()) if (!this.round.participants.includes(p.id)) p.status = 'spectating';
    this.state = 'countdown';
    this.broadcastRoom();
    this.t.toAll('match:start', this.matchInfo());
    this.log(`[${this.code}] match start map=${map.id} players=${n} q=${q}`);
    return { ok: true };
  }

  matchInfo(forId) {
    const r = this.round;
    const info = {
      mapId: r.mapId, startAt: r.startAt, endAt: r.endAt, qualifyLimit: r.qualifyLimit,
      participants: r.participants.map((id) => {
        const p = this.players.get(id);
        return p ? { id, spawn: p.spawn, status: p.status, place: p.place, cp: p.cp, pos: p.pos } : null;
      }).filter(Boolean),
      tiles: r.tiles,
      state: this.state,
    };
    if (forId) info.you = forId;
    return info;
  }

  // ---------------- gameplay ----------------
  onState(id, s) {
    const p = this.players.get(id);
    if (!p || !this.round || (this.state !== 'countdown' && this.state !== 'playing')) return;
    if (p.status !== 'racing' && p.status !== 'qualified') return;
    if (!s || !Array.isArray(s.p) || s.p.length !== 3 || !s.p.every(Number.isFinite)) return;
    const map = MAP_BY_ID[this.round.mapId];
    const now = this.now();
    const pos = s.p;
    // cap the window so a silent client can't bank movement allowance for a teleport
    const dt = Math.min(1, Math.max(0.05, (now - p.lastAt) / 1000));
    const dist = Math.hypot(pos[0] - p.pos[0], pos[1] - p.pos[1], pos[2] - p.pos[2]);
    let ok = dist <= MAX_PLAUSIBLE_SPEED * dt + 2.5;
    if (!ok && p.respawnPending) {
      const target = this.respawnPoint(p, map);
      if (Math.hypot(pos[0] - target[0], pos[2] - target[2]) < 7) ok = true;
    }
    if (this.state === 'countdown' && map.gate && pos[2] < map.gate.pos[2] - 0.5) ok = false;
    if (!ok) {
      p.strikes++;
      p.lastAt = now;
      this.t.toPlayer(id, 'correct', { p: p.pos });
      return;
    }
    p.respawnPending = false;
    p.pos = pos.map(r2);
    p.lastAt = now;
    p.yaw = Number.isFinite(s.r) ? r2(s.r) : 0;
    p.anim = Number.isInteger(s.a) ? s.a : 0;
    if (this.state !== 'playing' || p.status !== 'racing') return;

    if (map.mode === 'race') {
      map.checkpoints.forEach((c, i) => {
        if (i > p.cp && insideBox(pos, c, 1)) {
          p.cp = i;
          this.t.toPlayer(id, 'player:checkpoint', { cp: i });
        }
      });
      const needCp = Math.ceil(map.checkpoints.length / 2) - 1;
      if (map.finish && insideBox(pos, map.finish, 0.3) && p.cp >= needCp && now - this.round.startAt >= map.minFinishTime * 1000) {
        this.qualify(p);
      }
    } else if (pos[1] < map.killY) {
      this.eliminate(p);
    }
  }

  respawnPoint(p, map) {
    return respawnPoint(map, { cp: p.cp, spawn: p.spawn, qualified: p.status === 'qualified' });
  }

  onRespawn(id) {
    const p = this.players.get(id);
    // qualified players can still fall off the finish platform and must be able to recover
    if (!p || !this.round || (p.status !== 'racing' && p.status !== 'qualified')) return;
    const map = MAP_BY_ID[this.round.mapId];
    if (map.mode !== 'race') return;
    p.respawnPending = true;
  }

  onFell(id) {
    // survival: client reports falling out; server double-checks the last known position
    const p = this.players.get(id);
    if (!p || !this.round || this.state !== 'playing' || p.status !== 'racing') return;
    const map = MAP_BY_ID[this.round.mapId];
    if (map.mode === 'survival') this.eliminate(p);
  }

  onTileTouch(id, tileId) {
    const p = this.players.get(id);
    if (!p || !this.round || this.state !== 'playing' || p.status !== 'racing') return;
    const map = MAP_BY_ID[this.round.mapId];
    if (map.mode !== 'survival' || this.round.tiles[tileId]) return;
    const tile = map.obstacles.find((o) => o.type === 'tile' && o.tileId === tileId);
    if (!tile) return;
    const dx = Math.abs(p.pos[0] - tile.pos[0]), dz = Math.abs(p.pos[2] - tile.pos[2]);
    const dy = p.pos[1] - tile.pos[1];
    if (dx > tile.size[0] / 2 + 1.6 || dz > tile.size[2] / 2 + 1.6 || dy < -1 || dy > 3.5) return;
    const at = this.now() + map.tileFallDelay * 1000;
    this.round.tiles[tileId] = at;
    this.t.toAll('tile:fall', { id: tileId, at });
  }

  qualify(p) {
    const r = this.round;
    p.status = 'qualified';
    p.finishTime = this.now() - r.startAt;
    r.finishOrder.push(p.id);
    p.place = r.finishOrder.length;
    this.t.toAll('player:qualified', { id: p.id, place: p.place, time: p.finishTime });
    this.log(`[${this.code}] ${p.name} qualified #${p.place}`);
    this.checkRoundEnd();
  }

  eliminate(p) {
    const r = this.round;
    p.status = 'eliminated';
    p.elimAt = this.now() - r.startAt;
    r.elimOrder.push(p.id);
    this.t.toAll('player:eliminated', { id: p.id });
    this.checkRoundEnd();
  }

  checkRoundEnd() {
    const r = this.round;
    if (!r || r.ended || (this.state !== 'playing' && this.state !== 'countdown')) return;
    const map = MAP_BY_ID[r.mapId];
    const parts = r.participants.map((id) => this.players.get(id)).filter(Boolean);
    const activeRacers = parts.filter((p) => p.status === 'racing' && p.connected);
    if (map.mode === 'race') {
      if (r.finishOrder.length >= r.qualifyLimit || activeRacers.length === 0) this.endRound('complete');
    } else {
      const alive = parts.filter((p) => p.status === 'racing');
      const aliveConnected = alive.filter((p) => p.connected);
      if (aliveConnected.length === 0 || (r.qualifyLimit > 0 && aliveConnected.length <= r.qualifyLimit)) this.endRound('complete');
    }
  }

  endRound(reason) {
    const r = this.round;
    if (!r || r.ended) return;
    r.ended = true;
    const map = MAP_BY_ID[r.mapId];
    const parts = r.participants.map((id) => this.players.get(id)).filter(Boolean);
    let rows;
    if (map.mode === 'race') {
      const q = r.finishOrder.map((id) => this.players.get(id)).filter(Boolean);
      const rest = parts.filter((p) => p.status !== 'qualified')
        .sort((a, b) => progressOf(map, b.pos, b.cp) - progressOf(map, a.pos, a.cp));
      rows = [
        ...q.map((p) => ({ p, status: 'qualified', time: p.finishTime })),
        ...rest.map((p) => ({ p, status: 'eliminated', time: 0 })),
      ];
      rest.forEach((p) => { p.status = 'eliminated'; });
    } else {
      // disconnected players forfeit; the rest of the field survives
      parts.filter((p) => p.status === 'racing' && !p.connected).forEach((p) => { p.status = 'eliminated'; p.elimAt = Math.min(this.now(), r.endAt) - r.startAt; });
      const alive = parts.filter((p) => p.status === 'racing');
      alive.forEach((p) => { p.status = 'qualified'; });
      const dead = parts.filter((p) => p.status === 'eliminated').sort((a, b) => b.elimAt - a.elimAt);
      rows = [
        ...alive.map((p) => ({ p, status: 'qualified', time: Math.min(this.now(), r.endAt) - r.startAt })),
        ...dead.map((p) => ({ p, status: 'eliminated', time: p.elimAt })),
      ];
    }
    let place = 0;
    const results = rows.map((row, i) => {
      const tie = map.mode === 'survival' && row.status === 'qualified';
      place = tie ? 1 : i + 1;
      return {
        id: row.p.id, name: row.p.name, color: row.p.color, hat: row.p.hat, face: row.p.face,
        status: row.status, place, time: Math.round(row.time), connected: row.p.connected,
      };
    });
    const winners = results.filter((x) => x.status === 'qualified' && x.place === 1).map((x) => x.id);
    r.results = { reason, mapId: r.mapId, mode: map.mode, results, winners, autoLobbyAt: this.now() + RESULTS_AUTO_LOBBY_MS };
    this.state = 'results';
    this.resultsAt = this.now();
    this.broadcastRoom();
    this.t.toAll('match:end', r.results);
    this.log(`[${this.code}] round end (${reason}) winners=${winners.join(',')}`);
  }

  backToLobby(id, force = false) {
    if (!force && id !== this.hostId) return { ok: false, error: 'NOT_HOST' };
    if (this.state === 'lobby') return { ok: true };
    if (this.round && !this.round.ended) this.endRound('aborted');
    this.state = 'lobby';
    this.round = null;
    for (const p of this.players.values()) { p.status = 'idle'; p.ready = false; }
    this.purgeDisconnected(true);
    this.broadcastRoom();
    this.t.toAll('match:lobby', {});
    return { ok: true };
  }

  playAgain(id) {
    if (id !== this.hostId || this.state !== 'results') return { ok: false, error: 'NOT_HOST' };
    this.state = 'lobby';
    this.purgeDisconnected(true);
    return this.start(id, { skipReady: true });
  }

  purgeDisconnected(all = false) {
    const now = this.now();
    let changed = false;
    for (const p of [...this.players.values()]) {
      if (!p.connected && (all || now - p.disconnectedAt > RECONNECT_GRACE_MS)) {
        this.players.delete(p.id);
        changed = true;
      }
    }
    if (changed) { this.reassignHost(); this.broadcastRoom(); this.checkEmpty(); }
  }

  // called ~SNAPSHOT_HZ
  tick() {
    const now = this.now();
    if (this.state === 'lobby') { this.purgeDisconnected(false); return; }
    const r = this.round;
    if (!r) return;
    if (this.state === 'countdown' && now >= r.startAt) {
      this.state = 'playing';
      this.broadcastRoom();
      this.t.toAll('match:go', { at: r.startAt });
    }
    if (this.state === 'playing' && now >= r.endAt) this.endRound('time');
    if (this.state === 'results' && r.results && now >= r.results.autoLobbyAt) this.backToLobby(null, true);
    if (this.state === 'countdown' || this.state === 'playing' || this.state === 'results') {
      const s = [];
      for (const id of r.participants) {
        const p = this.players.get(id);
        if (!p || !p.pos || !p.connected || p.status === 'eliminated') continue;
        s.push([p.id, p.pos[0], p.pos[1], p.pos[2], p.yaw, p.anim]);
      }
      this.t.toAll('snap', { t: now, s });
    }
  }

  publicState() {
    return {
      code: this.code,
      hostId: this.hostId,
      state: this.state,
      settings: this.settings,
      players: [...this.players.values()].sort((a, b) => a.joinOrder - b.joinOrder).map((p) => ({
        id: p.id, name: p.name, color: p.color, hat: p.hat, face: p.face, ready: p.ready,
        connected: p.connected, isHost: p.id === this.hostId, status: p.status,
      })),
      maxPlayers: MAX_PLAYERS,
    };
  }

  broadcastRoom() {
    this.t.toAll('room:update', this.publicState());
  }
}
