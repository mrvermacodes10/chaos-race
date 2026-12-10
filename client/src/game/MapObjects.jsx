import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { RigidBody, CuboidCollider, CylinderCollider, CapsuleCollider } from '@react-three/rapier';
import { RoundedBox } from '@react-three/drei';
import * as THREE from 'three';
import { G, on, serverNow } from './G.js';
import { stateAt } from './kinematics.js';
import { patternTexture, candyTexture, bannerTexture, shade } from '../lib/textures.js';
import { PAL } from '../../../shared/maps.js';

const puffGeo = new THREE.IcosahedronGeometry(1, 2);
const puffMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 1, emissive: '#dfe9ff', emissiveIntensity: 0.35, flatShading: false });
const metal = new THREE.MeshStandardMaterial({ color: '#c9cfe0', metalness: 0.7, roughness: 0.3 });

function useKinematic(o) {
  const ref = useRef();
  useEffect(() => {
    G.kin.set(o.id, { o, body: ref.current });
    return () => G.kin.delete(o.id);
  }, [o]);
  const s = stateAt(o, G.simT);
  return { ref, position: s.p, rotation: s.r };
}

function topMaterials(color, pattern, accent, size) {
  const side = new THREE.MeshStandardMaterial({ color: shade(color, 0.04), roughness: 0.6 });
  const tex = pattern ? patternTexture(pattern, color, accent || '#ffffff', [Math.max(1, size[0] / 4), Math.max(1, size[2] / 4)]) : null;
  const top = new THREE.MeshStandardMaterial({ color: tex ? '#ffffff' : color, map: tex, roughness: 0.55 });
  return [side, side, top, side, side, side];
}

// ---------------- visuals ----------------
function PlatformVisual({ o }) {
  const [sx, sy, sz] = o.size;
  const mats = useMemo(() => topMaterials(o.color, o.pattern, o.accent, o.size), [o]);
  const bodyMat = useMemo(() => new THREE.MeshStandardMaterial({ color: shade(o.color, -0.14), roughness: 0.7 }), [o.color]);
  const puffs = useMemo(() => {
    if (sx * sz < 50 || o.noPuffs) return [];
    const n = Math.min(7, Math.round((sx * sz) / 60) + 2);
    return Array.from({ length: n }, (_, i) => {
      const a = (i / n) * Math.PI * 2;
      const rr = 0.35 + ((i * 37) % 10) / 30;
      const s = Math.min(sx, sz) * (0.22 + ((i * 13) % 7) / 40);
      return { p: [Math.cos(a) * sx * rr * 0.5, -sy / 2 - s * 0.35, Math.sin(a) * sz * rr * 0.5], s };
    });
  }, [o]);
  if (o.rounded) {
    return (
      <RoundedBox args={o.size} radius={Math.min(0.3, Math.min(sx, sy, sz) / 2 - 0.01)} smoothness={3} castShadow receiveShadow>
        <meshStandardMaterial color={o.color} roughness={0.45} />
      </RoundedBox>
    );
  }
  return (
    <group>
      <mesh material={bodyMat} position={[0, -0.15, 0]} castShadow receiveShadow>
        <boxGeometry args={[sx, sy - 0.3, sz]} />
      </mesh>
      <mesh material={mats} position={[0, sy / 2 - 0.15, 0]} receiveShadow castShadow>
        <boxGeometry args={[sx + 0.16, 0.3, sz + 0.16]} />
      </mesh>
      {puffs.map((p, i) => <mesh key={i} geometry={puffGeo} material={puffMat} position={p.p} scale={[p.s, p.s * 0.6, p.s]} />)}
    </group>
  );
}

