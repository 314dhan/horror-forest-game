# Whispering Pines / The Backrooms — Horror Collectathon

A browser horror game built on [Three.js](https://threejs.org/). Gather **10 glowing collectibles** across a procedural world while a stalker hunts you. Survive the night, escape the maze. No build step, no dependencies to install — Three.js loads from a CDN.

Two maps share one engine:

| Map | Theme | Hide spot | Light cycle | Collectible |
|-----|-------|-----------|-------------|-------------|
| 🌲 **Whispering Pines** | Open forest, real terrain, day/night sky | Crouch in bushes | Day → night; stalker wakes at night | Golden mushroom |
| 🚪 **The Backrooms** | Enclosed yellow maze, low ceiling | Crouch in dark alcoves | Always "night" — stalker never leaves | Almond water |

---

## Play

You cannot fight the stalker. You can only **run** or **hide**. Collect all 10 to win; get caught and it's a jumpscare game-over.

The hunt escalates as you gather: it sees farther, circles tighter, and commits to a chase faster. Past **7 collected** the pressure spikes for the final stretch.

### Controls

**Desktop (mouse + keyboard):**

| Input | Action |
|-------|--------|
| Mouse | Look |
| `W` `A` `S` `D` | Move |
| `Shift` | Run (drains stamina) |
| `C` | Crouch (and hide in bushes/alcoves) |
| `Space` | Jump (climb low rocks) |
| `F` | Flashlight (drains battery; extends your sight **and** the stalker's) |
| `E` | Collect |
| `` ` `` (backtick) | Dev mode toggle |

**Mobile (touch):**

- **Left half of screen** — drag to spawn a virtual joystick (move).
- **Right half of screen** — drag to look; quick tap to collect the nearest item.
- **Buttons** (bottom-right): `RUN` · `CROUCH` · `LIGHT` · `JUMP` · `🍄 collect`.

### Survival mechanics

- **Noise** — running is loud (heard ~22m even through walls / behind the stalker), walking ~13m, crouch-walking ~5.5m, standing still ~3.3m. Crouch-walk to move silently.
- **Sight** — the stalker has a ~115° vision cone blocked by trees/walls. Stay behind cover and out of its facing.
- **Flashlight** — drains in ~16s, recharges while off. It dies at 0%. Using it adds +8m to the stalker's sight range, so it's a real risk.
- **Stamina** — running depletes it; you can't outrun the chase forever (sprint 8.5 m/s vs chase 6.4 m/s, but stamina-capped).
- **Hide** — crouch inside a bush (forest) or dark alcove (backrooms) → you become `HIDDEN` and can't be caught while there.

---

## Running it

Separate ES modules **cannot** load over `file://` (browser CORS), so the game must be served over HTTP.

### Windows (one click)

Double-click **`start.bat`**. It starts a local server on `http://localhost:8000` (tries `py`, then `python`, then `npx serve`) and opens your browser.

### Any platform (manual)

From the project folder, run any static server:

```bash
python -m http.server 8000
# or
npx serve -l 8000
```

Then open `http://localhost:8000/index.html`.

### Playing on your phone

The game is fully touch-enabled. To run it on a phone, serve it from a computer on the **same Wi-Fi** and connect over the local network:

1. Start the server on your computer (e.g. `python -m http.server 8000`).
2. Find that computer's LAN IP (`ipconfig` on Windows → IPv4, e.g. `192.168.1.42`).
3. On the phone's browser, open `http://192.168.1.42:8000/index.html`.

> Mobile detection is automatic (touch UI appears, shadows disabled, geometry counts lowered for framerate). If audio doesn't start, tap the screen once — browsers require a gesture to begin sound.

---

## Project layout

```
forest-game/
├── index.html        Map-select menu
├── menu.css          Menu styling
├── play.html         Game shell (HUD, overlays, touch UI)
├── styles.css        In-game UI styling
├── boot.js           Reads ?map=, themes the overlay, loads engine + chosen map
├── engine.js         Shared game logic (see below)
├── maps/
│   ├── forest.js     Whispering Pines level module
│   └── backrooms.js  The Backrooms level module
└── models/
    ├── README.txt    How to export a custom stalker from Blender
    └── stalker.glb   (optional) drop in to replace the procedural creature
```

### Architecture

`engine.js` exposes `runGame(level)`. A **level module** (`forest` / `backrooms`) is a plain object the engine consumes — the engine owns everything generic, the level owns everything map-specific:

**Engine provides:** renderer/scene/camera, player movement + collision + climbing, the stalker AI (stalk → chase → search), collectibles, synthesized audio, day/night driver hook, input (keyboard + mouse + full touch), HUD, jumpscare/win/lose.

**Each level supplies:** `cfg` / `cfgMobile` (world size, object counts), `height(x,z)` terrain, `createTextures` / `setupLights` / `createGround` / `createWorld`, `updateAmbience` (drives `S.nightFactor` + lighting), and optional `startAmbient` audio. `createWorld` returns colliders, walls, `openCells`, plus `segBlocked` (line-of-sight) and `findPath` (A*) so the engine can navigate.

This is how two very different games (open terrain vs. enclosed maze) share one ~1000-line engine.

### Stalker AI in brief

- **stalk** — patrols a ring around you (tightens as you collect).
- **chase** — locks on when it sees *or hears* you; tracks by ear when it can't see; gives up after losing you.
- **search** — sweeps the last known position, then returns to stalking.

Navigation uses A* over a per-level grid (so it rounds tree clusters / maze corners instead of crashing into them).

### Audio

100% synthesized via the Web Audio API — no audio files. Wind, collect chime, heartbeat (rate scales with proximity), growl, scream, plus a **proximity dread layer**: a detuned drone that swells as the stalker nears, random whispers, and ragged breathing when it's almost on you.

---

## Tuning & dev mode

Press `` ` `` (backtick) any time to toggle **dev mode**: the stalker becomes visible, wanders without hunting you, time locks to day, and a debug HUD shows its state / distance / sight radius / line-of-sight. The dread audio still responds to proximity so you can tune the sound. Press `` ` `` again to exit.

Most gameplay knobs live in the `CFG` block at the top of `engine.js` (movement speeds, gravity, jump, enemy speeds, catch distance, flashlight drain/recharge, day length). Per-map object counts and difficulty live in each level's `cfg` / `cfgMobile`.

### Custom stalker model

Drop a rigged `models/stalker.glb` and it auto-replaces the procedural creature (animations named `walk` / `run` / `idle` / `scream` are picked up automatically). See `models/README.txt` for the full Blender → glTF export pipeline. No file = the built-in procedural wraith is used.

---

## Tech

- **Three.js 0.160** (ES module from jsDelivr CDN) + GLTFLoader.
- Procedural everything: terrain (value-noise fBm), textures (canvas → albedo + Sobel normal maps), creature, audio.
- No bundler, no `npm install` — just serve the folder.
