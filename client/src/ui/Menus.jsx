import { useEffect, useState } from 'react';
import { useStore } from '../lib/store.js';
import { createRoom, joinRoom, startPractice } from '../lib/net.js';
import { applyAudioSettings, sfx, unlockAudio } from '../lib/audio.js';
import { COLORS, HATS, FACES, MAX_NAME_LENGTH } from '../../../shared/constants.js';
import { Logo, Btn, Swatch, Toggle } from './common.jsx';

const HAT_ICON = { none: '🚫', antenna: '📡', crown: '👑', party: '🥳', propeller: '🚁', halo: '😇', horns: '😈' };
const FACE_ICON = { happy: '😊', determined: '😤', sleepy: '😪' };

export function MainMenu() {
  const setScreen = useStore((s) => s.setScreen);
  const profile = useStore((s) => s.profile);
  return (
    <div className="screen">
      <div className="menu-left fade-in">
        <Logo />
        <div className="profile-chip"><Swatch color={profile.color} />{profile.name || 'Unnamed Bean'}</div>
        <div className="menu-buttons">
          <Btn className="huge" onClick={() => setScreen('play')}>▶ PLAY</Btn>
          <Btn className="yellow" onClick={() => setScreen('customize')}>🎨 CUSTOMISE</Btn>
          <Btn className="blue" onClick={() => setScreen('howto')}>❓ HOW TO PLAY</Btn>
          <Btn className="purple" onClick={() => setScreen('settings')}>⚙ SETTINGS</Btn>
        </div>
      </div>
      <div className="menu-footer">Up to 6 players per private lobby · Built with Three.js, React Three Fiber, Rapier & Socket.IO</div>
    </div>
  );
}

function NameField() {
  const profile = useStore((s) => s.profile);
  const setProfile = useStore((s) => s.setProfile);
  return (
    <input
      className="text-input" maxLength={MAX_NAME_LENGTH} placeholder="Your name"
      value={profile.name} onChange={(e) => setProfile({ name: e.target.value.replace(/[^\p{L}\p{N} _\-.]/gu, '') })}
    />
  );
}

export function PlayMenu() {
  const setScreen = useStore((s) => s.setScreen);
  const conn = useStore((s) => s.conn);
  const profile = useStore((s) => s.profile);
  const [code, setCode] = useState(() => new URLSearchParams(location.search).get('room')?.toUpperCase().slice(0, 6) || '');
  const [busy, setBusy] = useState(null);
  const [err, setErr] = useState('');

  const needName = !profile.name.trim();
  const run = async (kind) => {
    unlockAudio();
    if (needName) { setErr('Pick a name first!'); return; }
    setErr(''); setBusy(kind);
    try {
      const res = kind === 'create' ? await createRoom() : kind === 'join' ? await joinRoom(code) : await startPractice();
      if (!res?.ok) setErr(res?.message || 'Something went wrong.');
      else if (kind !== 'practice') history.replaceState(null, '', `?room=${res.code}`);
    } catch {
      setErr(useStore.getState().conn.message || 'Could not connect to the server.');
    }
    setBusy(null);
  };

  return (
    <div className="screen">
      <div className="center-col fade-in">
        <div className="top-bar">
          <Btn className="white small" sound="back" onClick={() => setScreen('menu')}>← Back</Btn>
          <Logo size="small" />
          <div style={{ width: 90 }} />
        </div>
        <div className="panel">
          <h3 style={{ marginTop: 0 }}>Your name</h3>
          <NameField />
          <div className="cards" style={{ marginTop: 18 }}>
            <div className="card">
              <div className="emoji">🏁</div>
              <h3>Create Lobby</h3>
              <div className="muted">Start a private room and share the 6-letter code with up to 5 friends.</div>
              <Btn className="green wide" disabled={!!busy} onClick={() => run('create')}>{busy === 'create' ? 'Creating…' : 'CREATE'}</Btn>
            </div>
            <div className="card">
              <div className="emoji">🔑</div>
              <h3>Join Lobby</h3>
              <input
                className="text-input code-input" maxLength={6} placeholder="ABC123" value={code}
                onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))}
                onKeyDown={(e) => e.key === 'Enter' && code.length === 6 && run('join')}
              />
              <Btn className="blue wide" disabled={code.length !== 6 || !!busy} onClick={() => run('join')}>{busy === 'join' ? 'Joining…' : 'JOIN'}</Btn>
            </div>
            <div className="card">
              <div className="emoji">🎯</div>
              <h3>Practice</h3>
              <div className="muted">Play any course solo, offline. Great while friends are on their way.</div>
              <Btn className="yellow wide" disabled={!!busy} onClick={() => run('practice')}>PRACTICE</Btn>
            </div>
          </div>
          {busy && busy !== 'practice' && conn.slow && (
            <div className="note"><div className="spinner" />Waking up the game server… free hosting sleeps when idle, so the first connection can take up to a minute.</div>
          )}
          {err && <div className="error">{err}</div>}
        </div>
      </div>
    </div>
  );
}

