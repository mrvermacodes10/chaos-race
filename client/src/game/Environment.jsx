import { useMemo, useRef, useEffect } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { G } from './G.js';

function rng(seed) {
  let s = seed >>> 0;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}

export function SkyDome({ theme }) {
  const mat = useMemo(() => new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: {
      top: { value: new THREE.Color(theme.top) }, mid: { value: new THREE.Color(theme.mid) },
      horizon: { value: new THREE.Color(theme.horizon) }, sunDir: { value: new THREE.Vector3(0.4, 0.55, -0.7).normalize() },
      sunCol: { value: new THREE.Color(theme.sun) },
    },
    vertexShader: `varying vec3 vDir; void main(){ vDir = normalize(position); vec4 p = modelViewMatrix*vec4(position,1.0); gl_Position = projectionMatrix*p; gl_Position.z = gl_Position.w; }`,
    fragmentShader: `uniform vec3 top; uniform vec3 mid; uniform vec3 horizon; uniform vec3 sunDir; uniform vec3 sunCol; varying vec3 vDir;
      void main(){ float h = vDir.y; vec3 c = mix(horizon, mid, smoothstep(-0.05, 0.25, h)); c = mix(c, top, smoothstep(0.25, 0.85, h));
        c = mix(c, horizon*1.02, smoothstep(0.0,-0.3,h));
        float s = max(dot(normalize(vDir), sunDir), 0.0); c += sunCol * (pow(s, 600.0)*1.5 + pow(s, 12.0)*0.25);
        gl_FragColor = vec4(c,1.0); }`,
  }), [theme]);
  const ref = useRef();
  useFrame(({ camera }) => ref.current && ref.current.position.copy(camera.position));
  return <mesh ref={ref} material={mat} renderOrder={-1}><sphereGeometry args={[800, 32, 16]} /></mesh>;
}

const cloudGeo = new THREE.IcosahedronGeometry(1, 3);

export function CloudSea({ center = [0, 0, -120], seed = 7, quality }) {
  const ref = useRef();
  const count = quality === 'low' ? 160 : 320;
  const mat = useMemo(() => new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 1, emissive: '#cfe0ff', emissiveIntensity: 0.45 }), []);
  useEffect(() => {
    const r = rng(seed), m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3();
    for (let i = 0; i < count; i++) {
      p.set((r() - 0.5) * 520, -34 - r() * 10, center[2] + (r() - 0.5) * 620);
      const sc = 10 + r() * 18;
      s.set(sc * (1 + r()), sc * (0.45 + r() * 0.3), sc * (1 + r()));
      m.compose(p, q, s);
      ref.current.setMatrixAt(i, m);
    }
    ref.current.instanceMatrix.needsUpdate = true;
  }, [count, seed, center]);
  useFrame((st) => { if (ref.current) ref.current.position.y = Math.sin(st.clock.elapsedTime * 0.2) * 0.8; });
  return <instancedMesh ref={ref} args={[cloudGeo, mat, count]} frustumCulled={false} />;
}

export function PuffyClouds({ seed = 3, spanZ = 300 }) {
  const groups = useMemo(() => {
    const r = rng(seed);
    return Array.from({ length: 16 }, () => {
      const side = r() > 0.5 ? 1 : -1;
      return {
        pos: [side * (35 + r() * 90), -6 + r() * 40, 30 - r() * (spanZ + 80)],
        speed: 0.4 + r() * 0.8,
        puffs: Array.from({ length: 4 + Math.floor(r() * 4) }, () => ({ p: [(r() - 0.5) * 10, (r() - 0.3) * 2.5, (r() - 0.5) * 5], s: 2.2 + r() * 3 })),
      };
    });
  }, [seed, spanZ]);
  const mat = useMemo(() => new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 1, emissive: '#e6eeff', emissiveIntensity: 0.5 }), []);
  const refs = useRef([]);
  useFrame((_, dt) => {
    refs.current.forEach((g, i) => { if (!g) return; g.position.x += groups[i].speed * dt; if (g.position.x > 160) g.position.x = -160; });
  });
  return groups.map((g, i) => (
    <group key={i} position={g.pos} ref={(el) => (refs.current[i] = el)}>
      {g.puffs.map((p, j) => <mesh key={j} geometry={cloudGeo} material={mat} position={p.p} scale={[p.s, p.s * 0.75, p.s]} />)}
    </group>
  ));
}

