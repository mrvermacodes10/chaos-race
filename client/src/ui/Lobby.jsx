import { useState } from 'react';
import { useStore } from '../lib/store.js';
import { setReady, startMatch, updateSettings, leaveRoom, sendProfile, isPractice } from '../lib/net.js';
import { sfx } from '../lib/audio.js';
import { MAPS } from '../../../shared/maps.js';
import { COLORS, MAX_PLAYERS } from '../../../shared/constants.js';
import { Btn, Swatch } from './common.jsx';

const MAP_LOOK = {
  'sky-scramble': { icon: '☁️', bg: 'linear-gradient(135deg,#8fd0ff,#ffd6ec)' },
  'spin-cycle': { icon: '🌀', bg: 'linear-gradient(135deg,#b49bff,#ffd0f0)' },
  'last-tiles': { icon: '🟦', bg: 'linear-gradient(135deg,#77c8ff,#ffe3c2)' },
  'tilted-towers': { icon: '🗼', bg: 'linear-gradient(135deg,#ffb38a,#ffe9b8)' },
};

export default function Lobby() {
  const room = useStore((s) => s.room);
  const myId = useStore((s) => s.myId);
  const profile = useStore((s) => s.profile);
  const setProfile = useStore((s) => s.setProfile);
  const toast = useStore((s) => s.toast);
  const conn = useStore((s) => s.conn);
  const [err, setErr] = useState('');
  const [starting, setStarting] = useState(false);
  if (!room) return null;
  const practice = isPractice();
  const me = room.players.find((p) => p.id === myId);
  const isHost = room.hostId === myId;
  const connected = room.players.filter((p) => p.connected);
  const notReady = connected.filter((p) => !p.isHost && !p.ready);
  const canStart = isHost && notReady.length === 0 && connected.length > 0;
  const map = MAPS.find((m) => m.id === room.settings.mapId);
  const n = connected.length;
  const autoQ = map.mode === 'race' ? (n <= 1 ? 1 : Math.max(1, Math.floor((n * 2) / 3))) : (n > 1 ? 1 : 0);

  const copy = async (text, what) => {
    try { await navigator.clipboard.writeText(text); toast(`${what} copied!`, 'good'); sfx('ding'); }
    catch { toast(`Copy failed — the code is ${room.code}`, 'bad'); }
  };
  const start = async () => {
    setErr(''); setStarting(true);
    const r = await startMatch();
    setStarting(false);
    if (!r?.ok) setErr(r?.error === 'NOT_READY' ? `Waiting for: ${r.names?.join(', ')}` : r?.message || 'Could not start');
  };
  const pickColor = (c) => { setProfile({ color: c }); sendProfile({ color: c }); sfx('click'); };

  return (
    <>
      <div className="lobby-top fade-in">
        <div className="room-code">
          {practice ? (
            <div><div className="label">PRACTICE MODE</div><div className="code" style={{ fontSize: 28, letterSpacing: 1 }}>OFFLINE</div></div>
          ) : (
            <>
              <div><div className="label">ROOM CODE</div><div className="code">{room.code}</div></div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                <Btn className="purple small" onClick={() => copy(room.code, 'Room code')}>📋 Copy code</Btn>
                <Btn className="blue small" onClick={() => copy(`${location.origin}${location.pathname}?room=${room.code}`, 'Invite link')}>🔗 Invite link</Btn>
              </div>
            </>
          )}
        </div>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          {!practice && <div className="pill" style={{ fontFamily: 'var(--display)', color: '#fff' }}>{n}/{MAX_PLAYERS} players{conn.ping ? ` · ${conn.ping}ms` : ''}</div>}
          <Btn className="red small" sound="back" onClick={() => leaveRoom()}>Leave room</Btn>
        </div>
      </div>

      <div className="screen">
        <div className="lobby fade-in">
          <div className="slots">
            {Array.from({ length: MAX_PLAYERS }, (_, i) => {
              const p = room.players[i];
              if (!p) return <div key={i} className="slot empty">{practice ? '—' : 'Waiting…'}</div>;
              return (
                <div key={p.id} className={`slot pop-in ${p.id === myId ? 'me' : ''}`}>
                  {p.isHost && <div className="crown">👑</div>}
                  <Swatch color={p.color} size={34} />
                  <div className="name">{p.name}{p.id === myId ? ' (you)' : ''}</div>
                  {!p.connected ? <span className="tag off">RECONNECTING</span>
                    : p.isHost ? <span className="tag host">HOST</span>
                    : p.ready ? <span className="tag ready">READY</span> : <span className="tag wait">NOT READY</span>}
                </div>
              );
            })}
          </div>

          <div className="side panel" style={{ padding: 18 }}>
            <div className="row" style={{ justifyContent: 'space-between' }}>
              <h3 style={{ margin: 0 }}>Course {isHost ? '' : '(host picks)'}</h3>
            </div>
            <div className="map-list">
              {MAPS.map((m) => (
                <button key={m.id} className={`map-item ${room.settings.mapId === m.id ? 'sel' : ''}`} disabled={!isHost}
                  onClick={() => { sfx('click'); updateSettings({ mapId: m.id }); }}>
                  <div className="map-thumb" style={{ background: MAP_LOOK[m.id]?.bg }}>{MAP_LOOK[m.id]?.icon}</div>
                  <div>
                    <div className="t">{m.name}<span className="mode-chip">{m.mode === 'race' ? 'RACE' : 'SURVIVAL'}</span></div>
                    <div className="d">{m.blurb}</div>
                  </div>
                </button>
              ))}
            </div>
            {!practice && (
              <div>
                <div className="muted" style={{ fontWeight: 900, marginBottom: 6 }}>
                  {map.mode === 'race' ? 'Qualification spots' : 'Round ends when this many survive'}
                </div>
                <div className="seg">
                  <button className={room.settings.qualifyLimit === 0 ? 'on' : ''} disabled={!isHost} onClick={() => updateSettings({ qualifyLimit: 0 })}>AUTO ({autoQ})</button>
                  {Array.from({ length: map.mode === 'race' ? MAX_PLAYERS : MAX_PLAYERS - 1 }, (_, i) => i + 1).map((q) => (
                    <button key={q} className={room.settings.qualifyLimit === q ? 'on' : ''} disabled={!isHost} onClick={() => updateSettings({ qualifyLimit: q })}>{q}</button>
                  ))}
                </div>
              </div>
            )}
            <div>
              <div className="muted" style={{ fontWeight: 900, marginBottom: 6 }}>Your colour</div>
              <div className="color-dots">
                {COLORS.map((c) => <div key={c.id} className={`color-dot ${(me?.color || profile.color) === c.id ? 'on' : ''}`} style={{ background: c.hex }} onClick={() => pickColor(c.id)} />)}
              </div>
            </div>
            {isHost ? (
              <Btn className="green huge wide" disabled={!canStart || starting} onClick={start} sound="go">
                {starting ? 'Starting…' : notReady.length ? `WAITING (${notReady.length})` : 'START!'}
              </Btn>
            ) : (
              <Btn className={`${me?.ready ? 'yellow' : 'green'} huge wide`} sound="ready" onClick={() => setReady(!me?.ready)}>
                {me?.ready ? 'UNREADY' : "I'M READY!"}
              </Btn>
            )}
            <div className="muted" style={{ textAlign: 'center' }}>
              {isHost ? (notReady.length ? `Waiting for ${notReady.map((p) => p.name).join(', ')} to ready up` : practice ? 'Pick a course and go!' : 'Everyone is ready — start when you like.') : 'Waiting for the host to start the match.'}
            </div>
            {err && <div className="error">{err}</div>}
          </div>
        </div>
      </div>
    </>
  );
}
