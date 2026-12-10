import { useEffect, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { RigidBody, CapsuleCollider, useRapier } from '@react-three/rapier';
import * as THREE from 'three';
import Character from './Character.jsx';
import { G, emit, on, roundTime } from './G.js';
import { pointVelocity, stateAt } from './kinematics.js';
import { input, moveAxes, consume, takeMouse } from '../lib/input.js';
import { sfx } from '../lib/audio.js';
import { sendState, sendRespawn, sendFell, sendTile } from '../lib/net.js';
import { useStore } from '../lib/store.js';
import { ANIM } from '../../../shared/constants.js';
import { respawnPoint } from '../../../shared/maps.js';

// ---- movement tuning ----
const MAX_SPEED = 8.4;
const GROUND_ACCEL = 58;
const GROUND_DECEL = 46;
const AIR_ACCEL = 20;
const AIR_DECEL = 2.5;
const JUMP_V = 10.4;
const FALL_GRAVITY = 1.65;
const DIVE_SPEED = 12.5;
const TURN_RATE = 15;
const RADIUS = 0.45, HALF = 0.45; // capsule: total height 1.8, feet at body origin

const _v3 = new THREE.Vector3();
const _pv = new THREE.Vector3();
const _pt = new THREE.Vector3();
const ZERO = new THREE.Vector3();
const lerpAngle = (a, b, t) => {
  let d = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (d < -Math.PI) d += Math.PI * 2;
  return a + d * t;
};

function moveToward(vx, vz, tx, tz, maxDelta) {
  const dx = tx - vx, dz = tz - vz;
  const d = Math.hypot(dx, dz);
  if (d <= maxDelta || d === 0) return [tx, tz];
  return [vx + (dx / d) * maxDelta, vz + (dz / d) * maxDelta];
}

export default function LocalPlayer({ map, spawn, profile, controlsEnabled }) {
  const body = useRef();
  const { world, rapier } = useRapier();
  const camera = useThree((s) => s.camera);
  const anim = useRef({ anim: 'idle', speed: 0 });
  const yawGroup = useRef();
  const S = useRef({
    mode: 'normal', timer: 0, coyote: 0, jumpLock: 0, grounded: false, wasGrounded: false, airTime: 0,
    diveUsed: false, hitCooldown: 0, pendingBounce: 0, pendingKnock: null, expX: 0, expZ: 0, hasExp: false,
    yaw: map.mode === 'race' ? Math.PI : 0, groundY: spawn[1], fallSfx: false, sentTiles: new Set(), lastVy: 0, qualified: false, dead: false,
    camTarget: new THREE.Vector3(...spawn), camDist: 7.5, fov: 62, snap: true,
  });

  useEffect(() => {
    G.local.alive = true;
    G.local.pos.set(...spawn);
    G.cam.yaw = map.mode === 'race' ? 0 : Math.atan2(spawn[0], spawn[2]);
    G.cam.pitch = 0.32;
    S.current.snap = true;
    const offQ = on('qualified', () => {
      S.current.qualified = true;
      emit('fx', { type: 'confetti', pos: [G.local.pos.x, G.local.pos.y + 1, G.local.pos.z], count: 120 });
    });
    return offQ;
  }, [map, spawn]);

  const respawn = () => {
    const st = useStore.getState();
    const qualified = S.current.qualified || !!st.match?.qualified?.[st.myId];
    const base = respawnPoint(map, { cp: st.myCp, spawn, qualified });
    sendRespawn();
    const p = { x: base[0] + (Math.random() - 0.5) * 5, y: base[1] + 0.3, z: base[2] + (Math.random() - 0.5) * 1.5 };
    body.current.setTranslation(p, true);
    body.current.setLinvel({ x: 0, y: 0, z: 0 }, true);
    Object.assign(S.current, { mode: 'normal', timer: 0, hasExp: false, fallSfx: false, airTime: 0, snap: true, yaw: Math.PI });
    G.cam.yaw = 0;
    emit('respawned');
    emit('fx', { type: 'sparkle', pos: [p.x, p.y, p.z], color: '#ffffff', count: 24 });
    sfx('respawn');
  };

  const onCollision = (e) => {
    const s = S.current;
    const ud = e.other.rigidBody?.userData;
    if (!ud || !body.current) return;
    const p = body.current.translation();
    if (ud.bumper) {
      s.pendingBounce = ud.bumper;
      emit('bumper', ud.o.id);
      emit('fx', { type: 'sparkle', pos: [p.x, p.y, p.z], color: '#ffd21f' });
      sfx('boing');
      return;
    }
    if (s.hitCooldown > 0) return;
    if (ud.o?.hazard) {
      _pt.set(p.x, p.y + 0.9, p.z);
      pointVelocity(ud.o, _pt, G.simT, _pv);
      let dx = _pv.x, dz = _pv.z;
      let sp = Math.hypot(dx, dz);
      if (sp < 2.5) {
        const st = stateAt(ud.o, G.simT);
        dx = p.x - st.p[0]; dz = p.z - st.p[2];
        const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l; sp = 9;
      } else { dx /= sp; dz /= sp; }
      const power = THREE.MathUtils.clamp(sp * 1.3, 9, 17);
      s.pendingKnock = { x: dx * power, z: dz * power, y: 5 + Math.min(4, sp * 0.15) };
    } else if (ud.remote) {
      const r = G.remote.get(ud.remote);
      if (r && r.vel && Math.hypot(r.vel.x, r.vel.z) > 9.5) {
        const l = Math.hypot(r.vel.x, r.vel.z);
        s.pendingKnock = { x: (r.vel.x / l) * 9, z: (r.vel.z / l) * 9, y: 4 };
      } else sfx('bump');
    }
  };

  const groundCheck = () => {
    const rb = body.current;
    const p = rb.translation();
    let best = null;
    const offs = [[0, 0], [0.3, 0], [-0.3, 0], [0, 0.3], [0, -0.3]];
    for (const [ox, oz] of offs) {
      const ray = new rapier.Ray({ x: p.x + ox, y: p.y + 0.5, z: p.z + oz }, { x: 0, y: -1, z: 0 });
      const hit = world.castRayAndGetNormal(ray, 0.85, true, rapier.QueryFilterFlags.EXCLUDE_SENSORS, undefined, undefined, rb);
      if (hit) {
        const toi = hit.timeOfImpact ?? hit.toi;
        if (!best || toi < best.toi) best = { toi, normal: hit.normal, collider: hit.collider, x: p.x + ox, z: p.z + oz };
      }
    }
    return best;
  };

  // registered so the world can run it in order: clock → kinematics → player
  useEffect(() => {
    G.localStep = (dt) => {
      const rb = body.current;
      if (!rb) return;
      const s = S.current;
      if (G.local.correction) {
        const c = G.local.correction; G.local.correction = null;
        rb.setTranslation({ x: c[0], y: c[1], z: c[2] }, true);
        rb.setLinvel({ x: 0, y: 0, z: 0 }, true);
        s.hasExp = false;
      }
      if (s.dead) return;
      const p = rb.translation();
      const v = rb.linvel();
      const st = useStore.getState();

      // fell off the world
      if (p.y < map.killY) {
        if (map.mode === 'race') respawn();
        else {
          s.dead = true; G.local.alive = false;
          sendFell();
          rb.setTranslation({ x: 0, y: -500, z: 0 }, true);
          rb.setLinvel({ x: 0, y: 0, z: 0 }, true);
          rb.setGravityScale(0, true);
          sfx('eliminated');
        }
        return;
      }
      if (!s.fallSfx && p.y < s.groundY - 9 && v.y < -12) { s.fallSfx = true; sfx('fall'); }

      s.timer -= dt; s.jumpLock -= dt; s.hitCooldown -= dt; s.coyote -= dt;

      // ---- ground probe ----
      const g = groundCheck();
      let platV = ZERO, n = null, groundUd = null;
      if (g) {
        n = g.normal;
        const parent = g.collider.parent();
        groundUd = parent?.userData;
        const o = groundUd?.o;
        if (o && (G.kin.has(o.id))) {
          _pt.set(g.x, p.y + 0.5 - g.toi, g.z);
          platV = pointVelocity(o, _pt, G.simT - dt, _pv);
        }
      }
      const gDist = g ? g.toi - 0.5 : 99;
      const grounded = !!g && gDist < 0.2 && n.y > 0.55 && s.jumpLock <= 0 && (v.y - platV.y) < 3.5;
      if (grounded) {
        if (!s.wasGrounded && s.airTime > 0.18) {
          if (s.lastVy < -5) { sfx('land'); emit('fx', { type: 'dust', pos: [p.x, p.y, p.z], count: Math.min(16, 6 + Math.round(-s.lastVy / 2)) }); }
        }
        s.coyote = 0.12; s.airTime = 0; s.diveUsed = false; s.groundY = p.y; s.fallSfx = false;
        if (groundUd?.tileId !== undefined && !s.sentTiles.has(groundUd.tileId) && !G.tiles[groundUd.tileId] && roundTime() > 0) {
          s.sentTiles.add(groundUd.tileId); sendTile(groundUd.tileId); sfx('crack');
        }
      } else s.airTime += dt;
      s.wasGrounded = grounded;
      s.grounded = grounded;
      const slippery = grounded && groundUd?.o?.slippery;

      let vx = v.x, vy = v.y, vz = v.z;

      // ---- unexpected velocity change = we got smacked ----
      if (s.hasExp && s.mode === 'normal' && s.hitCooldown <= 0) {
        const dx = vx - s.expX, dz = vz - s.expZ;
        if (Math.hypot(vx, vz) > Math.hypot(s.expX, s.expZ) + 4 && Math.hypot(dx, dz) > 5) {
          s.pendingKnock = { x: vx + dx * 0.4, z: vz + dz * 0.4, y: 4 };
        }
      }
      if (s.pendingKnock) {
        const k = s.pendingKnock; s.pendingKnock = null;
        vx = k.x; vz = k.z; vy = Math.max(vy, k.y);
        s.mode = 'stumble'; s.timer = 0.85; s.hitCooldown = 0.45; s.jumpLock = 0.15;
        sfx('hit'); emit('fx', { type: 'hit', pos: [p.x, p.y, p.z] });
        if (st.settings.quality !== 'low') emit('shake', 0.35);
      }
      if (s.pendingBounce) {
        vy = s.pendingBounce; s.pendingBounce = 0; s.jumpLock = 0.3; s.coyote = 0;
        if (s.mode === 'slide' || s.mode === 'recover') s.mode = 'normal';
      }

      // ---- input ----
      const live = controlsEnabled() && roundTime() >= 0;
      let ix = 0, iz = 0;
      if (live) {
        const a = moveAxes();
        const cy = G.cam.yaw;
        // forward = (-sin, -cos), right = (cos, -sin)
        ix = -Math.sin(cy) * a.y + Math.cos(cy) * a.x;
        iz = -Math.cos(cy) * a.y - Math.sin(cy) * a.x;
      }
      const hasInput = Math.hypot(ix, iz) > 0.01;
      const wantJump = live && consume('jump');
      const wantDive = live && consume('dive');

      const carry = grounded ? platV : ZERO;
      let rx = vx - carry.x, rz = vz - carry.z;
      const isGround = grounded && s.jumpLock <= 0;

      switch (s.mode) {
        case 'normal': {
          const tx = ix * MAX_SPEED, tz = iz * MAX_SPEED;
          let acc = isGround ? (hasInput ? GROUND_ACCEL : GROUND_DECEL) : (hasInput ? AIR_ACCEL : AIR_DECEL);
          if (slippery) acc *= hasInput ? 0.3 : 0.08;
          // allow keeping extra momentum in the air (bumpers, knockback) unless steering against it
          if (!isGround && Math.hypot(rx, rz) > MAX_SPEED && hasInput) {
            const dot = (rx * ix + rz * iz) / Math.hypot(rx, rz);
            if (dot > 0.5) acc = 3;
          }
          [rx, rz] = moveToward(rx, rz, tx, tz, acc * dt);
          if (wantDive && !s.diveUsed) {
            let dx = hasInput ? ix : Math.sin(s.yaw), dz = hasInput ? iz : Math.cos(s.yaw);
            const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
            const sp = Math.max(DIVE_SPEED, Math.hypot(rx, rz) + 2.5);
            rx = dx * sp; rz = dz * sp;
            vy = isGround ? 5.6 : Math.max(vy * 0.25, 3.4);
            s.mode = 'dive'; s.timer = 0; s.diveUsed = true; s.jumpLock = 0.18;
            s.yaw = Math.atan2(dx, dz);
            sfx('dive');
            break;
          }
          if (wantJump && (isGround || s.coyote > 0)) {
            vy = JUMP_V + Math.max(0, carry.y);
            s.jumpLock = 0.16; s.coyote = 0;
            sfx('jump');
            emit('fx', { type: 'dust', pos: [p.x, p.y, p.z], count: 5 });
          } else if (wantJump) {
            input.jumpAt = performance.now(); // keep buffered for landing
          }
          break;
        }
        case 'dive': {
          s.timer += dt;
          if (hasInput) {
            const sp = Math.hypot(rx, rz);
            [rx, rz] = moveToward(rx, rz, ix * sp, iz * sp, 5 * dt);
          }
          if (isGround && s.timer > 0.12) { s.mode = 'slide'; s.timer = 0.42; sfx('land'); emit('fx', { type: 'dust', pos: [p.x, p.y, p.z], count: 10 }); }
          break;
        }
        case 'slide':
          [rx, rz] = moveToward(rx, rz, 0, 0, (slippery ? 4 : 17) * dt);
          if (s.timer <= 0) { s.mode = 'recover'; s.timer = 0.24; }
          break;
        case 'stumble':
          if (isGround) [rx, rz] = moveToward(rx, rz, 0, 0, 9 * dt);
          if (s.timer <= 0 && isGround) { s.mode = 'recover'; s.timer = 0.32; }
          break;
        case 'recover':
          [rx, rz] = moveToward(rx, rz, 0, 0, 40 * dt);
          if (s.timer <= 0) s.mode = 'normal';
          break;
        default: s.mode = 'normal';
      }

      // slopes: slippery surfaces pull you downhill
      if (isGround && n && n.y < 0.995 && (slippery || n.y < 0.8)) {
        const pull = 28 * (slippery ? 0.85 : 0.5) * dt;
        rx += n.x * pull; rz += n.z * pull;
      }

      vx = rx + carry.x; vz = rz + carry.z;
      if (isGround && vy <= carry.y + 0.5 && s.mode !== 'dive') {
        // glue to the surface, moving along it
        const relY = n.y > 0.2 ? -(n.x * rx + n.z * rz) / n.y : 0;
        vy = carry.y + relY - 0.5 - Math.max(0, gDist) * 8;
        rb.setGravityScale(0, true);
      } else {
        rb.setGravityScale(vy < 0 ? FALL_GRAVITY : 1, true);
      }
      rb.setLinvel({ x: vx, y: vy, z: vz }, true);
      s.expX = vx; s.expZ = vz; s.hasExp = true;
      s.lastVy = vy;

      // facing
      const relSp = Math.hypot(rx, rz);
      if (s.mode === 'normal' && hasInput) s.yaw = lerpAngle(s.yaw, Math.atan2(ix, iz), 1 - Math.exp(-TURN_RATE * dt));
      else if (s.mode === 'normal' && relSp > 1.5 && !isGround) s.yaw = lerpAngle(s.yaw, Math.atan2(rx, rz), 1 - Math.exp(-4 * dt));
      // turntables rotate you with them
      if (isGround && groundUd?.o && (groundUd.o.type === 'turntable')) s.yaw += groundUd.o.speed * dt;

      // animation state
      let a = 'idle';
      if (s.mode === 'dive') a = 'dive';
      else if (s.mode === 'slide') a = 'slide';
      else if (s.mode === 'stumble') a = 'stumble';
      else if (s.mode === 'recover') a = 'recover';
      else if (!isGround) a = vy > 0.5 ? 'jump' : s.airTime > 0.9 && vy < -14 ? 'flail' : 'fall';
      else if (relSp > 0.8) a = 'run';
      else if (s.qualified) a = 'victory';
      const res = st.results;
      if (res && a === 'idle') a = res.winners.includes(st.myId) || res.results.find((r) => r.id === st.myId)?.status === 'qualified' ? 'victory' : 'sad';
      anim.current.anim = a;
      anim.current.speed = relSp;
      G.local.anim = ANIM[a];
      G.local.yaw = s.yaw;
      G.local.pos.set(p.x, p.y, p.z);
      G.local.vel.set(vx, vy, vz);
    };
    return () => { G.localStep = null; };
  }, [map, spawn]); // eslint-disable-line react-hooks/exhaustive-deps

  // ---- camera ----
  useFrame((_, frameDt) => {
    const rb = body.current;
    const s = S.current;
    const dt = Math.min(frameDt, 0.05);
    const settings = useStore.getState().settings;
    const m = takeMouse();
    const sens = 0.0024 * settings.sensitivity;
    G.cam.yaw -= m.x * sens;
    G.cam.pitch = THREE.MathUtils.clamp(G.cam.pitch + m.y * sens * (settings.invertY ? -1 : 1), -0.35, 1.25);
    if (input.enabled) {
      if (input.keys.has('KeyQ')) G.cam.yaw += 2.4 * dt;
      if (input.keys.has('KeyE')) G.cam.yaw -= 2.4 * dt;
    }

    let target;
    const spec = !G.local.alive || useStore.getState().match?.spectator;
    if (spec || G.spectateId) {
      const ids = [...G.remote.keys()];
      if (!G.spectateId || !G.remote.has(G.spectateId)) G.spectateId = ids[0] || null;
      const r = G.spectateId && G.remote.get(G.spectateId);
      target = r?.pos ? _v3.copy(r.pos) : _v3.set(0, 4, map.mode === 'race' ? 0 : 0);
    } else if (yawGroup.current) {
      // the interpolated visual position, so the camera is perfectly smooth at any refresh rate
      target = yawGroup.current.getWorldPosition(_v3);
    } else return;
    target.y += 1.4;

    if (s.snap) { s.camTarget.copy(target); s.snap = false; }
    const kxz = 1 - Math.exp(-18 * dt), ky = 1 - Math.exp(-(target.y < s.camTarget.y - 3 ? 12 : 7) * dt);
    s.camTarget.x += (target.x - s.camTarget.x) * kxz;
    s.camTarget.z += (target.z - s.camTarget.z) * kxz;
    s.camTarget.y += (target.y - s.camTarget.y) * ky;

    const cp = Math.cos(G.cam.pitch);
    const dir = new THREE.Vector3(Math.sin(G.cam.yaw) * cp, Math.sin(G.cam.pitch), Math.cos(G.cam.yaw) * cp);
    let want = G.cam.dist;
    const ray = new rapier.Ray({ x: s.camTarget.x, y: s.camTarget.y, z: s.camTarget.z }, { x: dir.x, y: dir.y, z: dir.z });
    const hit = world.castRay(ray, want + 0.4, true, rapier.QueryFilterFlags.EXCLUDE_SENSORS, undefined, undefined, rb || undefined,
      (c) => { const ud = c.parent()?.userData; return !(ud && (ud.remote || ud.local || (ud.o && (ud.o.hazard || ud.o.type === 'tile')))); });
    if (hit) want = Math.max(1.4, (hit.timeOfImpact ?? hit.toi) - 0.4);
    s.camDist = want < s.camDist ? want : s.camDist + (want - s.camDist) * (1 - Math.exp(-3 * dt));
    camera.position.copy(s.camTarget).addScaledVector(dir, s.camDist);
    if (G.shake > 0) {
      G.shake = Math.max(0, G.shake - dt * 1.6);
      camera.position.x += (Math.random() - 0.5) * G.shake * 0.5;
      camera.position.y += (Math.random() - 0.5) * G.shake * 0.5;
    }
    camera.lookAt(s.camTarget.x, s.camTarget.y + 0.3, s.camTarget.z);
    const speed = Math.hypot(G.local.vel.x, G.local.vel.z);
    const fov = 62 + Math.min(10, Math.max(0, speed - 7) * 1.4);
    s.fov += (fov - s.fov) * (1 - Math.exp(-4 * dt));
    if (Math.abs(camera.fov - s.fov) > 0.05) { camera.fov = s.fov; camera.updateProjectionMatrix(); }
  });

  useEffect(() => on('shake', (a) => { G.shake = Math.max(G.shake || 0, a); }), []);

  // visual yaw + network send
  useFrame(() => {
    if (yawGroup.current) yawGroup.current.rotation.y = S.current.yaw;
    if (!S.current.dead) sendState(G.local.pos, S.current.yaw, G.local.anim);
  });

  const me = profile;
  return (
    <RigidBody
      ref={body} type="dynamic" colliders={false} position={spawn} enabledRotations={[false, false, false]}
      canSleep={false} ccd linearDamping={0} angularDamping={0} userData={{ local: true }} onCollisionEnter={onCollision}
    >
      <CapsuleCollider args={[HALF, RADIUS]} position={[0, HALF + RADIUS, 0]} friction={0} restitution={0} />
      <group ref={yawGroup}>
        <Character color={me.color} hat={me.hat} face={me.face} state={anim} />
      </group>
    </RigidBody>
  );
}