function CylVisual({ o, h = o.h }) {
  const mats = useMemo(() => {
    const side = new THREE.MeshStandardMaterial({ color: shade(o.color, -0.1), roughness: 0.6 });
    const tex = o.pattern === 'rings' ? patternTexture('rings', o.color, o.accent || '#ffffff', [1, 1]) : null;
    const top = new THREE.MeshStandardMaterial({ color: tex ? '#ffffff' : o.color, map: tex, roughness: 0.5 });
    return [side, top, side];
  }, [o]);
  return (
    <group>
      <mesh material={mats} castShadow receiveShadow>
        <cylinderGeometry args={[o.r, o.r * 0.96, h, 48]} />
      </mesh>
      <mesh position={[0, h / 2 - 0.05, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[o.r, 0.1, 8, 48]} />
        <meshStandardMaterial color={o.decorRing || shade(o.color, 0.15)} roughness={0.4} />
      </mesh>
      {o.r > 1.8 && !o.noPuffs && (
        <mesh geometry={puffGeo} material={puffMat} position={[0, -h / 2 - o.r * 0.25, 0]} scale={[o.r * 0.75, o.r * 0.35, o.r * 0.75]} />
      )}
    </group>
  );
}

// ---------------- obstacle components ----------------
function StaticBox({ o }) {
  return (
    <RigidBody type="fixed" colliders={false} position={o.pos} rotation={o.rot || [0, 0, 0]} userData={{ o }} friction={0.6}>
      <CuboidCollider args={o.size.map((v) => v / 2)} />
      <PlatformVisual o={o} />
    </RigidBody>
  );
}

function StaticCyl({ o }) {
  if (o.noCollide) return <group position={o.pos}><CylVisual o={{ ...o, noPuffs: true }} /></group>;
  return (
    <RigidBody type="fixed" colliders={false} position={o.pos} userData={{ o }}>
      <CylinderCollider args={[o.h / 2, o.r]} />
      <CylVisual o={o} />
    </RigidBody>
  );
}

function Mover({ o }) {
  const k = useKinematic(o);
  return (
    <RigidBody ref={k.ref} type="kinematicPosition" colliders={false} position={k.position} rotation={k.rotation} userData={{ o }}>
      {o.shape === 'cyl' ? (
        <>
          <CylinderCollider args={[o.h / 2, o.r]} />
          <CylVisual o={o} />
        </>
      ) : (
        <>
          <CuboidCollider args={o.size.map((v) => v / 2)} />
          {o.hazard ? (
            <group>
              <RoundedBox args={o.size} radius={0.35} smoothness={3} castShadow receiveShadow>
                <meshStandardMaterial color={o.color} roughness={0.35} />
              </RoundedBox>
              {[-1, 1].map((s) => (
                <mesh key={s} position={[s * (o.size[0] / 2 - 0.4), 0, 0]} rotation={[0, 0, Math.PI / 2]}>
                  <cylinderGeometry args={[o.size[1] / 2 + 0.03, o.size[1] / 2 + 0.03, 0.25, 24]} />
                  <meshStandardMaterial color="#ffffff" roughness={0.4} />
                </mesh>
              ))}
            </group>
          ) : (
            <PlatformVisual o={{ ...o, rounded: true }} />
          )}
        </>
      )}
    </RigidBody>
  );
}

function Pusher({ o }) {
  const k = useKinematic(o);
  const back = o.dir.map((d, i) => o.pos[i] - d * (o.size[0] / 2 + 1.2));
  const rodLen = o.dist + 2.2;
  return (
    <>
      <RigidBody ref={k.ref} type="kinematicPosition" colliders={false} position={k.position} userData={{ o }}>
        <CuboidCollider args={o.size.map((v) => v / 2)} />
        <RoundedBox args={o.size} radius={0.45} smoothness={3} castShadow>
          <meshStandardMaterial color={o.color} roughness={0.35} />
        </RoundedBox>
        <mesh position={[o.dir[0] * (o.size[0] / 2 + 0.01), 0, 0]} rotation={[0, Math.PI / 2, 0]}>
          <circleGeometry args={[0.55, 24]} />
          <meshStandardMaterial color="#ffffff" />
        </mesh>
        <mesh material={metal} position={[-o.dir[0] * (o.size[0] / 2 + rodLen / 2), 0, 0]} rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[0.22, 0.22, rodLen, 12]} />
        </mesh>
      </RigidBody>
      <RigidBody type="fixed" colliders={false} position={[back[0] - o.dir[0] * 1.4, back[1], back[2]]}>
        <CuboidCollider args={[1, 1.1, 1.6]} />
        <RoundedBox args={[2, 2.2, 3.2]} radius={0.3} castShadow><meshStandardMaterial color={PAL.purple} /></RoundedBox>
        <mesh position={[0, -12, 0]}><cylinderGeometry args={[0.4, 0.6, 22, 12]} /><meshStandardMaterial color="#ffffff" /></mesh>
      </RigidBody>
    </>
  );
}

