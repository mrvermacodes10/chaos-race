# CHAOS RACE

A colourful 3D online obstacle-course party game for up to **6 players per private lobby**, playable in the browser.
Original characters ("jellybeans"), courses, procedurally painted textures and synthesised audio. No paid assets or services.

**Stack:** React + Vite, Three.js / React Three Fiber / Drei, Rapier physics, Node.js + Express + Socket.IO.

## Features
- Bean character with procedural run / jump / dive / slide / stumble / recover / victory / sad animations, 10 colours, 7 hats, 3 faces
- Momentum-based movement, coyote time + jump buffering, diving, knockback from hazards and diving players, moving-platform carry, slippery tilting platforms
- Third-person orbit camera with collision avoidance (mouse, or Q/E)
- 4 courses: **Sky Scramble** (race), **Spin Cycle** (race), **Tilted Towers** (race), **Last Tiles** (survival)
- Private rooms with 6-character codes and invite links, 6-player cap, ready-up, host controls (course + qualification spots), host hand-over, reconnect with the same tab
- Server-authoritative rounds: speed/teleport validation, server-side checkpoint and finish detection, tile drops, eliminations, results, rematch
- Obstacles are deterministic functions of the shared server clock, so they stay in sync without network traffic
- Offline **Practice** mode runs the same room logic in the browser
- Synthesised SFX + music with volume / mute, graphics quality setting

## Controls
| Key | Action |
|---|---|
| W A S D | Move (camera-relative) |
| Space | Jump |
| Shift | Dive |
| Mouse (click to capture) / Q E | Camera |
| Esc | Pause |
| Tab | Switch player while spectating |

## Run locally
Requires Node 20+.
```bash
npm --prefix server install
npm --prefix client install
npm run dev:server        # multiplayer server on :3001
npm run dev:client        # Vite on :5173 (proxies /socket.io to :3001)
```
Open http://localhost:5173. To test multiplayer locally, open a second browser window (or a private window) and join with the room code. Other devices on your network can use `http://<your-LAN-IP>:5173`.

Production-style local run (one process, like Render):
```bash
npm run build && npm start   # http://localhost:3001
```

## Deploy for free (Render)
One free Render web service hosts both the client and the Socket.IO server, so there are no CORS or WebSocket URL settings to get wrong.
1. Push this repo to GitHub.
2. In Render: **New → Blueprint**, pick the repo. Render reads `render.yaml` (plan: free). Click **Apply**.
3. Wait for the build (~2–4 min), then open `https://<service-name>.onrender.com`.

**Free tier limits (Render):** the service sleeps after 15 minutes without traffic and takes about a minute to wake on the next visit (the game shows a "waking up" message; Practice works offline meanwhile). 750 free instance hours per month per workspace. Rooms live in memory, so a restart or redeploy ends open rooms.

### Optional: frontend on Cloudflare Pages
Build command `npm --prefix client install && npm --prefix client run build`, output dir `client/dist`, env var `VITE_SERVER_URL=https://<your-render-service>.onrender.com`. Then set `CLIENT_ORIGINS=https://<your-pages-site>.pages.dev` on the Render service.

## Environment variables
| Variable | Where | Purpose |
|---|---|---|
| `PORT` | server | Port (Render sets this) |
| `CLIENT_ORIGINS` | server | Extra allowed origins, comma-separated. Empty = allow any (same-origin deploy) |
| `VITE_SERVER_URL` | client build | Server URL when the client is hosted elsewhere. Default: same origin |

## Project layout
```
shared/   constants, map definitions + deterministic obstacle kinematics, Room (lobby/match rules)
server/   Express + Socket.IO host for rooms
client/   React app: game/ (3D scene, player controller, character), ui/ (menus, lobby, HUD), lib/ (net, audio, input)
```
