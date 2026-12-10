// "Jellybean" — CHAOS RACE's original mascot. Fully procedural mesh + animation.
import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { COLORS } from '../../../shared/constants.js';
import { candyTexture } from '../lib/textures.js';

const colorHex = (id) => COLORS.find((c) => c.id === id)?.hex || id || '#ff5fa2';
const AIR = new Set(['jump', 'fall', 'flail', 'dive']);
const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));

const geo = {
  body: new THREE.CapsuleGeometry(0.5, 0.55, 8, 24),
  belly: new THREE.SphereGeometry(1, 20, 14),
  eye: new THREE.SphereGeometry(0.135, 20, 14),
  pupil: new THREE.SphereGeometry(0.075, 14, 10),
  shine: new THREE.SphereGeometry(0.028, 8, 6),
  cheek: new THREE.SphereGeometry(1, 12, 8),
  mouth: new THREE.TorusGeometry(0.1, 0.026, 8, 20, Math.PI),
  arm: new THREE.CapsuleGeometry(0.105, 0.2, 4, 10),
  hand: new THREE.SphereGeometry(0.135, 14, 10),
  leg: new THREE.CapsuleGeometry(0.13, 0.1, 4, 10),
  foot: new THREE.SphereGeometry(1, 14, 10),
  lid: new THREE.SphereGeometry(0.145, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2),
  brow: new THREE.BoxGeometry(0.17, 0.04, 0.04),
};
const black = new THREE.MeshStandardMaterial({ color: '#1b1230', roughness: 0.3 });
const white = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.25 });
const blush = new THREE.MeshStandardMaterial({ color: '#ff7fa8', roughness: 0.8, transparent: true, opacity: 0.75 });
const gold = new THREE.MeshStandardMaterial({ color: '#ffcc33', metalness: 0.6, roughness: 0.25, emissive: '#7a4a00', emissiveIntensity: 0.25 });

