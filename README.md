# Whispering Pines / The Backrooms — A Game About Picking Up 10 Things Before You Die

A browser horror game built on [Three.js](https://threejs.org/). The plot is a Nobel-worthy narrative achievement: there are **10 glowing things**. Pick them up. A tall thing wants you to not do that. It has no feet and somehow still moves faster than you. Good luck.

No build step. No `npm install`. No 4GB `node_modules` black hole. Three.js shows up from a CDN like a responsible adult, and the whole game is basically a handful of text files pretending to be a video game.

Four maps, one engine, infinite regret — each with its own stalker:

| Map | Vibe | Stalker | Where to cower | The 10 Things™ |
|-----|------|---------|----------------|----------------|
| 🌲 **Whispering Pines** | Cozy forest that turns on you the second the sun clocks out | Floating faceless wraith | Crouch in a bush like a frightened raccoon | Golden mushroom |
| 🚪 **The Backrooms** | Endless yellow rooms that smell like a 1997 dentist office | The Smiler — tall, long-armed, grinning | Crouch in a dark alcove and pray | Almond water (do not ask why) |
| 🛒 **Koperasi Desa Merah Putih** | Indonesian village co-op locked up after hours — red-and-white aisles of rice, cooking oil and green gas bottles | The night warden in a red apron | Crouch behind a stack of rice sacks | Paket sembako |
| 🍱 **Dapur MBG** | Abandoned free-nutrition catering kitchen, shut down and left to rot — stainless tray-racks and cold stockpots on a blue epoxy floor | The cook, stooped, masked, dragging a cleaver | Crouch behind a stack of steel trays | Meal tray (nampan) |

---

## How To Play (a.k.a. How To Lose)

You cannot fight the stalker. There is no sword. There is no gun. There is no "press X to win." Your entire skill tree is **run** and **hide in shrubbery**. That's the build. That's the whole build.

The hunt gets meaner the more you collect — it sees farther, circles tighter, and commits to ruining your day faster. Pass **7 collected** and it stops playing nice entirely, because nothing says "you're almost free" like the monster suddenly trying way harder.

### Controls

**Desktop (the sweaty palms experience):**

| Input | Action |
|-------|--------|
| Mouse | Look (around, in terror) |
| `W` `A` `S` `D` | Move (away, ideally) |
| `Shift` | Run — burns stamina, because you skipped cardio |
| `C` | Crouch & hide in bushes/alcoves |
| `Space` | Jump (climb low rocks, feel briefly powerful) |
| `F` | Flashlight — lights your path AND tells the monster exactly where you are. Trade-offs! |
| `E` | Collect a Thing |
| `` ` `` (backtick) | Dev mode, for cowards and developers (same thing) |

**Mobile (horror, but make it thumbs):**

- **Left half of screen** — drag to summon a joystick out of thin air (move).
- **Right half of screen** — drag to look; quick tap to grab the nearest Thing.
- **Buttons** (bottom-right): `RUN` · `CROUCH` · `LIGHT` · `JUMP` · `🍄`. Mash responsibly.

### Survival mechanics, or: why you specifically are bad at this

- **Noise** — the monster has ears. Running is basically yelling "I'M OVER HERE" (heard ~22m, through walls, behind its back, everywhere). Walking ~13m. Crouch-walking ~5.5m. Standing perfectly still and questioning your choices ~3.3m.
- **Sight** — it has a ~115° vision cone that trees and walls block. Translation: stay behind stuff and out of its face.
- **Flashlight** — dies in ~16 seconds because we believe in consequences. Recharges while off. Turning it on hands the monster +8m of extra sight range as a personal gift.
- **Stamina** — you sprint at 8.5, the chase comes at 6.4, so you *can* outrun it... until your lungs file for bankruptcy. Then you can't.
- **Hide** — crouch in a bush (forest) or dark alcove (backrooms) → you go `HIDDEN` and become temporarily uncatchable, like a kid who thinks closing their eyes makes them invisible, except here it actually works.

---

## Running It (the part with the most words and the least monster)

Separate ES modules refuse to load over `file://` because browsers have CORS trust issues. So you have to serve it over HTTP. Sorry. Take it up with 2010.

### Windows (the lazy genius method)

Double-click **`start.bat`**. It spins up a local server on `http://localhost:8000`, tries `py`, then `python`, then `npx serve` until something works, and yeets your browser open for you. Heroic little file.

### Any platform (the "I have a terminal and I'm not afraid to use it" method)

From the project folder:

```bash
python -m http.server 8000
# or
npx serve -l 8000
```

Then open `http://localhost:8000/index.html`.

### Playing on your phone (showing off to friends edition)

It's fully touch-enabled. To run it on a phone, serve it from a computer on the **same Wi-Fi** and connect across the network like it's a tiny illegal arcade:

1. Start the server on your computer (e.g. `python -m http.server 8000`).
2. Find your computer's LAN IP (`ipconfig` on Windows → IPv4, something like `192.168.1.42`).
3. On the phone's browser, open `http://192.168.1.42:8000/index.html`.

> Mobile detection is automatic — touch buttons appear, shadows get yeeted for framerate, and the forest sheds a few thousand grass blades so your phone doesn't achieve liftoff. If there's no sound, tap the screen once; browsers won't make noise until you touch them first (relatable).

---

## Project Layout (where the bodies are buried)

```
forest-game/
├── index.html        The "pick your nightmare" menu
├── menu.css          Making the menu hot
├── play.html         The game shell (HUD, overlays, touch buttons)
├── styles.css        Making the game hot
├── boot.js           Reads ?map=, dresses up the intro, loads everything
├── engine.js         The brain. The whole brain. ~1000 lines of brain.
├── maps/
│   ├── forest.js     Whispering Pines level module
│   ├── backrooms.js  The Backrooms level module
│   ├── koperasi.js   Koperasi Desa Merah Putih level module
│   └── dapur.js      Dapur MBG level module
└── models/
    ├── README.txt    How to bolt your own Blender monster on
    └── stalker.glb   (optional) your custom horror, if you're fancy
```

### Architecture (yes there's actually a design, calm down)

`engine.js` exposes `runGame(level)`. A **level module** (`forest` / `backrooms`) is just a plain object the engine eats. The engine handles everything generic; the level handles everything map-flavored. Like a taco shell and the filling, if tacos could give you a heart attack.

**Engine brings:** renderer/scene/camera, movement + collision + rock-climbing, the stalker AI (stalk → chase → search → emotional damage), the collectibles, fully synthesized audio, the day/night hook, all input (keyboard, mouse, and a complete touch rig), the HUD, and the jumpscare/win/lose screens.

**Each level brings:** `cfg` / `cfgMobile` (world size + how much stuff), `height(x,z)` terrain, `createTextures` / `setupLights` / `createGround` / `createWorld`, `updateAmbience` (drives `S.nightFactor` + lighting), and optional `startAmbient` audio. `createWorld` hands back colliders, walls, `openCells`, plus `segBlocked` (line of sight) and `findPath` (A*) so the monster can pathfind instead of hugging trees. A level can also override the **monster** (`createCreatureBody` → its own rigged procedural body + walk/alert animation) and the **collectible** (`buildCollectible` → its own glowing pickup) — that's how the co-op gets a legged night warden and parcels of sembako instead of a floating wraith and mushrooms.

That's how one ~1000-line engine runs both "peaceful woods, oh no" and "cursed IKEA forever."

### Stalker AI, briefly (it's smarter than it looks, which is upsetting)

- **stalk** — patrols a ring around you that shrinks as you collect, like a countdown timer with legs (no legs).
- **chase** — locks on when it sees *or hears* you, keeps tracking by ear when blind, eventually loses you if you're slippery.
- **search** — pokes around your last known spot, then shrugs and goes back to stalking.

Navigation is A* over a per-level grid, so it rounds corners and tree clumps instead of doing the funny "running into a wall forever" thing. We took that joy from you. You're welcome.

### Audio (no, there are no sound files)

Every sound is synthesized live with the Web Audio API. Zero audio assets. Wind, the collect *bing*, a heartbeat that speeds up as doom approaches, a growl, a scream, and a **proximity dread layer**: a detuned drone that swells when the thing gets close, random whispers, and ragged breathing for when it's basically reading over your shoulder. Math made these. Be scared of math.

---

## Tuning & Dev Mode (peek behind the curtain)

Smash `` ` `` (backtick) any time for **dev mode**: the stalker becomes visible, wanders around harmlessly like a confused mall walker, time locks to daytime, and a debug overlay snitches its state / distance / sight radius / line of sight. The dread audio still reacts to proximity so you can tune the spooky. Hit `` ` `` again to go back to suffering.

Most gameplay dials live in the `CFG` block at the top of `engine.js` — speeds, gravity, jump, enemy speeds, catch distance, flashlight drain, how long a day lasts. Per-map difficulty and object counts live in each level's `cfg` / `cfgMobile`.

### Custom stalker model

Drop a rigged `models/stalker.glb` in and it quietly replaces the built-in monster (animations named `walk` / `run` / `idle` / `scream` get picked up automatically). Full Blender → glTF instructions are in `models/README.txt`. No file? You get the default procedural wraith: a hunched, floating, legless robe-goblin with glowing eye sockets. Honestly a vibe.

---

## Tech (the boring true facts, for nerds, with love)

- **Three.js 0.160**, ES module straight from the jsDelivr CDN, plus GLTFLoader.
- Procedurally generated *everything*: terrain (value-noise fBm), textures (canvas → albedo + Sobel normal maps), the creature, and all the audio.
- No bundler, no install, no ceremony. Serve the folder, run for your life.