export function FloatingIslands({ seed = 11, spanZ = 300 }) {
  const islands = useMemo(() => {
    const r = rng(seed);
    return Array.from({ length: 9 }, (_, i) => {
      const side = i % 2 ? 1 : -1;
      return { pos: [side * (70 + r() * 110), -10 + r() * 30, 20 - r() * (spanZ + 120)], s: 6 + r() * 10, trees: 2 + Math.floor(r() * 4), rot: r() * 6, bob: r() * 6 };
    });
  }, [seed, spanZ]);
  const refs = useRef([]);
  useFrame((st) => {
    refs.current.forEach((g, i) => { if (g) g.position.y = islands[i].pos[1] + Math.sin(st.clock.elapsedTime * 0.4 + islands[i].bob) * 1.2; });
  });
  return islands.map((isl, i) => (
    <group key={i} position={isl.pos} rotation={[0, isl.rot, 0]} scale={isl.s} ref={(el) => (refs.current[i] = el)}>
      <mesh position={[0, -0.9, 0]}><coneGeometry args={[1, 2, 7]} /><meshStandardMaterial color="#c98a5e" flatShading /></mesh>
      <mesh rotation={[Math.PI, 0, 0]} position={[0, -0.1, 0]}><cylinderGeometry args={[1.05, 1, 0.3, 7]} /><meshStandardMaterial color="#7ddc5a" flatShading /></mesh>
      {Array.from({ length: isl.trees }, (_, t) => {
        const a = t * 2.1, rr = 0.25 + (t % 3) * 0.2;
        return (
          <group key={t} position={[Math.cos(a) * rr, 0.05, Math.sin(a) * rr]}>
            <mesh position={[0, 0.15, 0]}><cylinderGeometry args={[0.04, 0.05, 0.3, 6]} /><meshStandardMaterial color="#8a5a3c" /></mesh>
            <mesh position={[0, 0.42, 0]}><sphereGeometry args={[0.2, 10, 8]} /><meshStandardMaterial color={t % 2 ? '#ff8fc2' : '#4fcf6a'} flatShading /></mesh>
          </group>
        );
      })}
    </group>
  ));
}

function Balloons({ spanZ = 300 }) {
  const list = useMemo(() => [
    { pos: [-32, 12, -40], c: '#ff5fa2' }, { pos: [36, 18, -110], c: '#ffd21f' },
    { pos: [-40, 22, -190], c: '#36b5ff' }, { pos: [30, 8, -spanZ + 20], c: '#9b5cff' },
  ], [spanZ]);
  const refs = useRef([]);
  useFrame((st) => refs.current.forEach((g, i) => { if (g) { g.position.y = list[i].pos[1] + Math.sin(st.clock.elapsedTime * 0.6 + i) * 1.5; g.rotation.y += 0.002; } }));
  return list.map((b, i) => (
    <group key={i} position={b.pos} ref={(el) => (refs.current[i] = el)}>
      <mesh><sphereGeometry args={[3, 20, 16]} /><meshStandardMaterial color={b.c} roughness={0.35} /></mesh>
      <mesh position={[0, -2.9, 0]}><coneGeometry args={[1.9, 2, 16, 1, true]} /><meshStandardMaterial color={b.c} side={THREE.DoubleSide} /></mesh>
      <mesh position={[0, -4.5, 0]}><boxGeometry args={[1.2, 0.9, 1.2]} /><meshStandardMaterial color="#8a5a3c" /></mesh>
      {[0, 1, 2, 3].map((k) => (
        <mesh key={k} position={[Math.cos(k * 1.57) * 2.6, 0, Math.sin(k * 1.57) * 2.6]} scale={[0.12, 2.9, 0.12]}>
          <sphereGeometry args={[1, 6, 6]} /><meshStandardMaterial color="#ffffff" />
        </mesh>
      ))}
    </group>
  ));
}

export function SunLight({ quality }) {
  const light = useRef();
  const { scene } = useThree();
  useEffect(() => {
    if (!light.current) return;
    scene.add(light.current.target);
    return () => scene.remove(light.current?.target);
  }, [scene]);
  useFrame(() => {
    const l = light.current;
    if (!l) return;
    const p = G.local.pos;
    l.position.set(p.x + 18, p.y + 32, p.z + 14);
    l.target.position.set(p.x, p.y, p.z - 6);
  });
  const size = quality === 'high' ? 2048 : 1024;
  return (
    <directionalLight
      ref={light} intensity={2.4} color="#fff4e0" castShadow={quality !== 'off'}
      shadow-mapSize={[size, size]} shadow-bias={-0.0004} shadow-normalBias={0.03}
      shadow-camera-left={-38} shadow-camera-right={38} shadow-camera-top={38} shadow-camera-bottom={-38}
      shadow-camera-near={1} shadow-camera-far={110}
    />
  );
}

export default function Environment({ map, quality = 'high' }) {
  const spanZ = map.length || 260;
  const { scene } = useThree();
  useEffect(() => {
    scene.fog = new THREE.Fog(map.theme.fog, 90, 480);
    return () => { scene.fog = null; };
  }, [map, scene]);
  return (
    <>
      <SkyDome theme={map.theme} />
      <hemisphereLight args={[map.theme.mid, '#ffc9e3', 1.05]} />
      <ambientLight intensity={0.25} />
      <SunLight quality={quality} />
      <CloudSea center={[0, 0, -spanZ / 2]} quality={quality} />
      <PuffyClouds spanZ={spanZ} />
      <FloatingIslands spanZ={spanZ} />
      <Balloons spanZ={spanZ} />
    </>
  );
}