function Hat({ hat, accent, propRef, antennaRef }) {
  const partyTex = useMemo(() => candyTexture('#ff3d8b'), []);
  switch (hat) {
    case 'antenna':
      return (
        <group ref={antennaRef}>
          <mesh position={[0, 0.17, 0]} castShadow><cylinderGeometry args={[0.022, 0.03, 0.34, 8]} /><meshStandardMaterial color="#2a1a40" /></mesh>
          <mesh position={[0, 0.37, 0]} castShadow><sphereGeometry args={[0.09, 16, 12]} /><meshStandardMaterial color={accent} emissive={accent} emissiveIntensity={0.35} roughness={0.3} /></mesh>
        </group>
      );
    case 'crown':
      return (
        <group position={[0, -0.04, 0]}>
          <mesh position={[0, 0.08, 0]} material={gold} castShadow><cylinderGeometry args={[0.24, 0.22, 0.16, 20, 1, true]} /></mesh>
          {[0, 1, 2, 3, 4].map((i) => {
            const a = (i / 5) * Math.PI * 2;
            return <mesh key={i} material={gold} position={[Math.sin(a) * 0.22, 0.22, Math.cos(a) * 0.22]}><coneGeometry args={[0.06, 0.13, 8]} /></mesh>;
          })}
          <mesh position={[0, 0.1, 0.235]}><sphereGeometry args={[0.04, 10, 8]} /><meshStandardMaterial color="#ff2e63" emissive="#ff2e63" emissiveIntensity={0.4} /></mesh>
        </group>
      );
    case 'party':
      return (
        <group rotation={[0, 0, 0.18]}>
          <mesh position={[0, 0.22, 0]} castShadow><coneGeometry args={[0.2, 0.46, 20]} /><meshStandardMaterial map={partyTex} roughness={0.5} /></mesh>
          <mesh position={[0, 0.47, 0]}><sphereGeometry args={[0.07, 12, 10]} /><meshStandardMaterial color="#ffe14d" roughness={0.9} /></mesh>
        </group>
      );
    case 'propeller':
      return (
        <group position={[0, -0.08, 0]}>
          <mesh scale={[1, 0.55, 1]} castShadow><sphereGeometry args={[0.32, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2]} /><meshStandardMaterial color="#36b5ff" roughness={0.4} /></mesh>
          <mesh position={[0, 0.2, 0]}><cylinderGeometry args={[0.02, 0.02, 0.12, 6]} /><meshStandardMaterial color="#333" /></mesh>
          <group ref={propRef} position={[0, 0.26, 0]}>
            <mesh><boxGeometry args={[0.7, 0.02, 0.09]} /><meshStandardMaterial color="#ffd21f" /></mesh>
            <mesh rotation={[0, Math.PI / 2, 0]}><boxGeometry args={[0.7, 0.02, 0.09]} /><meshStandardMaterial color="#ff3b3b" /></mesh>
          </group>
        </group>
      );
    case 'halo':
      return (
        <mesh position={[0, 0.3, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[0.24, 0.035, 10, 32]} />
          <meshStandardMaterial color="#fff2a8" emissive="#ffd84a" emissiveIntensity={1.2} />
        </mesh>
      );
    case 'horns':
      return (
        <group>
          {[-1, 1].map((s) => (
            <mesh key={s} position={[s * 0.24, 0.02, 0]} rotation={[0, 0, -s * 0.5]} castShadow>
              <coneGeometry args={[0.075, 0.28, 12]} /><meshStandardMaterial color="#fff3e0" roughness={0.5} />
            </mesh>
          ))}
        </group>
      );
    default:
      return null;
  }
}

/**
 * @param {{color:string, hat:string, face:string, state:{current:{anim:string,speed:number,vy?:number}}, scale?:number}} props
 */
export default function Character({ color = 'bubblegum', hat = 'antenna', face = 'happy', state, scale = 1, castShadow = true }) {
  const hex = colorHex(color);
  const mats = useMemo(() => {
    const base = new THREE.Color(hex);
    const dark = base.clone().offsetHSL(0, 0, -0.12);
    const light = base.clone().lerp(new THREE.Color('#ffffff'), 0.55);
    return {
      body: new THREE.MeshPhysicalMaterial({ color: base, roughness: 0.32, clearcoat: 0.7, clearcoatRoughness: 0.25, sheen: 0.3 }),
      limb: new THREE.MeshStandardMaterial({ color: dark, roughness: 0.45 }),
      belly: new THREE.MeshStandardMaterial({ color: light, roughness: 0.5 }),
      foot: new THREE.MeshStandardMaterial({ color: dark.clone().offsetHSL(0, 0, -0.08), roughness: 0.6 }),
    };
  }, [hex]);
  const accent = useMemo(() => {
    const c = new THREE.Color(hex);
    c.offsetHSL(0.5, 0, 0);
    return '#' + c.getHexString();
  }, [hex]);

  const squash = useRef(), tilt = useRef(), armL = useRef(), armR = useRef(), legL = useRef(), legR = useRef();
  const propRef = useRef(), antennaRef = useRef(), eyes = useRef();
  const sim = useRef({ phase: 0, t: Math.random() * 10, s: 1, sv: 0, prev: 'idle', spin: 0, pitch: 0, roll: 0, ant: 0, antV: 0, blink: 0, yawSpin: 0 });

  useFrame((_, dtRaw) => {
    const dt = Math.min(dtRaw, 0.05);
    const st = state?.current || { anim: 'idle', speed: 0 };
    const m = sim.current;
    m.t += dt;
    const anim = st.anim || 'idle';
    const speed = st.speed || 0;

    // transitions → squash & stretch impulses
    if (anim !== m.prev) {
      if (anim === 'jump') { m.s = 1.22; m.sv = 0; m.antV += 6; }
      else if (AIR.has(m.prev) && !AIR.has(anim)) { m.s = 0.72; m.sv = 0; m.antV -= 10; }
      if (anim === 'stumble') m.spin = 0;
      m.prev = anim;
    }
    // squash spring
    const sa = -320 * (m.s - 1) - 16 * m.sv;
    m.sv += sa * dt; m.s += m.sv * dt;

    let legA = 0, legB = 0, armSwing = 0, armRaise = 0.12, armFwd = 0, pitch = 0, roll = 0, bob = 0, k = 14;
    m.phase += dt * (4 + speed * 1.45);
    switch (anim) {
      case 'run': {
        const s = Math.sin(m.phase);
        legA = s * 0.95; legB = -s * 0.95; armSwing = s * 0.9; armRaise = 0.25;
        bob = Math.abs(Math.cos(m.phase)) * 0.08; pitch = 0.14 + Math.min(speed, 9) * 0.01; k = 18;
        break;
      }
      case 'jump': armRaise = 2.4; legA = -0.5; legB = 0.35; pitch = 0.05; break;
      case 'fall': armRaise = 1.9 + Math.sin(m.t * 9) * 0.3; legA = Math.sin(m.t * 9) * 0.4; legB = -legA; break;
      case 'flail': armRaise = 1.7 + Math.sin(m.t * 20) * 0.7; armSwing = Math.sin(m.t * 17) * 0.8; legA = Math.sin(m.t * 15) * 0.9; legB = -legA; roll = Math.sin(m.t * 6) * 0.25; break;
      case 'dive': pitch = 1.45; armFwd = Math.PI - 0.15; legA = 0.25; legB = 0.25; k = 16; break;
      case 'slide': pitch = 1.5; armFwd = Math.PI - 0.3; legA = 0.3 + Math.sin(m.t * 10) * 0.1; legB = 0.3 - Math.sin(m.t * 10) * 0.1; break;
      case 'stumble': m.spin += dt * 13; armRaise = 1.6 + Math.sin(m.t * 22) * 0.6; legA = Math.sin(m.t * 18); legB = -legA; break;
      case 'recover': pitch = 0.35; armRaise = 0.6; k = 10; break;
      case 'victory': bob = Math.abs(Math.sin(m.t * 6.5)) * 0.4; armRaise = 2.5 + Math.sin(m.t * 13) * 0.35; legA = -bob; legB = -bob; m.yawSpin = Math.sin(m.t * 2.4) * 0.7; break;
      case 'sad': pitch = 0.35; armRaise = 0.02; bob = Math.sin(m.t * 1.5) * 0.01; k = 6; break;
      default: bob = Math.sin(m.t * 2.2) * 0.015; armRaise = 0.14 + Math.sin(m.t * 2.2) * 0.05; break;
    }
    if (anim !== 'victory') m.yawSpin = damp(m.yawSpin, 0, 6, dt);

    if (anim === 'stumble') { m.pitch = m.spin; }
    else {
      // unwind any tumble rotation to the nearest full turn, then ease to target
      if (Math.abs(m.pitch) > Math.PI) m.pitch = ((m.pitch + Math.PI) % (Math.PI * 2)) - Math.PI;
      m.pitch = damp(m.pitch, pitch, k, dt);
    }
    m.roll = damp(m.roll, roll, 10, dt);

    if (squash.current) {
      const s = THREE.MathUtils.clamp(m.s, 0.6, 1.4);
      squash.current.scale.set(1 / Math.sqrt(s), s, 1 / Math.sqrt(s));
      squash.current.position.y = bob;
      squash.current.rotation.y = m.yawSpin;
    }
    if (tilt.current) { tilt.current.rotation.x = m.pitch; tilt.current.rotation.z = m.roll; }
    const L = (ref, x, z) => { if (ref.current) { ref.current.rotation.x = damp(ref.current.rotation.x, x, k, dt); ref.current.rotation.z = damp(ref.current.rotation.z, z, k, dt); } };
    const armX = armFwd ? armFwd : armSwing;
    L(armL, anim === 'run' ? -armSwing : armX, -armRaise);
    L(armR, anim === 'run' ? armSwing : armX, armRaise);
    L(legL, legA, 0);
    L(legR, legB, 0);

    if (propRef.current) propRef.current.rotation.y += dt * (6 + speed * 3 + (AIR.has(anim) ? 20 : 0));
    // antenna spring wobble
    const aa = -90 * m.ant - 5 * m.antV + (anim === 'run' ? Math.cos(m.phase * 2) * 30 : 0);
    m.antV += aa * dt; m.ant += m.antV * dt;
    if (antennaRef.current) antennaRef.current.rotation.x = THREE.MathUtils.clamp(m.ant * 0.1, -0.6, 0.6);
    // blink
    m.blink -= dt;
    if (m.blink < -0.12) m.blink = 2 + Math.random() * 3;
    if (eyes.current) eyes.current.scale.y = m.blink < 0 ? 0.15 : 1;
  });

  const cs = castShadow;
  return (
    <group scale={scale}>
      <group ref={squash}>
        <group ref={tilt} position={[0, 0.9, 0]}>
          <group position={[0, -0.9, 0]}>
            <mesh geometry={geo.body} material={mats.body} position={[0, 1.03, 0]} castShadow={cs} />
            <mesh geometry={geo.belly} material={mats.belly} position={[0, 0.8, 0.36]} scale={[0.34, 0.4, 0.16]} />
            <group ref={eyes} position={[0, 1.33, 0]}>
              {[-1, 1].map((s) => (
                <group key={s} position={[s * 0.17, 0, 0.4]}>
                  <mesh geometry={geo.eye} material={white} />
                  <mesh geometry={geo.pupil} material={black} position={[s * -0.012, -0.01, 0.09]} />
                  <mesh geometry={geo.shine} material={white} position={[s * 0.01 + 0.025, 0.035, 0.155]} />
                  {face === 'sleepy' && <mesh geometry={geo.lid} material={mats.body} rotation={[0.35, 0, 0]} />}
                  {face === 'determined' && <mesh geometry={geo.brow} material={black} position={[0, 0.17, 0.08]} rotation={[0, 0, s * -0.4]} />}
                </group>
              ))}
            </group>
            <mesh geometry={geo.mouth} material={black} position={[0, 1.14, 0.475]} rotation={[0.25, 0, Math.PI]} scale={face === 'determined' ? [0.8, 0.5, 1] : 1} />
            {[-1, 1].map((s) => (
              <mesh key={s} geometry={geo.cheek} material={blush} position={[s * 0.31, 1.16, 0.39]} scale={[0.075, 0.045, 0.03]} rotation={[0, s * 0.6, 0]} />
            ))}
            <group ref={armL} position={[-0.5, 1.03, 0]}>
              <mesh geometry={geo.arm} material={mats.limb} position={[0, -0.2, 0]} castShadow={cs} />
              <mesh geometry={geo.hand} material={white} position={[0, -0.38, 0]} castShadow={cs} />
            </group>
            <group ref={armR} position={[0.5, 1.03, 0]}>
              <mesh geometry={geo.arm} material={mats.limb} position={[0, -0.2, 0]} castShadow={cs} />
              <mesh geometry={geo.hand} material={white} position={[0, -0.38, 0]} castShadow={cs} />
            </group>
            <group ref={legL} position={[-0.21, 0.38, 0]}>
              <mesh geometry={geo.leg} material={mats.limb} position={[0, -0.14, 0]} castShadow={cs} />
              <mesh geometry={geo.foot} material={mats.foot} position={[0, -0.3, 0.06]} scale={[0.15, 0.09, 0.2]} castShadow={cs} />
            </group>
            <group ref={legR} position={[0.21, 0.38, 0]}>
              <mesh geometry={geo.leg} material={mats.limb} position={[0, -0.14, 0]} castShadow={cs} />
              <mesh geometry={geo.foot} material={mats.foot} position={[0, -0.3, 0.06]} scale={[0.15, 0.09, 0.2]} castShadow={cs} />
            </group>
            <group position={[0, 1.79, 0]}>
              <Hat hat={hat} accent={accent} propRef={propRef} antennaRef={antennaRef} />
            </group>
          </group>
        </group>
      </group>
    </group>
  );
}

export { colorHex };
