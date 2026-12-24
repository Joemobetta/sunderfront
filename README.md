# SUNDERFRONT

SUNDERFRONT is a fast browser real-time strategy game for desktop and phone. You command one side in a 1v1 battle. Build a base, grow an economy, produce an army, and destroy the enemy Commander. If your own Commander falls, the battle is lost.

The game runs fully in the browser. It has no server-side simulation and no image or audio asset files:

- All terrain, unit, building, and icon art is drawn at runtime with Canvas 2D and PixiJS.
- All sound and music are synthesized at runtime with the Web Audio API. Music is a 96 BPM procedural loop that crossfades to a combat mood when a fight starts; it begins on the first tap, and mute, volume, and the music toggle are saved in the browser.
- Solo play runs against an AI opponent on Easy, Normal, or Hard.
- Online 1v1 runs deterministic lockstep: only player commands travel over the network, and both clients simulate the same battle from the same seed and map.
- The game has two Tael-themed maps: **Ashen Vale** (open lanes, a rich centre deposit, wide flanks) and **The Riftmere** (a broken water rift, cliff ridges, narrow chokepoints, and rich side deposits). UI text uses **Iron** (was Mass), **Ley** (was Energy) and **Craft** (was build power).
- The enemy is the **Gloam**. Each match gets one deterministic Gloam strain (**Speed / Husk**, **Range / Embereye**, **Armor / Thornback** in that intro order; Armor appears on later seeds), Hollow unit variants (Husk, Skitter, Spitter, Cantor, Brute), elite units (Blight, Mend, Drain), and the **Tide Leviathan** boss on Normal and Hard. Easy, Normal and Hard use the Bulwark, Steward and Reaver doctrines, shown on a banner at match start.
- Art and icons are the v2 code-drawn sets, now in the swappable art layer `src/art/`. Read `ART-SWAP.md` and the manifest in `src/art/index.ts` before changing any visuals. No image or audio files are used.
- Each side has 10 building types, 11 recruitable unit types, a Commander that builds and reclaims wrecks, a 60-unit army cap, radar vision, repair bays, and a match timer.

Live site: <https://sunderfront-5q2q40-preview.freebuff.site/> (Freebuff Sites preview environment on this account). The earlier <https://sunderfront-valwr0.freebuff.site/> belongs to the previous owner's account and is no longer managed by this repo.

## Run locally

Requirements: Node.js 20.19+ (or 22.12+) and npm.

```bash
npm ci          # install exact dependencies from package-lock.json
npm run dev     # start Vite on http://localhost:3000 (host 0.0.0.0)
npm run build   # typecheck, then build the static site into dist/
npm run preview # serve the built dist/ on http://localhost:4173
```

Other checks:

```bash
npm run typecheck   # tsc --noEmit
```

There is no automated test suite checked in yet. `npm run typecheck` and `npm run build` are the current repeatable checks. For a manual smoke test, run `npm run dev` and check:

1. Solo on Ashen Vale and The Riftmere: pick a map from the briefing, start, place an Iron Extractor and a Land Factory, queue a unit, and confirm the timer, `ARMY n/60` counter, tooltip strip, and sound panel work.
2. Phone layout at 390x844 in browser device mode: the briefing Start button is visible, the top bar fits, tapping selects a unit, and the BOX / CMD / minimap controls work.
3. Online: open the site in two browser windows (one desktop, one phone size), create a room as host, pick The Riftmere, join with the invite link, ready both sides, start, and confirm both clients show the same map, seed, and unit positions.

Controls:

- Desktop: left-click selects, right-click gives move / attack / reclaim / rally orders, WASD or arrow keys pan, mouse wheel zooms, and card buttons show their hotkeys. Left-click drag draws a selection box.
- Phone: tap selects or gives an order, drag pans, pinch zooms, the BOX button toggles box-select mode, CMD centers the camera on your Commander, and tapping the minimap moves the camera.

## Deploy

The game uses two separate deployments: a static site for the client and a Cloudflare Worker for online rooms.

### 1. Static site

`npm run build` writes the client to `dist/`. You can serve `dist/` from any static host; Vite uses a relative base (`./`), so it works from a subfolder too.

The current live site is hosted on Freebuff Sites at <https://sunderfront-5q2q40-preview.freebuff.site/> (site `sunderfront`, preview environment; the production environment URL is <https://sunderfront-5q2q40.freebuff.site>). The earlier `sunderfront-valwr0` site belongs to the previous owner's account. The repo contains the Freebuff Sites files:

- `sites.manifest.json` — deploy manifest. It points at `worker/index.js` as the entrypoint and `dist` as the assets directory with SPA fallback. `worker/index.js` is only a small static asset handler (`env.ASSETS.fetch`); it is not the room server.
- `site.json` — Freebuff Sites metadata (`siteId: 043626b4-687e-4863-af04-f83cef5833d9`). Keep this ID in the workspace/project; do not put secrets in it.

To deploy elsewhere, upload the contents of `dist/` to your static host. To deploy through Freebuff Sites, run `npm run build` first, then deploy the project with its manifest.

### 2. Online room server (Cloudflare Worker)

The room server source is `worker/mp/room-worker.mjs`. It runs as Cloudflare Worker `sunderfront-mp` with one Durable Object (`MatchRoom`) per room code.

| Setting | Value |
| --- | --- |
| Cloudflare account ID | `7f1a9995c01f690e0a9b6cc285ee0418` |
| Zone | `joemobetta.com` (zone ID `b6f24b16175298092a4512dc17ce64d6`) |
| Worker name | `sunderfront-mp` |
| Public hostname | `mp.joemobetta.com` (custom domain route) |
| WebSocket endpoint | `wss://mp.joemobetta.com/ws` |
| Durable Object binding | `ROOMS` → class `MatchRoom` (namespace `3ee1625874344a74a9f458e0d401eb2c`) |
| Storage / migration | SQLite-backed Durable Object, migration tag `v1` |
| Compatibility date | `2026-12-23` |

Deploy the room server with Wrangler from the repo root:

```bash
npx wrangler login    # or set CLOUDFLARE_API_TOKEN in your environment; never commit it
npx wrangler deploy -c worker/mp/wrangler.toml
```

The Wrangler config is `worker/mp/wrangler.toml`. It holds the account ID, custom domain route, Durable Object binding, and migration. It holds no API token or secret.

Useful endpoints:

- `GET https://mp.joemobetta.com/health` — health check, returns `{"ok":true,"service":"sunderfront-mp","rooms":true}`.
- `GET https://mp.joemobetta.com/api/room?code=CODE` — room info (exists, phase, seats).
- `wss://mp.joemobetta.com/ws?room=CODE&token=TOKEN&name=NAME` — WebSocket room connection. The host adds `create=1&map=<map-id>` when creating a room.

The client URL is the constant `MP_WS_URL` in `src/net/protocol.ts`. If you deploy the Worker under a different hostname, change that constant and rebuild the static site.

You can test the Worker locally with `npx wrangler dev -c worker/mp/wrangler.toml`, but the client still points at the live Worker URL unless you change `MP_WS_URL` for local development.

The Worker only relays and validates room messages, stores the command log for reconnect replay, and enforces lobby, leave, and 30-second reconnect grace rules. It never runs the game simulation. Both clients simulate the match from the seed and map ID sent by the room; the host selects the map in the lobby.

## Project layout

### Root files

| File | Purpose |
| --- | --- |
| `index.html` | Page shell: PixiJS stage, top bar (resources, timer, army count, enemy Commander health, sound, help, pause), online status bar, toasts, tooltip strip, placement banner, touch controls, bottom deck with minimap, and overlay root. Loads `/src/main.ts`. |
| `package.json` | Scripts (`dev`, `build`, `typecheck`, `preview`) and dependencies (`pixi.js`; dev: `typescript`, `vite`). |
| `package-lock.json` | Exact dependency lockfile used by `npm ci`. |
| `vite.config.ts` | Vite config: relative base `./`, ES2022 build target, dev server on port 3000. |
| `tsconfig.json` | Strict TypeScript config (ES2022, DOM, bundler resolution, no emit). |
| `sites.manifest.json` | Freebuff Sites deploy manifest for the static site (`dist` assets served by `worker/index.js`). |
| `site.json` | Freebuff Sites site ID and name. |
| `.gitignore` | Ignores `node_modules`, `dist`, `.vite`, logs, and `.wrangler`. |
| `README.md` | This handoff document. |
| `worker/index.js` | Static asset fetch handler used by Freebuff Sites (`env.ASSETS.fetch`). Not used by the room server. |
| `worker/mp/room-worker.mjs` | Cloudflare Worker and `MatchRoom` Durable Object: online room protocol, seat/ready/start, host map choice, command validation and relay, reconnect log, 30s grace, claim win, `/health` and `/api/room`. |
| `worker/mp/wrangler.toml` | Wrangler config for the room server: account, custom domain, Durable Object binding, SQLite migration. |

