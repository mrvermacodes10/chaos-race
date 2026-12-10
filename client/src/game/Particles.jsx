// Pooled particle effects: dust puffs, confetti, sparkles. Triggered via emit('fx', {...}).
import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { on } from './G.js';

const MAX = 700;
const zero = new THREE.Matrix4().makeScale(0, 0, 0);
const CONFETTI = ['#ff5fa2', '#ffd21f', '#36b5ff', '#6fdc3c', '#9b5cff', '#ff8a1f', '#ffffff'];

export default function Particles() {
  const mesh = useRef();
  const puffMesh = useRef();
  const parts = useMemo(() => Array.from({ length: MAX }, () => ({
    life: 0, max: 1, p: new THREE.Vector3(), v: new THREE.Vector3(), r: new THREE.Euler(), rv: new THREE.Vector3(), s: 1, g: 0, drag: 0, kind: 0,
  })), []);
  const cursor = useRef(0);
  const geo = useMemo(() => new THREE.BoxGeometry(1, 1, 0.25), []);
  const puffGeo = useMemo(() => new THREE.IcosahedronGeometry(0.6, 1), []);
  const puffMat = useMemo(() => new THREE.MeshStandardMaterial({ roughness: 1, emissive: '#ffffff', emissiveIntensity: 0.25 }), []);
  const mat = useMemo(() => new THREE.MeshStandardMaterial({ roughness: 0.6, vertexColors: false }), []);
  const tmp = useMemo(() => ({ m: new THREE.Matrix4(), q: new THREE.Quaternion(), s: new THREE.Vector3(), c: new THREE.Color() }), []);

  useEffect(() => {
    const spawn = (opts) => {
      const i = cursor.current; cursor.current = (cursor.current + 1) % MAX;
      const pt = parts[i];
      Object.assign(pt, opts);
      pt.life = pt.max;
      const target = opts.kind === 1 ? mesh.current : puffMesh.current;
      target?.setColorAt(i, tmp.c.set(opts.color || '#ffffff'));
      if (target?.instanceColor) target.instanceColor.needsUpdate = true;
    };
    return on('fx', ({ type, pos, color, count }) => {
      const [x, y, z] = pos;
      if (type === 'dust') {
        for (let i = 0; i < (count || 8); i++) {
          const a = Math.random() * Math.PI * 2, sp = 1.5 + Math.random() * 2;
          spawn({ p: new THREE.Vector3(x, y + 0.1, z), v: new THREE.Vector3(Math.cos(a) * sp, 0.8 + Math.random(), Math.sin(a) * sp), max: 0.5 + Math.random() * 0.3, s: 0.22 + Math.random() * 0.15, g: -1, drag: 3.5, kind: 0, color: '#ffffff', rv: new THREE.Vector3(2, 2, 2) });
        }
      } else if (type === 'confetti') {
        for (let i = 0; i < (count || 70); i++) {
          const a = Math.random() * Math.PI * 2, sp = 3 + Math.random() * 6;
          spawn({ p: new THREE.Vector3(x, y, z), v: new THREE.Vector3(Math.cos(a) * sp, 7 + Math.random() * 8, Math.sin(a) * sp), max: 2.2 + Math.random() * 1.2, s: 0.18 + Math.random() * 0.1, g: 9, drag: 1.4, kind: 1, color: CONFETTI[i % CONFETTI.length], rv: new THREE.Vector3(Math.random() * 12, Math.random() * 12, Math.random() * 12) });
        }
      } else if (type === 'sparkle') {
        for (let i = 0; i < (count || 18); i++) {
          const a = Math.random() * Math.PI * 2, sp = 1 + Math.random() * 3;
          spawn({ p: new THREE.Vector3(x + Math.cos(a) * 0.5, y + Math.random(), z + Math.sin(a) * 0.5), v: new THREE.Vector3(Math.cos(a) * sp, 3 + Math.random() * 3, Math.sin(a) * sp), max: 0.8, s: 0.16, g: 4, drag: 1, kind: 2, color: color || '#ffe14d', rv: new THREE.Vector3(8, 8, 8) });
        }
      } else if (type === 'hit') {
        for (let i = 0; i < 12; i++) {
          const v = new THREE.Vector3(Math.random() - 0.5, Math.random() * 0.8, Math.random() - 0.5).normalize().multiplyScalar(4 + Math.random() * 4);
          spawn({ p: new THREE.Vector3(x, y + 1, z), v, max: 0.45, s: 0.2, g: 6, drag: 2, kind: 2, color: color || '#ffd21f', rv: new THREE.Vector3(10, 10, 10) });
        }
      }
    });
  }, [parts, tmp]);

  useFrame((_, dtRaw) => {
    const dt = Math.min(dtRaw, 0.05);
    const m = mesh.current, pm = puffMesh.current;
    if (!m || !pm) return;
    for (let i = 0; i < MAX; i++) {
      const pt = parts[i];
      if (pt.life <= 0) { tmp.s.set(0, 0, 0); tmp.m.compose(pt.p, tmp.q, tmp.s); m.setMatrixAt(i, tmp.m); pm.setMatrixAt(i, tmp.m); continue; }
      pt.life -= dt;
      pt.v.y -= pt.g * dt;
      pt.v.multiplyScalar(Math.max(0, 1 - pt.drag * dt));
      pt.p.addScaledVector(pt.v, dt);
      pt.r.x += pt.rv.x * dt; pt.r.y += pt.rv.y * dt; pt.r.z += pt.rv.z * dt;
      const k = pt.life / pt.max;
      const sc = pt.kind === 0 ? pt.s * (0.5 + (1 - k) * 1.5) * Math.min(1, k * 3) : pt.s * Math.min(1, k * 4);
      tmp.q.setFromEuler(pt.r);
      tmp.s.set(sc, sc, sc);
      tmp.m.compose(pt.p, tmp.q, tmp.s);
      if (pt.kind === 1) { m.setMatrixAt(i, tmp.m); pm.setMatrixAt(i, zero); }
      else { pm.setMatrixAt(i, tmp.m); m.setMatrixAt(i, zero); }
    }
    m.instanceMatrix.needsUpdate = true;
    pm.instanceMatrix.needsUpdate = true;
  });

  return (
    <>
      <instancedMesh ref={mesh} args={[geo, mat, MAX]} frustumCulled={false} />
      <instancedMesh ref={puffMesh} args={[puffGeo, puffMat, MAX]} frustumCulled={false} />
    </>
  );
}