function Spinner({ o }) {
  const k = useKinematic(o);
  const tex = useMemo(() => candyTexture(o.color), [o.color]);
  const arms = Array.from({ length: o.arms }, (_, i) => (i / o.arms) * Math.PI * 2);
  const hh = Math.max(0.1, o.armLen / 2 - o.armR);
  const isY = o.axis === 'y';
  return (
    <RigidBody ref={k.ref} type="kinematicPosition" colliders={false} position={k.position} rotation={k.rotation} userData={{ o }}>
      <group rotation={isY ? [0, 0, 0] : [Math.PI / 2, 0, 0]}>
        <CylinderCollider args={[0.6, 0.55]} />
        <mesh castShadow><cylinderGeometry args={[0.55, 0.65, 1.2, 24]} /><meshStandardMaterial color="#ffffff" roughness={0.3} /></mesh>
        <mesh position={[0, 0.62, 0]}><sphereGeometry args={[0.45, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2]} /><meshStandardMaterial color={o.color} roughness={0.3} /></mesh>
      </group>
      {arms.map((a, i) => (
        <group key={i} rotation={isY ? [0, a, 0] : [0, 0, a]}>
          <CapsuleCollider args={[hh, o.armR]} position={[o.armLen / 2, 0, 0]} rotation={[0, 0, Math.PI / 2]} />
          <mesh position={[o.armLen / 2, 0, 0]} rotation={[0, 0, Math.PI / 2]} castShadow>
            <capsuleGeometry args={[o.armR, hh * 2, 6, 14]} />
            <meshStandardMaterial map={tex} roughness={0.35} />
          </mesh>
          <mesh position={[o.armLen - o.armR * 0.5, 0, 0]}>
            <sphereGeometry args={[o.armR * 1.35, 16, 12]} />
            <meshStandardMaterial color={o.color} roughness={0.3} />
          </mesh>
        </group>
      ))}
    </RigidBody>
  );
}

function Turntable({ o }) {
  const k = useKinematic(o);
  const vis = { ...o, pattern: o.pattern || 'rings', accent: '#ffffff' };
  return (
    <RigidBody ref={k.ref} type="kinematicPosition" colliders={false} position={k.position} rotation={k.rotation} userData={{ o }}>
      <CylinderCollider args={[o.h / 2, o.r]} />
      <CylVisual o={vis} />
    </RigidBody>
  );
}

function Pendulum({ o }) {
  const k = useKinematic(o);
  const tex = useMemo(() => candyTexture('#ffffff'), []);
  return (
    <RigidBody ref={k.ref} type="kinematicPosition" colliders={false} position={k.position} rotation={k.rotation} userData={{ o }}>
      <CylinderCollider args={[o.len / 2 - 1.2, 0.16]} position={[0, -o.len / 2 + 0.6, 0]} />
      <mesh material={metal} position={[0, -o.len / 2 + 0.6, 0]} castShadow>
        <cylinderGeometry args={[0.14, 0.14, o.len - 1.2, 10]} />
      </mesh>
      <CylinderCollider args={[1.45, 1.25]} position={[0, -o.len, 0]} rotation={[0, 0, Math.PI / 2]} />
      <group position={[0, -o.len, 0]} rotation={[0, 0, Math.PI / 2]}>
        <mesh castShadow><cylinderGeometry args={[1.25, 1.25, 2.9, 32]} /><meshStandardMaterial color={o.color} roughness={0.35} /></mesh>
        {[-1, 1].map((s) => (
          <mesh key={s} position={[0, s * 1.47, 0]}><cylinderGeometry args={[1.0, 1.0, 0.08, 32]} /><meshStandardMaterial map={tex} color="#ffd84a" /></mesh>
        ))}
        <mesh><torusGeometry args={[1.27, 0.12, 8, 32]} /><meshStandardMaterial color="#ffffff" /></mesh>
      </group>
      <mesh><sphereGeometry args={[0.45, 16, 12]} /><meshStandardMaterial color="#444b66" metalness={0.5} roughness={0.4} /></mesh>
    </RigidBody>
  );
}

function Bumper({ o }) {
  const top = useRef();
  const pulse = useRef(0);
  useEffect(() => on('bumper', (id) => { if (id === o.id) pulse.current = 1; }), [o.id]);
  useFrame((st, dt) => {
    pulse.current = Math.max(0, pulse.current - dt * 3);
    if (top.current) {
      const s = 1 - Math.sin(pulse.current * Math.PI) * 0.4;
      top.current.scale.set(1 + (1 - s) * 0.4, s, 1 + (1 - s) * 0.4);
      top.current.children[0].material.emissiveIntensity = 0.6 + Math.sin(st.clock.elapsedTime * 4) * 0.25 + pulse.current;
    }
  });
  return (
    <RigidBody type="fixed" colliders={false} position={o.pos} userData={{ o, bumper: o.strength }}>
      <CylinderCollider args={[0.2, o.r]} />
      <mesh receiveShadow><cylinderGeometry args={[o.r + 0.1, o.r + 0.2, 0.3, 32]} /><meshStandardMaterial color="#3a2a66" /></mesh>
      <group ref={top} position={[0, 0.12, 0]}>
        <mesh><cylinderGeometry args={[o.r - 0.05, o.r, 0.25, 32]} /><meshStandardMaterial color={o.color} emissive={o.color} emissiveIntensity={0.6} roughness={0.3} /></mesh>
      </group>
      <mesh position={[0, 0.27, 0]} rotation={[-Math.PI / 2, 0, 0]}><ringGeometry args={[o.r * 0.45, o.r * 0.6, 32]} /><meshStandardMaterial color="#ffffff" /></mesh>
    </RigidBody>
  );
}