### Every file under `src/`

| File | Purpose |
| --- | --- |
| `src/main.ts` | Entry point. Imports the global stylesheet, creates `App`, starts it, and shows a startup error card if the browser cannot start. |
| `src/app.ts` | Main application controller. Owns game mode (briefing, playing, paused, ended), keyboard/mouse/touch gestures, camera input, selection, building placement, card/deck actions, HUD wiring, AI ticking, sound event dispatch, win/lose flow, and the full online lifecycle (create/join room, lobby, map pick, lockstep start, reconnect, claim win, leave, results). |
| `src/style.css` | All HUD and overlay styling, including desktop and phone layouts, touch controls, sound panel, map picker, tooltip strip, attack alert, toasts, and result screens. |
| `src/audio/sound.ts` | `SoundManager`: code-only Web Audio synthesizer. Unlocks on the first tap/click/key, plays a distinct fire sound per unit and armed building, plus build placed, build complete, unit ready, reclaim, under attack, victory, and defeat sounds. Applies mute and volume (saved in `localStorage`) and rate-limits starts to avoid floods. |
| `src/game/types.ts` | Shared game types: teams, difficulty, map IDs, building and unit kinds, definitions, orders, unit/building/blueprint/wreck/projectile entities, resource nodes, obstacles, map data, player state, placement result, and simulation events. |
| `src/game/defs.ts` | Game balance data: team/resource colors, difficulty labels, build and unit tabs, Commander stats, all 11 unit definitions, all 10 building definitions, turret/point-defense/repair/reclaim stats, economy constants (including the 60-unit army cap), and cost/rate formatters. |
| `src/game/map.ts` | Map IDs, names, descriptions, and `createMapData()` for **Ashfall Basin** and **Rift Narrows**. Defines 180-degree symmetric resource nodes (mass deposits and energy vents) and obstacles (rocks, cliffs, water). |
| `src/game/sim.ts` | Deterministic battle simulation. Handles seeding, map setup, income and storage, construction and factory queues, ground navigation (50 px grid A* with line-of-sight smoothing), movement, combat, projectiles, splash, wreck creation and reclaim, radar vision and fog checks, unit cap, events, and Commander-death win condition. |
| `src/game/ai.ts` | Enemy AI: `AI_PLANS` for Easy, Normal, and Hard, and `AIController` for base layout, economy growth, production, defenses, attack waves, wave mix caps, elite promotion, doctrine retreat, and emergency defense. |
| `src/game/commands.ts` | The `GameCommand` union (place, cancel build, queue, cancel unit, move, attack, stop, reclaim, rally) and `applyCommand()`. Used by both local input and online lockstep so both clients apply the same commands. |
| `src/net/protocol.ts` | Online constants (`MP_WS_URL`, tick rate 20 Hz, grace period 30 s), server/client message types, room view and lobby types, room code and token generation, invite link helpers, URL room handling, and session/local name storage. |
| `src/net/lockstep.ts` | Fixed-step deterministic lockstep runner. Buffers local and remote commands per tick, runs tick N only when both seats sent input, replays a server command log on reconnect, emits simulation events per tick, and reports local match finish. |
| `src/net/roomClient.ts` | WebSocket transport for a room. Handles connect, ready gating, ping, automatic reconnect with backoff, fatal close codes, deliberate leave, and close. |
| `src/render/camera.ts` | Camera with pan, zoom, clamping to the playable area between HUD insets, and screen-to-world / world-to-screen transforms. |
| `src/render/textures.ts` | Procedural Canvas 2D texture generator for PixiJS: terrain for each map, iron deposits, rich deposits, ley vents, shadows, and every unit and building sprite. No image files are used. |
| `src/render/art.ts` | v2 code-drawn art set: sprites, buildings, terrain pieces and effects used by the renderer. |
| `src/render/strain-art.ts` | v3 Gloam strain art: tells for Husk, Embereye, Thornback, Hollow variants, and elites. |
| `src/render/terrain.ts` | Tael terrain painter for Ashen Vale and The Riftmere. |
| `src/render/renderer.ts` | PixiJS scene renderer: terrain, node and entity sprites, turret aiming, shadows, health bars (only when damaged or in combat), hit flashes, muzzle flashes, tracers, explosions, wrecks, placement ghost and range rings, selection markers, and the minimap canvas with alert pings and objective markers. |
| `src/ui/hud.ts` | DOM HUD and overlays: solo briefing with map picker and difficulty, online home/lobby/join screens, lobby map picker (host only), pause/help, deck cards and tabs, selection panel, minimap, tooltip strip, under-attack alert chip, sound panel, and victory/defeat/online result screens. |
| `src/ui/icons.ts` | Inline SVG icon set (units, buildings, resources, actions, controls) and the SUNDERFRONT brand mark. No image files are used. |

