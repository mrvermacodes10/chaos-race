import { useEffect, useState } from 'react';
import { useStore } from './lib/store.js';
import { installInput } from './lib/input.js';
import { applyAudioSettings, playMusic, unlockAudio } from './lib/audio.js';
import MenuScene from './game/MenuScene.jsx';
import GameScene from './game/GameScene.jsx';
import { MainMenu, PlayMenu, Customize, HowTo, Settings } from './ui/Menus.jsx';
import Lobby from './ui/Lobby.jsx';
import HUD from './ui/HUD.jsx';
import { Logo } from './ui/common.jsx';

const TIPS = [
  'Tip: dive (Shift) at the top of a jump to cover huge gaps.',
  'Tip: bounce pads launch you higher if you keep holding forward.',
  'Tip: low spinning beams can be jumped — high ones cannot.',
  'Tip: tilting platforms are slippery. Keep your feet moving!',
  'Tip: on Last Tiles, keep moving — tiles drop shortly after you touch them.',
];

function Loading({ text = 'Loading', visible = true }) {
  const [tip] = useState(() => TIPS[Math.floor(Math.random() * TIPS.length)]);
  return (
    <div className="loading" style={{ opacity: visible ? 1 : 0, pointerEvents: visible ? 'auto' : 'none' }}>
      <div className="inner">
        <Logo />
        <div className="bar"><div /></div>
        <div>{text}…</div>
        <div className="tip">{tip}</div>
      </div>
    </div>
  );
}

function GameScreen() {
  const match = useStore((s) => s.match);
  const [loaded, setLoaded] = useState(false);
  useEffect(() => { setLoaded(false); }, [match?.startAt]);
  return (
    <>
      <div className="bg-canvas"><GameScene key={match.startAt} onLoaded={() => setLoaded(true)} /></div>
      {loaded && <HUD />}
      <Loading text="Building the course" visible={!loaded} />
    </>
  );
}

export default function App() {
  const screen = useStore((s) => s.screen);
  const match = useStore((s) => s.match);
  const results = useStore((s) => s.results);
  const settings = useStore((s) => s.settings);
  const [booted, setBooted] = useState(false);

  useEffect(() => {
    installInput();
    const done = () => { setBooted(true); useStore.getState().setScreen(new URLSearchParams(location.search).get('room') ? 'play' : 'menu'); };
    const fontWait = document.fonts?.ready ?? Promise.resolve();
    Promise.race([fontWait, new Promise((r) => setTimeout(r, 2500))]).then(() => setTimeout(done, 500));
    const unlock = () => unlockAudio();
    window.addEventListener('pointerdown', unlock);
    window.addEventListener('keydown', unlock);
    return () => { window.removeEventListener('pointerdown', unlock); window.removeEventListener('keydown', unlock); };
  }, []);

  useEffect(() => { applyAudioSettings(settings); }, [settings]);

  const inGame = !!match;
  useEffect(() => {
    if (!booted) return;
    playMusic(inGame ? (results ? 'results' : 'race') : 'menu');
  }, [booted, inGame, results]);

  if (!booted) return <Loading text="Warming up the beans" />;
  if (inGame) return <GameScreen />;

  return (
    <>
      <MenuScene />
      {screen === 'menu' && <MainMenu />}
      {screen === 'play' && <PlayMenu />}
      {screen === 'customize' && <Customize />}
      {screen === 'howto' && <HowTo />}
      {screen === 'settings' && <Settings />}
      {screen === 'lobby' && <Lobby />}
      <MenuToasts />
    </>
  );
}

function MenuToasts() {
  const toasts = useStore((s) => s.toasts);
  return (
    <div className="hud" style={{ zIndex: 9 }}>
      <div className="toasts" style={{ bottom: 20 }}>{toasts.map((t) => <div key={t.id} className={`toast ${t.kind}`} style={{ fontFamily: 'var(--display)' }}>{t.text}</div>)}</div>
    </div>
  );
}