function Tilter({ o }) {
  const k = useKinematic(o);
  return (
    <RigidBody ref={k.ref} type="kinematicPosition" colliders={false} position={k.position} rotation={k.rotation} userData={{ o }}>
      <CuboidCollider args={o.size.map((v) => v / 2)} />
      <RoundedBox args={o.size} radius={0.3} smoothness={3} castShadow receiveShadow>
        <meshStandardMaterial color={o.color} roughness={0.25} metalness={0.05} />
      </RoundedBox>
      <mesh position={[0, o.size[1] / 2 + 0.01, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[0.5, 0.8, 24]} />
        <meshStandardMaterial color="#ffffff" transparent opacity={0.7} />
      </mesh>
      <mesh position={[0, -o.size[1] / 2 - 0.6, 0]}><coneGeometry args={[0.9, 1.2, 4]} /><meshStandardMaterial color="#ffffff" /></mesh>
    </RigidBody>
  );
}

const tileWarn = new THREE.Color('#ff3b3b');
function Tile({ o }) {
  const k = useKinematic(o);
  const mat = useMemo(() => new THREE.MeshStandardMaterial({ color: o.color, roughness: 0.4 }), [o.color]);
  const base = useMemo(() => new THREE.Color(o.color), [o.color]);
  const vis = useRef();
  useFrame(() => {
    const at = G.tiles[o.tileId];
    if (!at) { mat.color.copy(base); if (vis.current) vis.current.visible = true; return; }
    const left = at - serverNow();
    if (left > 0) {
      const f = Math.sin(performance.now() / 45) > 0 ? 1 : 0.2;
      mat.color.copy(base).lerp(tileWarn, f);
    } else if (vis.current) vis.current.visible = left > -2500;
  });
  return (
    <RigidBody ref={k.ref} type="kinematicPosition" colliders={false} position={k.position} userData={{ o, tileId: o.tileId }}>
      <CuboidCollider args={o.size.map((v) => v / 2)} />
      <group ref={vis}>
        <RoundedBox args={o.size} radius={0.15} smoothness={2} material={mat} receiveShadow castShadow />
      </group>
    </RigidBody>
  );
}

function Gate({ gate }) {
  const o = useMemo(() => ({ id: 'gate', type: 'gate', pos: gate.pos, size: gate.size }), [gate]);
  const k = useKinematic(o);
  const bars = Math.round(gate.size[0] / 1.4);
  return (
    <RigidBody ref={k.ref} type="kinematicPosition" colliders={false} position={k.position} userData={{ o }}>
      <CuboidCollider args={gate.size.map((v) => v / 2)} />
      {Array.from({ length: bars }, (_, i) => (
        <mesh key={i} position={[-gate.size[0] / 2 + 0.7 + i * 1.4, 0, 0]} castShadow>
          <capsuleGeometry args={[0.22, gate.size[1] - 0.4, 4, 10]} />
          <meshStandardMaterial color={i % 2 ? '#ff5fa2' : '#ffffff'} />
        </mesh>
      ))}
      <mesh position={[0, gate.size[1] / 2, 0]}><boxGeometry args={[gate.size[0], 0.4, 0.5]} /><meshStandardMaterial color="#9d6bff" /></mesh>
    </RigidBody>
  );
}

function Arch({ o }) {
  const tex = useMemo(() => bannerTexture(o.label, '#ffffff', o.finish ? '#ff3d8b' : '#3b7bff'), [o.label, o.finish]);
  const stripe = useMemo(() => candyTexture('#9d6bff'), []);
  const half = o.width / 2;
  const balloonColors = ['#ff5fa2', '#ffd21f', '#36b5ff', '#6fdc3c', '#9b5cff'];
  return (
    <group position={o.pos}>
      {[-1, 1].map((s) => (
        <RigidBody key={s} type="fixed" colliders={false} position={[s * half, 3.5, 0]}>
          <CylinderCollider args={[3.5, 0.6]} />
          <mesh castShadow><cylinderGeometry args={[0.6, 0.7, 7, 20]} /><meshStandardMaterial map={stripe} /></mesh>
          {balloonColors.map((c, i) => (
            <mesh key={i} position={[Math.sin(i * 2.2) * 0.8, 3.6 + (i % 3) * 0.5, Math.cos(i * 2.2) * 0.8]}>
              <sphereGeometry args={[0.45, 16, 12]} /><meshStandardMaterial color={c} roughness={0.2} />
            </mesh>
          ))}
        </RigidBody>
      ))}
      <mesh position={[0, 6.4, 0]} castShadow>
        <boxGeometry args={[o.width + 1.4, 1.8, 0.35]} />
        <meshStandardMaterial attach="material-0" color="#ffffff" />
        <meshStandardMaterial attach="material-1" color="#ffffff" />
        <meshStandardMaterial attach="material-2" color="#ffffff" />
        <meshStandardMaterial attach="material-3" color="#ffffff" />
        <meshStandardMaterial attach="material-4" map={tex} />
        <meshStandardMaterial attach="material-5" map={tex} />
      </mesh>
    </group>
  );
}

function Gantry({ o }) {
  const half = o.width / 2;
  return (
    <group position={o.pos}>
      <mesh position={[0, 0.5, 0]} castShadow><boxGeometry args={[0.6, 0.6, o.length]} /><meshStandardMaterial color="#ffffff" /></mesh>
      {[-1, 1].map((e) => (
        <group key={e} position={[0, 0, (e * o.length) / 2]}>
          <mesh position={[0, 0.5, 0]}><boxGeometry args={[o.width, 0.6, 0.6]} /><meshStandardMaterial color="#9d6bff" /></mesh>
          {[-1, 1].map((s) => (
            <mesh key={s} position={[s * half, -14, 0]}><cylinderGeometry args={[0.35, 0.5, 29, 10]} /><meshStandardMaterial color="#ffffff" /></mesh>
          ))}
        </group>
      ))}
    </group>
  );
}

function CheckpointFlags({ c, index }) {
  const flags = useRef();
  useFrame((st) => {
    flags.current?.children.forEach((g, i) => { const f = g.children[1]; if (f) f.rotation.y = Math.sin(st.clock.elapsedTime * 3 + i) * 0.35; });
  });
  const x = Math.min(6.5, c.size[0] / 2 - 1);
  return (
    <group ref={flags} position={[0, c.spawn[1] - 1.2, c.pos[2]]}>
      {[-1, 1].map((s) => (
        <group key={s} position={[s * x, 0, 0]}>
          <mesh position={[0, 1.8, 0]}><cylinderGeometry args={[0.07, 0.07, 3.6, 8]} /><meshStandardMaterial color="#ffffff" /></mesh>
          <mesh position={[s * -0.55, 3.2, 0]}><boxGeometry args={[1.1, 0.7, 0.04]} /><meshStandardMaterial color={['#6fdc3c', '#36b5ff', '#ffd21f', '#ff5fa2'][index % 4]} /></mesh>
        </group>
      ))}
    </group>
  );
}

export default function MapObjects({ map }) {
  return (
    <group>
      {map.obstacles.map((o) => {
        switch (o.type) {
          case 'box': return <StaticBox key={o.id} o={o} />;
          case 'cyl': return <StaticCyl key={o.id} o={o} />;
          case 'mover': return <Mover key={o.id} o={o} />;
          case 'pusher': return <Pusher key={o.id} o={o} />;
          case 'spinner': return <Spinner key={o.id} o={o} />;
          case 'turntable': return <Turntable key={o.id} o={o} />;
          case 'pendulum': return <Pendulum key={o.id} o={o} />;
          case 'bumper': return <Bumper key={o.id} o={o} />;
          case 'tilter': return <Tilter key={o.id} o={o} />;
          case 'tile': return <Tile key={o.id} o={o} />;
          case 'arch': return <Arch key={o.id} o={o} />;
          case 'gantry': return <Gantry key={o.id} o={o} />;
          default: return null;
        }
      })}
      {map.gate && <Gate gate={map.gate} />}
      {map.checkpoints.map((c, i) => <CheckpointFlags key={i} c={c} index={i} />)}
    </group>
  );
}
