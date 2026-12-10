import { useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { RigidBody, CapsuleCollider } from '@react-three/rapier';
import { Html } from '@react-three/drei';
import * as THREE from 'three';
import Character, { colorHex } from './Character.jsx';
import { G, serverNow, emit } from './G.js';
import { ANIM_NAMES } from '../../../shared/constants.js';
import { sfx } from '../lib/audio.js';

const INTERP_DELAY = 110; // ms behind the newest snapshot
const lerpAngle = (a, b, t) => {
  let d = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (d < -Math.PI) d += Math.PI * 2;
  return a + d * t;
};

function RemotePlayer({ player, qualified }) {
  const body = useRef();
  const yawGroup = useRef();
  const root = useRef();
  const anim = useRef({ anim: 'idle', speed: 0 });
  const st = useRef({ pos: null, yaw: 0, prevAnim: 'idle', vel: new THREE.Vector3() });

  useFrame((_, dt) => {
    const r = G.remote.get(player.id);
    const s = st.current;
    if (!r || r.buf.length === 0) { if (root.current) root.current.visible = false; return; }
    const rt = serverNow() - INTERP_DELAY;
    const buf = r.buf;
    let a = buf[0], b = buf[buf.length - 1];
    for (let i = buf.length - 1; i > 0; i--) {
      if (buf[i - 1].t <= rt) { a = buf[i - 1]; b = buf[i]; break; }
    }
    let k = b.t === a.t ? 1 : (rt - a.t) / (b.t - a.t);
    k = THREE.MathUtils.clamp(k, 0, 1.6); // small extrapolation if packets are late
    const target = new THREE.Vector3(
      a.p[0] + (b.p[0] - a.p[0]) * k, a.p[1] + (b.p[1] - a.p[1]) * k, a.p[2] + (b.p[2] - a.p[2]) * k,
    );
    const span = Math.max(0.001, (b.t - a.t) / 1000);
    s.vel.set((b.p[0] - a.p[0]) / span, (b.p[1] - a.p[1]) / span, (b.p[2] - a.p[2]) / span);
    if (!s.pos || s.pos.distanceTo(target) > 10) s.pos = target.clone();
    else s.pos.lerp(target, 1 - Math.exp(-25 * dt));
    s.yaw = lerpAngle(s.yaw, k < 0.5 ? a.yaw : b.yaw, 1 - Math.exp(-14 * dt));
    const an = ANIM_NAMES[(k < 0.5 ? a : b).anim] || 'idle';
    if (an !== s.prevAnim) {
      if (an === 'jump') sfxNear(s.pos, 'jump');
      s.prevAnim = an;
    }
    anim.current.anim = an;
    anim.current.speed = Math.hypot(s.vel.x, s.vel.z);
    r.pos = s.pos;
    r.vel = s.vel;
    body.current?.setNextKinematicTranslation({ x: s.pos.x, y: s.pos.y, z: s.pos.z });
    if (yawGroup.current) yawGroup.current.rotation.y = s.yaw;
    if (root.current) root.current.visible = true;
  });

  return (
    <RigidBody ref={body} type="kinematicPosition" colliders={false} position={[0, -200, 0]} userData={{ remote: player.id }}>
      <CapsuleCollider args={[0.45, 0.45]} position={[0, 0.9, 0]} />
      <group ref={root} visible={false}>
        <group ref={yawGroup}>
          <Character color={player.color} hat={player.hat} face={player.face} state={anim} castShadow />
        </group>
        <Html position={[0, 2.55, 0]} center distanceFactor={14} zIndexRange={[10, 0]} style={{ pointerEvents: 'none' }}>
          <div className="nametag" style={{ borderColor: colorHex(player.color) }}>
            {qualified ? '👑 ' : ''}{player.name}
          </div>
        </Html>
      </group>
    </RigidBody>
  );
}

function sfxNear(pos, name) {
  if (pos && pos.distanceTo(G.local.pos) < 14) sfx(name);
}

export default function RemotePlayers({ players, myId, qualified }) {
  return players.filter((p) => p.id !== myId).map((p) => (
    <RemotePlayer key={p.id} player={p} qualified={!!qualified?.[p.id]} />
  ));
}

export { emit };