## Current state

- Both maps are playable in solo and online 1v1. The host picks the map in the online home screen and lobby; the guest sees the host's choice and cannot change it. Both clients start from the same seed, map ID, and tick.
- Solo includes three AI difficulty levels, building placement with snapping and ghost preview, factory queues and rally points, 11 unit types across Assault / Heavy / Siege tabs, radar vision, repair, wreck reclaim, unit cap, timer, tooltip strip, victory/defeat flow, and Play Again.
- Online includes room codes and invite links, lobby ready/start, automatic reconnect, 30-second disconnect grace, claim win when the opponent leaves or stays disconnected, and a final result screen. No account or login is needed.
- Code-only sound has per-unit fire sounds, event sounds, a 96 BPM procedural music loop with a combat crossfade, voice cap, flood limiting, mute, volume, and a music toggle.
- Tested in this pass: TypeScript typecheck and production build; a 37-check browser suite on desktop 1440x900 and phone emulation 390x844 (solo Easy/Normal/Hard start and play, zero console errors, phone HUD, no scroll, music unlock and music toggle, BOX/CMD, deck size, Gloam banner, online room create, join, ready, start and lockstep sync); and a scripted "newcomer" 6-unit-push player against the AI.
- Tested so far: TypeScript typecheck and production build; solo on desktop (1440x900) and Chromium phone emulation (390x844); online host (desktop) + guest (phone emulation) flows on the local build and the live site, including map switching, command/move sync, factory build, unit spawn, claim win, and guest reload/reconnect. Test runs showed zero page errors.
- No generated image or audio files are in the project, and no secrets are in the repo.

## Known gaps

- **AI difficulty is tuned against scripted players only.** With the v2 Gloam rules the 6-unit-push script beats Normal at the solo seed on both maps (Ashen Vale / Husk 188 s, The Riftmere / Embereye 188 s) and beats Easy on 4 of 6 seeds. The script still loses Normal on Armor (Thornback) seeds and on Riftmere later seeds, and loses Hard. No human has played a full set of matches yet.
- **Area 3 scope only.** Not included: Area 4 (T2/T3, standing stones, helper autonomy), the 9 missions, and Survival. Bulwark's "walls" are only its extra turrets.
- **Music and new sounds were not heard by a human.** They were checked by Web Audio state and debug counters only.
- **No real-phone test yet.** Phone layout and touch controls were tested only in Chromium phone emulation at 390x844, not on a physical phone or real mobile browser. Check notches/safe areas, touch feel, performance, and audio unlock on real devices.
- **Sound has not been heard by a human yet.** Sound was checked through Web Audio state and debug counters (unlock, play counts, mute, volume, rate limit, master gain), not by listening. In this pass the default volume was lowered to 60%, a 6.5 kHz low-pass and a soft compressor were added to the master chain, and the harshest square/saw layers were softened. Mix balance still needs a human ear.
- **Online was tested only with local bots and one desktop/phone flow.** There has been no long human-vs-human session over a real network. Test latency, packet loss, longer matches, reconnects, and both players on phones.
- **No automated test suite is checked in.** The earlier tests were temporary scripts and are not part of this repo. Adding repeatable unit tests for the simulation (`src/game/sim.ts`), map validation, and protocol would help the next maintainer.
- **Balance after the last changes is only lightly tested.** The new units (Gnat Swarm, Lancer Missile Rig, Titan Mortar) and Rift Narrows navigation were checked with scripted encounters and path tests, not with extensive human play.
- **Hard-coded service URLs.** `MP_WS_URL` in `src/net/protocol.ts` points at `wss://mp.joemobetta.com/ws`, and `worker/index.js` / `sites.manifest.json` are tied to Freebuff Sites. Update these if the game moves to another host.
