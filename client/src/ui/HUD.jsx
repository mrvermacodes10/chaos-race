import { useEffect, useRef, useState } from 'react';
import { useStore } from '../lib/store.js';
import { G, on, serverNow } from '../game/G.js';
import { sfx } from '../lib/audio.js';
import { leaveRoom, playAgain, backToLobby, ord, isPractice } from '../lib/net.js';
import { MAP_BY_ID } from '../../../shared/maps.js';
import { input } from '../lib/input.js';
import { spectateRole, nextSpectateTarget } from '../game/spectate.js';
import { Btn, hexOf } from './common.jsx';
import { SettingsPanel } from './Menus.jsx';

const fmt = (ms) => {
  const s = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};

function Countdown({ startAt }) {
  const [n, setN] = useState(null);
  const last = useRef(null);
  useEffect(() => {
    let raf;
    const tick = () => {
      const left = startAt - serverNow();
      let v = null;
      if (left > 0 && left <= 3000) v = Math.ceil(left / 1000);
      else if (left <= 0 && left > -900) v = 'GO!';
      else if (left > 3000) v = '';
      if (v !== last.current) {
        last.current = v;
        setN(v);
        if (typeof v === 'number') sfx('beep');
        if (v === 'GO!') sfx('go');
      }
      if (left > -1000) raf = requestAnimationFrame(tick);
      else setN(null);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [startAt]);
  if (n === null) return null;
  if (n === '') return <div className="countdown"><span className="n" style={{ fontSize: 80 }}>GET READY!</span></div>;
  return <div className="countdown"><span key={n} className={n === 'GO!' ? 'go' : 'n'}>{n}</span></div>;
}

function useTicker(ms) {
  const [, set] = useState(0);
  useEffect(() => { const id = setInterval(() => set((x) => x + 1), ms); return () => clearInterval(id); }, [ms]);
}

function ProgressBar({ map, players, myId, match }) {
  if (map.mode !== 'race') return null;
  const len = map.finish ? -map.finish.pos[2] : map.length;
  const dots = players.map((p) => {
    let z;
    if (match.qualified[p.id]) z = len;
    else if (p.id === myId) z = G.local.alive ? -G.local.pos.z : null;
    else z = G.remote.get(p.id)?.pos ? -G.remote.get(p.id).pos.z : null;
    if (z === null) return null;
    return { id: p.id, color: p.color, f: Math.max(0, Math.min(1, z / len)) };
  }).filter(Boolean);
  return (
    <div className="progress">
      <div className="flag">🏁</div>
      {dots.map((d) => <div key={d.id} className={`dot ${d.id === myId ? 'me' : ''}`} style={{ left: `${d.f * 100}%`, background: hexOf(d.color) }} />)}
    </div>
  );
}

function racePosition(map, match, players, myId) {
  if (map.mode !== 'race') return null;
  if (match.qualified[myId]) return match.qualified[myId];
  const myZ = -G.local.pos.z;
  const qualifiedCount = Object.keys(match.qualified).length;
  let ahead = 0;
  for (const p of players) {
    if (p.id === myId || match.qualified[p.id] || match.eliminated[p.id]) continue;
    const r = G.remote.get(p.id);
    if (r?.pos && -r.pos.z > myZ) ahead++;
  }
  return qualifiedCount + ahead + 1;
}

function Results() {
  const results = useStore((s) => s.results);
  const myId = useStore((s) => s.myId);
  const room = useStore((s) => s.room);
  const [busy, setBusy] = useState(false);
  useTicker(500);
  if (!results) return null;
  const isHost = room?.hostId === myId;
  const winners = results.results.filter((r) => results.winners.includes(r.id));
  const mine = results.results.find((r) => r.id === myId);
  const left = results.autoLobbyAt - serverNow();
  let title = 'ROUND OVER';
  if (winners.length === 1) title = winners[0].id === myId ? 'YOU WIN!' : 'WINNER!';
  else if (winners.length > 1) title = 'SURVIVORS!';
  else title = 'NO WINNER';
  return (
    <div className="overlay">
      <div className="panel results pop-in">
        <div className="winner">
          <div className="title">{title}</div>
          <div className="who">
            {winners.length ? winners.map((w, i) => <span key={w.id} style={{ color: hexOf(w.color) }}>{i ? ' & ' : ''}{w.name}</span>) : 'Nobody made it — try again!'}
          </div>
          {mine && <div className="muted" style={{ fontWeight: 900, marginTop: 6 }}>{mine.status === 'qualified' ? `You qualified — ${ord(mine.place)} place` : 'You were eliminated this round'}</div>}
        </div>
        {results.results.map((r, i) => (
          <div key={r.id} className={`res-row ${r.status === 'qualified' ? 'q' : 'e'} ${r.id === myId ? 'me' : ''}`} style={{ animationDelay: `${i * 0.08}s` }}>
            <div className="place">{r.status === 'qualified' ? (r.place === 1 ? '🥇' : r.place === 2 ? '🥈' : r.place === 3 ? '🥉' : ord(r.place)) : '❌'}</div>
            <div className="swatch" style={{ background: hexOf(r.color) }} />
            <div className="nm">{r.name}{!r.connected ? ' (left)' : ''}</div>
            <span className={`tag ${r.status === 'qualified' ? 'ready' : 'off'}`}>{r.status === 'qualified' ? 'QUALIFIED' : 'ELIMINATED'}</span>
            <div className="time">{r.status === 'qualified' ? `${(r.time / 1000).toFixed(2)}s` : ''}</div>
          </div>
        ))}
        <div className="row" style={{ marginTop: 16, justifyContent: 'center', flexWrap: 'wrap' }}>
          {isHost ? (
            <>
              <Btn className="green" disabled={busy} onClick={async () => { setBusy(true); await playAgain(); setBusy(false); }}>↻ PLAY AGAIN</Btn>
              <Btn className="blue" disabled={busy} onClick={async () => { setBusy(true); await backToLobby(); setBusy(false); }}>⌂ BACK TO LOBBY</Btn>
            </>
          ) : <div className="muted" style={{ fontWeight: 900 }}>Waiting for the host…</div>}
          <Btn className="red small" sound="back" onClick={() => leaveRoom()}>Leave room</Btn>
        </div>
        <div className="muted" style={{ textAlign: 'center', marginTop: 10 }}>Returning to the lobby in {Math.max(0, Math.ceil(left / 1000))}s</div>
      </div>
    </div>
  );
}

function Pause() {
  const setPaused = useStore((s) => s.setPaused);
  const room = useStore((s) => s.room);
  const myId = useStore((s) => s.myId);
  const isHost = room?.hostId === myId;
  const resume = () => { setPaused(false); document.querySelector('canvas')?.requestPointerLock?.()?.catch?.(() => {}); };
  return (
    <div className="overlay" onClick={(e) => e.target === e.currentTarget && resume()}>
      <div className="panel pop-in" style={{ width: 'min(520px, 94vw)' }}>
        <h2>Paused</h2>
        <p className="muted" style={{ marginTop: -8 }}>{isPractice() ? 'Practice keeps running in the background.' : 'The race keeps going while you are paused!'}</p>
        <SettingsPanel compact />
        <div className="row" style={{ marginTop: 16, flexWrap: 'wrap' }}>
          <Btn className="green" onClick={resume}>▶ RESUME</Btn>
          {isHost && <Btn className="blue" onClick={() => { setPaused(false); backToLobby(); }}>End round</Btn>}
          <Btn className="red" sound="back" onClick={() => leaveRoom()}>Leave room</Btn>
        </div>
      </div>
    </div>
  );
}

export default function HUD() {
  const match = useStore((s) => s.match);
  const room = useStore((s) => s.room);
  const myId = useStore((s) => s.myId);
  const toasts = useStore((s) => s.toasts);
  const banner = useStore((s) => s.banner);
  const results = useStore((s) => s.results);
  const paused = useStore((s) => s.paused);
  const settings = useStore((s) => s.settings);
  const conn = useStore((s) => s.conn);
  const [flash, setFlash] = useState(0);
  const [locked, setLocked] = useState(false);
  useTicker(200);

  useEffect(() => on('respawned', () => setFlash((f) => f + 1)), []);
  useEffect(() => {
    const onLock = () => {
      const l = !!document.pointerLockElement;
      setLocked(l);
      const st = useStore.getState();
      if (!l && st.match && !st.results && !st.paused && G.hadLock) st.setPaused(true);
      if (l) G.hadLock = true;
    };
    const onKey = (e) => {
      if (e.code === 'Escape') {
        const st = useStore.getState();
        if (st.results) return;
        if (!document.pointerLockElement) st.setPaused(!st.paused);
      }
      if (e.code === 'Tab' && input.enabled) {
        const st = useStore.getState();
        const m = st.match;
        if (!m) return;
        const role = spectateRole({
          spectator: m.spectator, eliminated: !!m.eliminated[st.myId], alive: G.local.alive, qualified: !!m.qualified[st.myId],
        });
        G.spectateId = nextSpectateTarget({ role, ids: [...G.remote.keys()], current: G.spectateId });
      }
    };
    document.addEventListener('pointerlockchange', onLock);
    window.addEventListener('keydown', onKey);
    G.hadLock = false;
    return () => { document.removeEventListener('pointerlockchange', onLock); window.removeEventListener('keydown', onKey); };
  }, []);

  if (!match) return null;
  const map = MAP_BY_ID[match.mapId];
  const now = serverNow();
  const players = (room?.players || []).filter((p) => match.participants.some((x) => x.id === p.id));
  const qualCount = Object.keys(match.qualified).length;
  const left = match.endAt - now;
  const playing = now >= match.startAt && !results;
  const pos = racePosition(map, match, players, myId);
  const iQualified = !!match.qualified[myId];
  const iOut = !!match.eliminated[myId] || match.spectator || !G.local.alive;
  const alive = players.filter((p) => !match.eliminated[p.id]).length;
  const spectating = (iOut || (iQualified && G.spectateId)) && G.spectateId;
  const specName = spectating ? players.find((p) => p.id === G.spectateId)?.name : null;

  return (
    <>
      <div className="hud">
        <div className="tl">
          <div className="pill"><span>{map.name}</span><span className="sub">{map.mode === 'race' ? 'RACE' : 'SURVIVAL'}</span></div>
          {map.mode === 'race' ? (
            <div className="pill">🏅 Qualified {qualCount}/{match.qualifyLimit}</div>
          ) : (
            <div className="pill">💪 Alive {alive}/{players.length}</div>
          )}
          {map.mode === 'race' && playing && !iOut && pos && (
            <div className="position-badge">{pos}<small>{ord(pos).replace(/\d+/, '')}</small></div>
          )}
        </div>
        <div className="tc">
          {now >= match.startAt && <div className={`pill big ${left < 15000 && !results ? 'warn' : ''}`}>⏱ {fmt(results ? 0 : left)}</div>}
        </div>
        <div className="tr">
          {settings.showFps && <div className="pill" style={{ fontSize: 14 }}>{G.fps || 0} FPS{conn.mode === 'online' && conn.ping ? ` · ${conn.ping}ms` : ''}</div>}
          {conn.status === 'reconnecting' && <div className="pill warn" style={{ fontSize: 16 }}>Reconnecting…</div>}
        </div>
        <Countdown startAt={match.startAt} />
        {banner && <div key={banner.id} className={`banner ${banner.kind}`}>{banner.text}</div>}
        <div className="toasts">{toasts.map((t) => <div key={t.id} className={`toast ${t.kind}`}>{t.text}</div>)}</div>
        <ProgressBar map={map} players={players} myId={myId} match={match} />
        {spectating && <div className="spectate pill">👀 Spectating {specName} <span className="sub">{iOut ? 'TAB to switch' : 'TAB: next player / back to you'}</span></div>}
        {!spectating && iQualified && !iOut && !results && G.remote.size > 0 && <div className="spectate pill">🏁 Qualified! <span className="sub">TAB to watch the others</span></div>}
        {!locked && !paused && !results && playing && !iOut && <div className="click-hint">Click to capture the mouse · or drag to look</div>}
        {now - match.startAt < 9000 && !iOut && (
          <div className="hint">
            <kbd>WASD</kbd><span>Move</span><kbd>Space</kbd><span>Jump</span><kbd>Shift</kbd><span>Dive</span><kbd>Mouse</kbd><span>Camera</span><kbd>Esc</kbd><span>Pause</span>
          </div>
        )}
      </div>
      {flash > 0 && <div key={flash} className="flash" />}
      {paused && !results && <Pause />}
      <Results />
    </>
  );
}
