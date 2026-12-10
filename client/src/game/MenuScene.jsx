// Background 3D scene for menus, customisation and the lobby.
import { useMemo, useRef } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import Character from './Character.jsx';
import { SkyDome, PuffyClouds, FloatingIslands, CloudSea } from './Environment.jsx';
import { patternTexture, candyTexture } from '../lib/textures.js';
import { useStore } from '../lib/store.js';

const THEME = { top: '#3f8cff', mid: '#8fd0ff', horizon: '#ffd6ec', fog: '#cfe7ff', sun: '#fff4d6' };

function Bean({ look, x, z = 0, anim = 'idle', delay = 0, rotate = false, faceYaw = 0 }) {
  const state = useRef({ anim, speed: 0 });
  state.current.anim = anim;
  const g = useRef();
  useFrame((st, dt) => {
    if (!g.current) return;
    if (rotate) g.current.rotation.y += dt * 0.6;
    else g.current.rotation.y = faceYaw + Math.sin(st.clock.elapsedTime * 0.7 + delay) * 0.25;
  });
  return (
    <group position={[x, 0, z]}>
      <group ref={g}><Character color={look.color} hat={look.hat} face={look.face} state={state} /></group>
    </group>
  );
}

function Stage({ width = 6 }) {
  const top = useMemo(() => patternTexture('rings', '#ffe6f2', '#ff6fae', [1, 1]), []);
  const stripe = useMemo(() => candyTexture('#9d6bff'), []);
  return (
    <group>
      <mesh position={[0, -0.5, 0]} receiveShadow>
        <cylinderGeometry args={[width, width * 0.92, 1, 64]} />
        <meshStandardMaterial attach="material-0" color="#ff8fc2" />
        <meshStandardMaterial attach="material-1" map={top} />
        <meshStandardMaterial attach="material-2" color="#ff8fc2" />
      </mesh>
      <mesh position={[0, -0.02, 0]} rotation={[Math.PI / 2, 0, 0]}><torusGeometry args={[width, 0.14, 10, 64]} /><meshStandardMaterial map={stripe} /></mesh>
      <mesh position={[0, -2.4, 0]} scale={[width * 0.7, 2.2, width * 0.7]}><icosahedronGeometry args={[1, 2]} /><meshStandardMaterial color="#fff" emissive="#dfe9ff" emissiveIntensity={0.4} roughness={1} /></mesh>
    </group>
  );
}

function Spinny() {
  const g = useRef();
  const tex = useMemo(() => candyTexture('#ff4d5e'), []);
  useFrame((_, dt) => { if (g.current) g.current.rotation.y += dt * 0.7; });
  return (
    <group position={[-9, 3, -14]}>
      <mesh position={[0, -4, 0]}><cylinderGeometry args={[0.5, 0.7, 8, 16]} /><meshStandardMaterial color="#fff" /></mesh>
      <group ref={g}>
        <mesh rotation={[0, 0, Math.PI / 2]}><capsuleGeometry args={[0.4, 9, 6, 14]} /><meshStandardMaterial map={tex} /></mesh>
      </group>
    </group>
  );
}

function CameraRig({ mode, count }) {
  const { camera, size } = useThree();
  const tgt = useRef(new THREE.Vector3());
  useFrame((st, dt) => {
    const narrow = size.width < 900;
    let pos, look;
    if (mode === 'lobby') {
      const spread = Math.max(1, count) * 1.6;
      pos = [0, 2.6, 5.5 + spread * 0.55 + (narrow ? 3 : 0)];
      look = [0, 1.35, 0];
    } else if (mode === 'customize') {
      pos = [narrow ? 0 : 1.8, 1.9, 4.2 + (narrow ? 2 : 0)];
      look = [narrow ? 0 : 1.6, 1.05, 0];
    } else {
      pos = [narrow ? 0 : -2.6, 2.3, 6.2 + (narrow ? 2 : 0)];
      look = [narrow ? 0 : -2.2, 1.2, 0];
    }
    const k = 1 - Math.exp(-3 * dt);
    camera.position.x += (pos[0] + Math.sin(st.clock.elapsedTime * 0.2) * 0.3 - camera.position.x) * k;
    camera.position.y += (pos[1] - camera.position.y) * k;
    camera.position.z += (pos[2] - camera.position.z) * k;
    tgt.current.lerp(new THREE.Vector3(...look), k);
    camera.lookAt(tgt.current);
  });
  return null;
}

function Scene() {
  const screen = useStore((s) => s.screen);
  const profile = useStore((s) => s.profile);
  const room = useStore((s) => s.room);
  const myId = useStore((s) => s.myId);
  const mode = screen === 'lobby' ? 'lobby' : screen === 'customize' ? 'customize' : 'menu';
  const players = mode === 'lobby' && room ? room.players : [{ ...profile, id: 'me' }];
  const n = players.length;
  return (
    <>
      <SkyDome theme={THEME} />
      <fog attach="fog" args={[THEME.fog, 40, 260]} />
      <hemisphereLight args={['#bfe3ff', '#ffc9e3', 1.1]} />
      <directionalLight position={[6, 12, 8]} intensity={2.2} castShadow shadow-mapSize={[1024, 1024]} />
      <CloudSea center={[0, 0, -40]} quality="low" />
      <PuffyClouds seed={9} spanZ={60} />
      <FloatingIslands seed={5} spanZ={40} />
      <Spinny />
      <group position={[mode === 'menu' ? 0 : 0, 0, 0]}>
        <Stage width={mode === 'lobby' ? Math.max(4.5, n * 0.95 + 1.5) : 3} />
        {players.map((p, i) => {
          const x = mode === 'lobby' ? (i - (n - 1) / 2) * 1.75 : 0;
          const me = p.id === myId || p.id === 'me';
          const look = me && mode !== 'lobby' ? profile : p;
          const anim = mode === 'lobby' ? (p.ready || p.isHost ? 'victory' : p.connected === false ? 'sad' : 'idle') : mode === 'customize' ? 'idle' : 'victory';
          return <Bean key={p.id} look={look} x={x} anim={anim} delay={i} rotate={mode === 'customize'} faceYaw={0} />;
        })}
      </group>
      <CameraRig mode={mode} count={n} />
    </>
  );
}

export default function MenuScene() {
  const quality = useStore((s) => s.settings.quality);
  return (
    <div className="bg-canvas">
      <Canvas shadows={quality !== 'low'} dpr={quality === 'high' ? [1, 1.5] : 1} camera={{ fov: 45, position: [0, 3, 10] }}>
        <Scene />
      </Canvas>
    </div>
  );
}
