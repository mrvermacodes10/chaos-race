// Keyboard + mouse input with edge-triggered buffers for jump/dive.
export const input = {
  keys: new Set(),
  jumpAt: -1e9,
  diveAt: -1e9,
  mouseDX: 0,
  mouseDY: 0,
  locked: false,
  enabled: false,
};

const isTyping = (e) => {
  const t = e.target;
  return t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable);
};

let installed = false;
export function installInput() {
  if (installed) return;
  installed = true;
  window.addEventListener('keydown', (e) => {
    if (isTyping(e)) return;
    const k = e.code;
    if (input.enabled && ['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab'].includes(k)) e.preventDefault();
    if (!input.keys.has(k)) {
      if (k === 'Space') input.jumpAt = performance.now();
      if (k === 'ShiftLeft' || k === 'ShiftRight') input.diveAt = performance.now();
    }
    input.keys.add(k);
  });
  window.addEventListener('keyup', (e) => input.keys.delete(e.code));
  window.addEventListener('blur', () => input.keys.clear());
  window.addEventListener('mousemove', (e) => {
    if (!input.enabled) return;
    if (input.locked || (e.buttons & 2) || (e.buttons & 1 && !input.locked)) {
      input.mouseDX += e.movementX || 0;
      input.mouseDY += e.movementY || 0;
    }
  });
  document.addEventListener('pointerlockchange', () => {
    input.locked = !!document.pointerLockElement;
  });
  window.addEventListener('contextmenu', (e) => { if (input.enabled) e.preventDefault(); });
}

export function moveAxes() {
  const k = input.keys;
  let x = 0, y = 0;
  if (k.has('KeyW') || k.has('ArrowUp')) y += 1;
  if (k.has('KeyS') || k.has('ArrowDown')) y -= 1;
  if (k.has('KeyD') || k.has('ArrowRight')) x += 1;
  if (k.has('KeyA') || k.has('ArrowLeft')) x -= 1;
  const l = Math.hypot(x, y);
  return l > 1 ? { x: x / l, y: y / l } : { x, y };
}

export function consume(which, windowMs = 130) {
  const key = which === 'jump' ? 'jumpAt' : 'diveAt';
  if (performance.now() - input[key] <= windowMs) { input[key] = -1e9; return true; }
  return false;
}

export function takeMouse() {
  const d = { x: input.mouseDX, y: input.mouseDY };
  input.mouseDX = 0; input.mouseDY = 0;
  return d;
}