export function Customize() {
  const setScreen = useStore((s) => s.setScreen);
  const profile = useStore((s) => s.profile);
  const setProfile = useStore((s) => s.setProfile);
  return (
    <div className="screen">
      <div className="custom panel fade-in" style={{ marginLeft: '5vw' }}>
        <div className="top-bar"><h2 style={{ margin: 0 }}>Customise</h2><Btn className="white small" sound="back" onClick={() => setScreen('menu')}>Done ✓</Btn></div>
        <h3>Name</h3>
        <NameField />
        <h3>Colour</h3>
        <div className="color-grid">
          {COLORS.map((c) => (
            <div key={c.id} title={c.name} className={`color-opt ${profile.color === c.id ? 'on' : ''}`} style={{ background: c.hex }}
              onClick={() => { sfx('click'); setProfile({ color: c.id }); }} />
          ))}
        </div>
        <h3>Hat</h3>
        <div className="grid-opts" style={{ gridTemplateColumns: 'repeat(4, 1fr)' }}>
          {HATS.map((h) => (
            <button key={h.id} className={`opt ${profile.hat === h.id ? 'on' : ''}`} onClick={() => { sfx('click'); setProfile({ hat: h.id }); }}>
              <span className="big">{HAT_ICON[h.id]}</span>{h.name}
            </button>
          ))}
        </div>
        <h3>Face</h3>
        <div className="grid-opts" style={{ gridTemplateColumns: 'repeat(3, 1fr)' }}>
          {FACES.map((f) => (
            <button key={f.id} className={`opt ${profile.face === f.id ? 'on' : ''}`} onClick={() => { sfx('click'); setProfile({ face: f.id }); }}>
              <span className="big">{FACE_ICON[f.id]}</span>{f.name}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

export function HowTo() {
  const setScreen = useStore((s) => s.setScreen);
  return (
    <div className="screen">
      <div className="center-col fade-in" style={{ width: 'min(760px, 94vw)' }}>
        <div className="panel" style={{ overflow: 'auto' }}>
          <div className="top-bar"><h2 style={{ margin: 0 }}>How to play</h2><Btn className="white small" sound="back" onClick={() => setScreen('menu')}>← Back</Btn></div>
          <h3>Controls</h3>
          <div className="keys">
            <div><kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd></div><div>Run (relative to the camera)</div>
            <div><kbd>Space</kbd></div><div>Jump — you can buffer it just before landing</div>
            <div><kbd>Shift</kbd></div><div>Dive forward — great for reaching ledges and crossing gaps</div>
            <div><kbd>Mouse</kbd></div><div>Look around (click the game to capture the mouse) · <kbd>Q</kbd><kbd>E</kbd> also turn the camera</div>
            <div><kbd>Esc</kbd></div><div>Pause menu</div>
            <div><kbd>Tab</kbd></div><div>Switch player while spectating</div>
          </div>
          <h3>Rounds</h3>
          <p style={{ fontWeight: 700, lineHeight: 1.5, margin: 0 }}>
            <b>Race courses</b> (Sky Scramble, Spin Cycle, Tilted Towers): reach the finish line before the qualification spots run out.
            The first to finish wins. Fall off and you respawn at your last checkpoint.<br />
            <b>Survival</b> (Last Tiles): tiles drop a moment after you step on them. Fall through both floors and you're out. Last bean standing wins.
          </p>
          <h3>Tips</h3>
          <ul style={{ fontWeight: 700, lineHeight: 1.5, margin: 0, paddingLeft: 20 }}>
            <li>Spinners, hammers and sweepers knock you flying — jump over low beams, time your runs past hammers.</li>
            <li>Yellow bounce pads launch you high. Keep holding forward while you're in the air.</li>
            <li>Tilting platforms are slippery. Keep moving uphill.</li>
            <li>Diving into other players knocks them over.</li>
          </ul>
        </div>
      </div>
    </div>
  );
}

export function SettingsPanel({ compact = false }) {
  const settings = useStore((s) => s.settings);
  const setSettings = useStore((s) => s.setSettings);
  const set = (k, v) => { setSettings({ [k]: v }); };
  useEffect(() => { applyAudioSettings(settings); }, [settings]);
  return (
    <div>
      <div className="setting"><span>🎵 Music volume</span><input type="range" min={0} max={1} step={0.05} value={settings.music} onChange={(e) => set('music', +e.target.value)} /></div>
      <div className="setting"><span>🔊 Sound effects</span><input type="range" min={0} max={1} step={0.05} value={settings.sfx} onChange={(e) => set('sfx', +e.target.value)} onMouseUp={() => sfx('jump')} /></div>
      <div className="setting"><span>🔇 Mute all audio</span><Toggle on={settings.muted} onChange={(v) => set('muted', v)} /></div>
      <div className="setting"><span>🖱 Mouse sensitivity</span><input type="range" min={0.3} max={2.5} step={0.05} value={settings.sensitivity} onChange={(e) => set('sensitivity', +e.target.value)} /></div>
      <div className="setting"><span>↕ Invert camera Y</span><Toggle on={settings.invertY} onChange={(v) => set('invertY', v)} /></div>
      {!compact && (
        <>
          <div className="setting"><span>✨ Graphics quality</span>
            <div className="seg">
              {['high', 'medium', 'low'].map((q) => <button key={q} className={settings.quality === q ? 'on' : ''} onClick={() => { sfx('click'); set('quality', q); }}>{q.toUpperCase()}</button>)}
            </div>
          </div>
          <div className="setting"><span>📈 Show FPS & ping</span><Toggle on={settings.showFps} onChange={(v) => set('showFps', v)} /></div>
        </>
      )}
    </div>
  );
}

export function Settings() {
  const setScreen = useStore((s) => s.setScreen);
  return (
    <div className="screen">
      <div className="center-col fade-in" style={{ width: 'min(620px, 94vw)' }}>
        <div className="panel">
          <div className="top-bar"><h2 style={{ margin: 0 }}>Settings</h2><Btn className="white small" sound="back" onClick={() => setScreen('menu')}>← Back</Btn></div>
          <SettingsPanel />
          <p className="muted" style={{ marginBottom: 0 }}>Low quality turns off shadows and lowers resolution — use it on older laptops.</p>
        </div>
      </div>
    </div>
  );
}
