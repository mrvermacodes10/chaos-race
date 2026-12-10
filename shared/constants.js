// Shared constants for CHAOS RACE (used by client and server)
export const MAX_PLAYERS = 6;
export const ROOM_CODE_LENGTH = 6;
export const ROOM_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export const SNAPSHOT_HZ = 15;
export const COUNTDOWN_MS = 4000;
export const RESULTS_AUTO_LOBBY_MS = 25000;
export const RECONNECT_GRACE_MS = 30000;
export const MAX_NAME_LENGTH = 16;
// generous speed cap used to reject teleport-style cheating (m/s)
export const MAX_PLAUSIBLE_SPEED = 45;

export const COLORS = [
  { id: 'bubblegum', hex: '#ff5fa2', name: 'Bubblegum' },
  { id: 'tangerine', hex: '#ff8a1f', name: 'Tangerine' },
  { id: 'lemon', hex: '#ffd21f', name: 'Lemon' },
  { id: 'lime', hex: '#6fdc3c', name: 'Lime' },
  { id: 'mint', hex: '#2ee6b8', name: 'Mint' },
  { id: 'sky', hex: '#36b5ff', name: 'Sky' },
  { id: 'grape', hex: '#9b5cff', name: 'Grape' },
  { id: 'cherry', hex: '#ff3b3b', name: 'Cherry' },
  { id: 'snow', hex: '#f4f1ff', name: 'Snow' },
  { id: 'cocoa', hex: '#8a5a3c', name: 'Cocoa' },
];

export const HATS = [
  { id: 'none', name: 'No Hat' },
  { id: 'antenna', name: 'Bobble Antenna' },
  { id: 'crown', name: 'Tiny Crown' },
  { id: 'party', name: 'Party Cone' },
  { id: 'propeller', name: 'Propeller Cap' },
  { id: 'halo', name: 'Halo' },
  { id: 'horns', name: 'Horns' },
];

export const FACES = [
  { id: 'happy', name: 'Happy' },
  { id: 'determined', name: 'Determined' },
  { id: 'sleepy', name: 'Sleepy' },
];

// Animation states sent over the network as small ints
export const ANIM = {
  idle: 0, run: 1, jump: 2, fall: 3, dive: 4, slide: 5, stumble: 6, recover: 7, victory: 8, sad: 9, flail: 10,
};
export const ANIM_NAMES = Object.fromEntries(Object.entries(ANIM).map(([k, v]) => [v, k]));

export function sanitizeName(name) {
  const s = String(name ?? '').replace(/[^\p{L}\p{N} _\-.]/gu, '').trim().slice(0, MAX_NAME_LENGTH);
  return s || 'Bean' + Math.floor(Math.random() * 900 + 100);
}
export function sanitizeColor(c) {
  return COLORS.some((x) => x.id === c) ? c : COLORS[Math.floor(Math.random() * COLORS.length)].id;
}
export function sanitizeHat(h) {
  return HATS.some((x) => x.id === h) ? h : 'antenna';
}
export function sanitizeFace(f) {
  return FACES.some((x) => x.id === f) ? f : 'happy';
}
