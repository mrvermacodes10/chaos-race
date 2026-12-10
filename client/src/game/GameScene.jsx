import { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { Physics, useBeforePhysicsStep } from '@react-three/rapier';
import { AdaptiveDpr } from '@react-three/drei';
import { MAP_BY_ID } from '../../../shared/maps.js';
import { useStore } from '../lib/store.js';
import { input, takeMouse } from '../lib/input.js';
import { G, on, emit, roundTime } from './G.js';
import { advanceSimClock, updateKinematics } from './kinematics.js';
import MapObjects from './MapObjects.jsx';
import Environment from './Environment.jsx';
import LocalPlayer from './LocalPlayer.jsx';
import RemotePlayers from './RemotePlayers.jsx';
import Particles from './Particles.jsx';

function WorldStepper() {
  useBeforePhysicsStep((world) => {
    const dt = world.timestep || 1 / 60;
    const t = advanceSimClock(dt);
    updateKinematics(t);
    G.localStep?.(dt, t);
  });
  return null;
}

function Ready({ onReady }) {
  useEffect(() => { onReady(); }, [onReady]);
  return null;
}

function FinishFx({ map }) {
  // confetti cannons at the finish line whenever someone qualifies
  useEffect(() => on('anyQualified', () => {
    if (!map.finish) return;
    const f = map.finish.pos;
    emit('fx', { type: 'confetti', pos: [f[0] - 8, f[1] - 2, f[2] + 4], count: 50 });
    emit('fx', { type: 'confetti', pos: [f[0] + 8, f[1] - 2, f[2] + 4], count: 50 });
  }), [map]);
  return null;
}

function FpsProbe() {
  const acc = useRef({ n: 0, t: 0 });
  useFrame((_, dt) => {
    const a = acc.current; a.n++; a.t += dt;
    if (a.t > 0.5) { G.fps = Math.round(a.n / a.t); a.n = 0; a.t = 0; }
  });
  return null;
}

export default function GameScene({ onLoaded }) {
  const match = useStore((s) => s.match);
  const room = useStore((s) => s.room);
  const myId = useStore((s) => s.myId);
  const profile = useStore((s) => s.profile);
  const quality = useStore((s) => s.settings.quality);
  const map = MAP_BY_ID[match.mapId];
  const [ready, setReady] = useState(false);

  const me = match.participants.find((p) => p.id === myId);
  const spawn = useMemo(() => (match.resume || me?.spawn || map.spawns[0]), [match.startAt]); // eslint-disable-line react-hooks/exhaustive-deps
  const players = room?.players || [];
  const myLook = players.find((p) => p.id === myId) || profile;
  const spectator = match.spectator;
  const participants = players.filter((p) => match.participants.some((x) => x.id === p.id));

  useEffect(() => {
    G.simT = roundTime();
    input.enabled = true;
    return () => { input.enabled = false; };
  }, [match.startAt]);

  const controlsEnabled = () => !useStore.getState().paused;

  return (
    <Canvas
      shadows={quality !== 'low'}
      dpr={quality === 'high' ? [1, 1.75] : [0.75, 1]}
      gl={{ antialias: quality === 'high', powerPreference: 'high-performance' }}
      camera={{ fov: 62, near: 0.1, far: 1600, position: [0, 6, 12] }}
      onPointerDown={(e) => { if (!useStore.getState().paused && !input.locked) e.target.requestPointerLock?.()?.catch?.(() => {}); }}
    >
      <Suspense fallback={null}>
        <Environment map={map} quality={quality} />
        <Physics gravity={[0, -28, 0]} timeStep={1 / 60} interpolate key={match.startAt}>
          <WorldStepper />
          <MapObjects map={map} />
          {!spectator && <LocalPlayer map={map} spawn={spawn} profile={myLook} controlsEnabled={controlsEnabled} />}
          {spectator && <SpectatorCam map={map} />}
          <RemotePlayers players={participants} myId={myId} qualified={match.qualified} />
          <Ready onReady={() => { if (!ready) { setReady(true); onLoaded?.(); } }} />
        </Physics>
        <Particles />
        <FinishFx map={map} />
        <FpsProbe />
        {quality !== 'high' && <AdaptiveDpr pixelated />}
      </Suspense>
    </Canvas>
  );
}

// Camera for players who joined mid-round or were eliminated before the scene mounted.
function SpectatorCam({ map }) {
  const camera = useThree((s) => s.camera);
  const tgt = useRef(new THREE.Vector3(0, 3, map.mode === 'race' ? -20 : 0));
  useEffect(() => { G.local.alive = false; G.local.pos.set(0, 0, 0); }, []);
  useFrame(() => {
    const m = takeMouse();
    G.cam.yaw -= m.x * 0.0024;
    G.cam.pitch = THREE.MathUtils.clamp(G.cam.pitch + m.y * 0.0024, -0.2, 1.2);
    const ids = [...G.remote.keys()];
    if (!G.spectateId || !G.remote.has(G.spectateId)) G.spectateId = ids[0] || null;
    const r = G.spectateId && G.remote.get(G.spectateId);
    if (r?.pos) tgt.current.lerp(new THREE.Vector3(r.pos.x, r.pos.y + 1.4, r.pos.z), 0.15);
    G.local.pos.copy(tgt.current);
    const cp = Math.cos(G.cam.pitch);
    camera.position.set(
      tgt.current.x + Math.sin(G.cam.yaw) * cp * 9, tgt.current.y + Math.sin(G.cam.pitch) * 9, tgt.current.z + Math.cos(G.cam.yaw) * cp * 9,
    );
    camera.lookAt(tgt.current);
  });
  return null;
}
