import { create } from 'zustand';
import { COLORS, HATS } from '../../../shared/constants.js';

const load = (k, d) => {
  try { const v = JSON.parse(localStorage.getItem(k)); return v ? { ...d, ...v } : d; } catch { return d; }
};
const save = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* storage unavailable */ } };

const defaultProfile = {
  name: '',
  color: COLORS[Math.floor(Math.random() * COLORS.length)].id,
  hat: HATS[1].id,
  face: 'happy',
};
const defaultSettings = { music: 0.45, sfx: 0.8, muted: false, sensitivity: 1, invertY: false, quality: 'high', showFps: false };

export const useStore = create((set, get) => ({
  screen: 'boot', // boot | menu | play | customize | howto | settings | lobby
  profile: load('cr_profile', defaultProfile),
  settings: load('cr_settings', defaultSettings),
  conn: { status: 'idle', mode: null, message: '', slow: false },
  myId: null,
  room: null,
  match: null, // { mapId, startAt, endAt, qualifyLimit, participants, qualified:{}, eliminated:{} }
  results: null,
  myCp: -1,
  paused: false,
  toasts: [],
  banner: null,

  setScreen: (screen) => set({ screen }),
  setProfile: (p) => { const profile = { ...get().profile, ...p }; save('cr_profile', profile); set({ profile }); },
  setSettings: (s) => { const settings = { ...get().settings, ...s }; save('cr_settings', settings); set({ settings }); },
  setConn: (c) => set({ conn: { ...get().conn, ...c } }),
  setPaused: (paused) => set({ paused }),
  toast: (text, kind = 'info', ms = 2600) => {
    const id = Math.random().toString(36).slice(2);
    set({ toasts: [...get().toasts, { id, text, kind }] });
    setTimeout(() => set({ toasts: get().toasts.filter((t) => t.id !== id) }), ms);
  },
  showBanner: (text, kind = 'good', ms = 2200) => {
    const id = Math.random();
    set({ banner: { id, text, kind } });
    setTimeout(() => { if (get().banner?.id === id) set({ banner: null }); }, ms);
  },
}));
