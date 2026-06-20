import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

// ============================================================
// ENGINE — shared game logic. A `level` module supplies the map.
// Run with:  runGame(forestLevel)  /  runGame(backroomsLevel)
// ============================================================
export function runGame(level) {

// ============================================================
// CONFIG — shared defaults; the level supplies WORLD_SIZE, counts, etc.
// ============================================================
const CFG = Object.assign({
  MUSHROOM_TOTAL: 10,
  DUST_COUNT: 220,
  EYE_HEIGHT: 1.7,
  CROUCH_HEIGHT: 0.95,
  WALK_SPEED: 4.2,
  RUN_SPEED: 8.5,
  CROUCH_SPEED: 2.0,
  JUMP_SPEED: 5.2,
  GRAVITY: 15,
  COLLECT_RADIUS: 3.2,
  DAY_LENGTH: 240,
  ENEMY_SPEED_STALK: 3.2,
  ENEMY_SPEED_CHASE: 6.4,
  CATCH_DISTANCE: 1.7,
  FLASHLIGHT_DRAIN: 6,      // battery %/s while on (~16s from full)
  FLASHLIGHT_RECHARGE: 2.2, // battery %/s regained while off
  ENABLE_SSAO: false,
  // --- custom stalker model (export from Blender as glTF) ---
  STALKER_MODEL: 'models/stalker.glb',
  STALKER_SCALE: 1.0,
  STALKER_YAW: 0,
}, level.cfg);

// ============================================================
// MOBILE — detect touch devices, scale down scene for performance
// ============================================================
const IS_MOBILE = matchMedia('(pointer: coarse)').matches || /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent);
if (IS_MOBILE && level.cfgMobile) Object.assign(CFG, level.cfgMobile);

// ============================================================
// STATE — single mutable bag shared across systems
// ============================================================
const S = {
  player: new THREE.Vector3(0, 0, 20),
  yaw: 0, pitch: 0,
  keys: {},
  locked: false, gameOver: false, won: false,
  crouching: false, isHidden: false, flashlightOn: false,
  vy: 0, onGround: true,
  stamina: 100, exhausted: false,
  battery: 100,
  playerNoise: 0,
  collected: 0,
  timeOfDay: 0.40, nightFactor: 0, wasNight: false,
  bobPhase: 0,
  devMode: false,
  touchMove: { x: 0, y: 0 }, touchRun: false, jumpQueued: false,   // virtual joystick + run/jump buttons
};

// ============================================================
// NOISE + TERRAIN — deterministic value-noise fBm
// ============================================================
const Noise = (() => {
  const hash = (x, y) => {
    const h = Math.sin(x * 127.1 + y * 311.7 + 7.31 * 74.7) * 43758.5453;
    return h - Math.floor(h);
  };
  function valueNoise(x, y) {
    const xi = Math.floor(x), yi = Math.floor(y);
    const xf = x - xi, yf = y - yi;
    const u = xf * xf * (3 - 2 * xf);
    const v = yf * yf * (3 - 2 * yf);
    const a = hash(xi, yi), b = hash(xi + 1, yi);
    const c = hash(xi, yi + 1), d = hash(xi + 1, yi + 1);
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
  }
  function fbm(x, y, octaves = 4) {
    let total = 0, amp = 1, freq = 1, max = 0;
    for (let i = 0; i < octaves; i++) {
      total += valueNoise(x * freq, y * freq) * amp;
      max += amp; amp *= 0.5; freq *= 2.1;
    }
    return total / max;
  }
  function height(x, z) {
    return level.height ? level.height(x, z, { fbm, hash }) : 0;   // map decides terrain (flat = 0)
  }
  function spot(minR = 4, maxR = CFG.WORLD_SIZE * 0.48) {
    const a = Math.random() * Math.PI * 2;
    const r = minR + Math.pow(Math.random(), 0.7) * (maxR - minR);
    const x = Math.cos(a) * r, z = Math.sin(a) * r;
    return new THREE.Vector3(x, height(x, z), z);
  }
  return { hash, fbm, height, spot };
})();

const dummy = new THREE.Object3D();

// ============================================================
// TEXTURES — procedural albedo + derived normal maps
// ============================================================
function makeCanvas(size, draw) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  draw(c.getContext('2d'), size);
  return c;
}
function albedoTex(canvas, repeat = 1) {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeat, repeat);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}
// Build a tangent-space normal map from a grayscale height canvas (Sobel).
function normalTex(heightCanvas, repeat = 1, strength = 2.2) {
  const s = heightCanvas.width;
  const sctx = heightCanvas.getContext('2d');
  const src = sctx.getImageData(0, 0, s, s).data;
  const out = sctx.createImageData(s, s);
  const o = out.data;
  const at = (x, y) => src[(((y + s) % s) * s + ((x + s) % s)) * 4];
  for (let y = 0; y < s; y++) {
    for (let x = 0; x < s; x++) {
      const nx = (at(x - 1, y) - at(x + 1, y)) / 255 * strength;
      const ny = (at(x, y - 1) - at(x, y + 1)) / 255 * strength;
      const nz = 1;
      const len = Math.hypot(nx, ny, nz) || 1;
      const p = (y * s + x) * 4;
      o[p]     = (nx / len * 0.5 + 0.5) * 255;
      o[p + 1] = (ny / len * 0.5 + 0.5) * 255;
      o[p + 2] = (nz / len * 0.5 + 0.5) * 255;
      o[p + 3] = 255;
    }
  }
  const c = document.createElement('canvas');
  c.width = c.height = s;
  c.getContext('2d').putImageData(out, 0, 0);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeat, repeat);
  tex.colorSpace = THREE.NoColorSpace;
  tex.anisotropy = 8;
  return tex;
}

const texHelpers = { makeCanvas, albedoTex, normalTex };

// ============================================================
// RENDERER / SCENE / CAMERA
// ============================================================
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setSize(innerWidth, innerHeight);
renderer.setPixelRatio(Math.min(devicePixelRatio, IS_MOBILE ? 1.0 : 1.5));
renderer.shadowMap.enabled = !!level.shadows && !IS_MOBILE;   // shadow passes are too costly on phones
if (renderer.shadowMap.enabled) renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.0;
renderer.outputColorSpace = THREE.SRGBColorSpace;
document.body.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.fog = new THREE.FogExp2(level.fog.color, level.fog.density);
scene.background = new THREE.Color(level.background);

const camera = new THREE.PerspectiveCamera(70, innerWidth / innerHeight, 0.1, 600);

const flashlight = new THREE.SpotLight(0xfff4d8, 0, 45, 0.42, 0.45, 1.4);
scene.add(flashlight, flashlight.target);

// ============================================================
// MAP — the level module builds its own textures, lights, ground, world.
// `lvl` collects whatever it wants the per-frame ambience hook to reach.
// ============================================================
const ctx = { THREE, GLTFLoader, scene, renderer, camera, S, CFG, Noise, dummy, IS_MOBILE, flashlight, tex: texHelpers, lvl: {} };
const TEX = level.createTextures(ctx); ctx.TEX = TEX;
level.setupLights(ctx);
level.createGround(ctx);
const world = level.createWorld(ctx);


// ============================================================
// MUSHROOMS — collectibles with beacon beams
// ============================================================
// default collectible: the glowing golden mushroom (forest / backrooms).
// A level may override via level.buildCollectible({ THREE, beamGeo, i }) → { group, pulse(t, nightFactor) }.
function defaultCollectible({ THREE, beamGeo }) {
  const g = new THREE.Group();
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.10, 0.15, 0.55, 8), new THREE.MeshStandardMaterial({ color: 0xe8dcc0, roughness: 0.8 }));
  stem.position.y = 0.27;
  const cap = new THREE.Mesh(
    new THREE.SphereGeometry(0.38, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2),
    new THREE.MeshStandardMaterial({ color: 0xffb830, roughness: 0.4, emissive: 0xff9500, emissiveIntensity: 1.2 })
  );
  cap.position.y = 0.52; cap.scale.y = 0.75;
  const light = new THREE.PointLight(0xffaa33, 4, 12, 2); light.position.y = 0.7;
  const beam = new THREE.Mesh(beamGeo, new THREE.MeshBasicMaterial({ color: 0xffc050, transparent: true, opacity: 0.16, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }));
  g.add(stem, cap, light, beam);
  function pulse(t, nf) {
    const p = 1.0 + Math.sin(t * 2.4 + g.position.x) * 0.45;
    cap.material.emissiveIntensity = p + nf * 0.8;
    light.intensity = 3 + p * 2 + nf * 3;
    beam.material.opacity = 0.10 + nf * 0.14 + Math.sin(t * 1.8 + g.position.z) * 0.04;
    g.rotation.y = t * 0.4;
  }
  return { group: g, pulse };
}

function createCollectibles() {
  const list = [];
  const group = new THREE.Group();
  scene.add(group);
  const beamGeo = new THREE.CylinderGeometry(0.45, 0.85, 34, 10, 1, true);
  beamGeo.translate(0, 17, 0);
  const build = level.buildCollectible || defaultCollectible;

  // reject spots stuck inside a collider (trunk/rock/bush/shelf) — those clip out of collect range
  const inCollider = (x, z) => {
    for (const cc of world.colliders) { const dx = x - cc.x, dz = z - cc.z, rr = cc.r + 1.0; if (dx * dx + dz * dz < rr * rr) return true; }
    return false;
  };

  for (let i = 0; i < CFG.MUSHROOM_TOTAL; i++) {
    const item = build({ THREE, beamGeo, i });
    const g = item.group;
    const cells = world.openCells;
    let mx, mz, tries = 0;
    do {
      const c = cells[(Math.random() * cells.length) | 0];
      mx = c.x + (Math.random() - 0.5) * 2; mz = c.z + (Math.random() - 0.5) * 2;
      tries++;
    } while (tries < 40 && ((mx - S.player.x) ** 2 + (mz - S.player.z) ** 2 < 20 * 20 || inCollider(mx, mz)));
    g.position.set(mx, Noise.height(mx, mz), mz);
    group.add(g);
    list.push({ obj: g, pulse: item.pulse, collected: false });
  }

  function update(t) {
    for (const m of list) { if (m.collected) continue; m.pulse(t, S.nightFactor); }
  }
  return { list, group, update };
}
const mushrooms = createCollectibles();

// ============================================================
// DEFAULT CREATURE BODY — the legless hovering wraith (forest / backrooms).
// A level may supply its own via level.createCreatureBody({ THREE, enemy, IS_MOBILE })
// returning { proceduralParts, setAlert(alert), animate(t, { state, moving, dt }) }.
// ============================================================
function defaultWraithBody({ THREE, enemy, IS_MOBILE }) {
  const rig = new THREE.Group(); enemy.add(rig);   // body lives in a rig so it can hover without moving the AI origin
  const suit = new THREE.MeshStandardMaterial({ color: 0x0c0c10, roughness: 0.92 });   // thin dark body
  const skin = new THREE.MeshStandardMaterial({ color: 0xe9ebe6, roughness: 0.6 });     // pale featureless head

  // ── WRAITH: a hunched, legless shroud that hovers and tapers into the smoke — no feet ──
  const robeProfile = [
    [0.02, 0.35], [0.11, 0.6], [0.21, 0.95], [0.28, 1.35], [0.32, 1.85],
    [0.33, 2.2], [0.27, 2.45], [0.15, 2.62], [0.08, 2.72],
  ].map(([x, y]) => new THREE.Vector2(x, y));
  const body = new THREE.Mesh(new THREE.LatheGeometry(robeProfile, 14), suit);
  body.rotation.x = 0.08;   // permanent hunch

  const armGeo = new THREE.CylinderGeometry(0.055, 0.018, 2.1, 6); armGeo.translate(0, -1.05, 0);
  const armL = new THREE.Mesh(armGeo, suit); armL.position.set(-0.28, 2.4, 0.06); armL.rotation.z = 0.14;
  const armR = new THREE.Mesh(armGeo, suit); armR.position.set(0.28, 2.4, 0.06); armR.rotation.z = -0.14;

  const gaze = new THREE.Group(); gaze.position.set(0, 2.6, 0.02);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.2, 16, 14), skin);
  head.position.set(0, 0.16, 0.02); head.scale.set(0.68, 1.3, 0.8); head.rotation.x = 0.28;
  const socketMat = new THREE.MeshStandardMaterial({ color: 0x050507, roughness: 1 });
  const socketL = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 8), socketMat); socketL.position.set(-0.07, 0.19, 0.15); socketL.scale.set(1, 1.5, 0.7);
  const socketR = socketL.clone(); socketR.position.x = 0.07;
  const eyeMat = new THREE.MeshBasicMaterial({ color: 0xcfd8ff, fog: false });   // faint, unlit
  const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.022, 8, 8), eyeMat); eyeL.position.set(-0.07, 0.19, 0.17);
  const eyeR = eyeL.clone(); eyeR.position.x = 0.07;
  const eyeGlow = new THREE.PointLight(0xbcd0ff, 0.6, 5, 2); eyeGlow.position.set(0, 0.19, 0.22);
  gaze.add(head, socketL, socketR, eyeL, eyeR, eyeGlow);
  rig.add(body, armL, armR, gaze);

  // --- smoke shroud: soft puffs drifting around the creature ---
  const smokeTex = (() => {
    const c = document.createElement('canvas'); c.width = c.height = 64;
    const cx = c.getContext('2d');
    const g = cx.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, 'rgba(70,70,80,0.6)'); g.addColorStop(0.5, 'rgba(40,40,50,0.25)'); g.addColorStop(1, 'rgba(20,20,28,0)');
    cx.fillStyle = g; cx.fillRect(0, 0, 64, 64);
    return new THREE.CanvasTexture(c);
  })();
  const SMOKE_N = IS_MOBILE ? 20 : 38;
  const smokeGeo = new THREE.BufferGeometry();
  const smokePos = new Float32Array(SMOKE_N * 3);
  const smokeSeed = new Float32Array(SMOKE_N);
  for (let i = 0; i < SMOKE_N; i++) smokeSeed[i] = Math.random() * 100;
  smokeGeo.setAttribute('position', new THREE.BufferAttribute(smokePos, 3));
  const smoke = new THREE.Points(smokeGeo, new THREE.PointsMaterial({ map: smokeTex, color: 0x30303a, size: 2.6, transparent: true, opacity: 0.55, depthWrite: false, sizeAttenuation: true }));
  smoke.frustumCulled = false;
  rig.add(smoke);

  const proceduralParts = [body, head, armL, armR, socketL, socketR, eyeL, eyeR, eyeGlow];

  function setAlert(alert) {
    eyeMat.color.setHex(alert ? 0xff1500 : 0xcfd8ff);
    eyeGlow.color.setHex(alert ? 0xff2a10 : 0xbcd0ff);
    eyeGlow.intensity = alert ? 2.4 : 0.6;
  }
  function animate(t, info) {
    const moving = info.moving;
    const animSpeed = info.state === 'chase' ? 6 : 2.6;
    const sway = Math.sin(t * (moving ? animSpeed : 1.0));
    armL.rotation.x = sway * 0.22; armR.rotation.x = -sway * 0.22;
    armL.rotation.z = 0.14 + sway * 0.05; armR.rotation.z = -0.14 - sway * 0.05;
    body.rotation.x = info.state === 'chase' ? 0.18 : 0.08;
    body.rotation.z = Math.sin(t * (moving ? animSpeed * 0.5 : 0.8)) * 0.035;
    gaze.rotation.z = Math.sin(t * 0.7) * 0.06; gaze.rotation.x = Math.sin(t * 0.9) * 0.04;
    rig.position.y = 0.25 + Math.sin(t * (moving ? 3.2 : 1.5)) * 0.05;   // hover above the ground
    const sarr = smokeGeo.attributes.position.array;
    for (let i = 0; i < SMOKE_N; i++) {
      const s = smokeSeed[i];
      const cyc = (t * 0.25 + s) % 1;
      const spread = 0.6 + cyc * 1.0;
      sarr[i * 3] = Math.sin(t * 0.5 + s * 6.3) * spread;
      sarr[i * 3 + 1] = 0.2 + cyc * 3.0;
      sarr[i * 3 + 2] = Math.cos(t * 0.4 + s * 4.1) * spread;
    }
    smokeGeo.attributes.position.needsUpdate = true;
  }
  return { proceduralParts, setAlert, animate };
}

// ============================================================
// CREATURE — model + stalk/chase/search AI
// ============================================================
function createCreature() {
  const enemy = new THREE.Group();
  enemy.visible = false;
  scene.add(enemy);

  // body: a level may supply its own creature; otherwise the default wraith
  const body = (level.createCreatureBody || defaultWraithBody)({ THREE, enemy, IS_MOBILE, scene });
  enemy.traverse(o => { if (o.isMesh) o.castShadow = true; });

  // --- optional custom model from Blender (cfg.STALKER_MODEL); set null per-level to disable ---
  let useModel = false, mixer = null, currentAction = null;
  const actions = {};   // keyed by lowercased clip name: walk / run / idle / scream ...
  function playClip(name) {
    if (!mixer) return;
    const next = actions[name] || actions.walk || actions.idle || Object.values(actions)[0];
    if (!next || next === currentAction) return;
    if (currentAction) currentAction.fadeOut(0.25);
    next.reset().fadeIn(0.25).play();
    currentAction = next;
  }
  if (CFG.STALKER_MODEL) new GLTFLoader().load(
    CFG.STALKER_MODEL,
    (gltf) => {
      const model = gltf.scene;
      model.scale.setScalar(CFG.STALKER_SCALE);
      model.rotation.y = CFG.STALKER_YAW;
      model.traverse(o => { if (o.isMesh) { o.castShadow = true; o.frustumCulled = false; } });
      enemy.add(model);
      body.proceduralParts.forEach(p => { p.visible = false; });
      useModel = true;
      if (gltf.animations.length) {
        mixer = new THREE.AnimationMixer(model);
        for (const clip of gltf.animations) actions[clip.name.toLowerCase()] = mixer.clipAction(clip);
        console.log('stalker clips:', Object.keys(actions));
      }
    },
    undefined,
    () => console.info('No custom stalker model at ' + CFG.STALKER_MODEL + ' — using procedural creature.')
  );

  // dev-mode debug gizmos: detection-radius ring + current-target marker
  const ringPts = [];
  for (let i = 0; i <= 64; i++) { const a = i / 64 * Math.PI * 2; ringPts.push(new THREE.Vector3(Math.cos(a), 0, Math.sin(a))); }
  const dbgRing = new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(ringPts), new THREE.LineBasicMaterial({ color: 0xff3344, fog: false }));
  const dbgTarget = new THREE.Mesh(new THREE.SphereGeometry(0.5, 8, 8), new THREE.MeshBasicMaterial({ color: 0x33ff66, wireframe: true, fog: false }));
  dbgRing.visible = dbgTarget.visible = false;
  scene.add(dbgRing, dbgTarget);
  const hideDebug = () => { dbgRing.visible = dbgTarget.visible = false; };

  const ai = {
    active: false, state: 'stalk',
    target: new THREE.Vector3(), lastKnown: new THREE.Vector3(),
    detectTimer: 0, loseTimer: 0, retargetTimer: 0, spawnedOnce: false, stuckTimer: 0,
    path: null, pathTimer: 0, pathIdx: 0, pathGoal: new THREE.Vector3(),   // A* cache
  };
  const EYE_Y = 1.4;   // sight origin height (both ends), for LOS
  const dir = new THREE.Vector3();
  const ENEMY_RADIUS = 0.5;
  function blockedAt(x, z) {
    for (const c of world.colliders) {
      const dx = x - c.x, dz = z - c.z, rr = c.r + ENEMY_RADIUS;
      if (dx * dx + dz * dz < rr * rr) return true;
    }
    const R = ENEMY_RADIUS;
    for (const w of world.walls) {
      if (x > w.minx - R && x < w.maxx + R && z > w.minz - R && z < w.maxz + R) return true;
    }
    return false;
  }

  // hunt intensity: held back (farther) while ≤7 gathered, then spikes for the last stretch
  const THREAT_THRESH = 7;
  function threatLevel() {
    return S.collected <= THREAT_THRESH
      ? (S.collected / CFG.MUSHROOM_TOTAL) * 0.5            // ≤7: damped — stalker keeps its distance
      : 0.5 + (S.collected - THREAT_THRESH) * 0.25;        // >7: closes in hard (0.75 @8, 1.0 @9)
  }

  function pickStalkTarget() {
    // patrol a ring around the player; ring tightens past the 7-mushroom threshold
    const pr = threatLevel();
    const ringR = 24 - pr * 16;                 // ~18 @7 → ~12 @8 → ~8 @9
    const a = Math.random() * Math.PI * 2, d = Math.max(5, ringR + (Math.random() - 0.5) * 6);
    ai.target.set(S.player.x + Math.cos(a) * d, 0, S.player.z + Math.sin(a) * d);
  }
  function spawn(api, opts = {}) {
    // pick an open cell at a wanted distance from the player (won't land in a wall)
    const want = opts.dist != null ? opts.dist : 26 + Math.random() * 22;
    const cells = world.openCells;
    let best = null, bestErr = Infinity;
    for (let k = 0; k < 24; k++) {
      const c = cells[(Math.random() * cells.length) | 0];
      if (blockedAt(c.x, c.z)) continue;
      const dd = Math.hypot(c.x - S.player.x, c.z - S.player.z);
      const err = Math.abs(dd - want);
      if (err < bestErr) { bestErr = err; best = c; }
    }
    if (!best) best = { x: S.player.x, z: S.player.z };
    enemy.position.set(best.x, 0, best.z);
    ai.active = true; ai.state = 'stalk'; ai.detectTimer = 0; ai.retargetTimer = 0;
    pickStalkTarget(); enemy.visible = true;
    if (!opts.silent && !ai.spawnedOnce) { ai.spawnedOnce = true; api.showMessage(level.hideHint || 'Something is hunting you. RUN or HIDE (crouch to hide).', 4500); }
  }
  function despawn() { ai.active = false; enemy.visible = false; }

  function update(dt, t, api) {
    if (S.won) { despawn(); hideDebug(); api.audio.setDread(0); return; }

    if (S.devMode) {
      // observation mode: always present, wanders, never hunts the player
      if (!ai.active) spawn(api, { silent: true, dist: 18 });
      ai.state = 'stalk'; ai.detectTimer = 0;
    } else {
      if (S.nightFactor > 0.6 && !ai.active && !S.gameOver) spawn(api);
      if (S.nightFactor < 0.25 && ai.active) { despawn(); if (level.retreatMessage !== '') api.showMessage(level.retreatMessage || 'Dawn breaks. It retreats... for now.', 3500); }
    }
    if (!ai.active) { api.setDanger(0); api.audio.setDread(0); hideDebug(); return; }

    const dx = S.player.x - enemy.position.x, dz = S.player.z - enemy.position.z;
    const dist = Math.sqrt(dx * dx + dz * dz);
    const pressure = threatLevel();   // gentle ≤7 (stays farther), spikes >7 (closes in)

    let sightR = 26 + pressure * 14;    // sees farther the more you've gathered
    if (S.flashlightOn) sightR += 8;    // your light gives you away
    // facing cone: it only sees what's in front of it — behind it you're safe
    let toAng = Math.atan2(dx, dz) - enemy.rotation.y;
    while (toAng > Math.PI) toAng -= Math.PI * 2;
    while (toAng < -Math.PI) toAng += Math.PI * 2;
    const FOV = 1.0;                     // ~115° cone of vision
    const losClear = !world.segBlocked(enemy.position.x, enemy.position.z, S.player.x, S.player.z);
    const inView = (Math.abs(toAng) < FOV && dist < sightR) || dist < 4;   // or right beside it
    const canSee = !S.isHidden && inView && losClear;
    // hearing: footstep noise bypasses the facing cone + walls. running gives you away ~22m,
    // walking ~13m, crouch-walking ~5.5m, standing still ~3.3m. (S.playerNoise set in updatePlayer)
    const HEAR_SCALE = 22;
    const heard = !S.isHidden && dist < S.playerNoise * HEAR_SCALE;
    const canDetect = canSee || heard;

    if (!S.devMode && ai.state !== 'chase') {
      if (canDetect) {
        ai.detectTimer += dt * (canSee ? 1 : 0.55);   // sound builds suspicion slower than line of sight
        if (ai.detectTimer > 0.4 - pressure * 0.2) { ai.state = 'chase'; ai.loseTimer = 0; ai.lastKnown.set(S.player.x, 0, S.player.z); api.audio.growl(); api.showMessage(canSee ? 'IT SEES YOU — RUN!' : 'IT HEARD YOU — RUN!', 2000); }
      } else ai.detectTimer = Math.max(0, ai.detectTimer - dt * 0.7);
    }

    let speed = CFG.ENEMY_SPEED_STALK * (1 + pressure * 0.7);
    if (ai.state === 'chase') {
      speed = CFG.ENEMY_SPEED_CHASE;
      if (canSee) { ai.target.set(S.player.x, 0, S.player.z); ai.lastKnown.copy(ai.target); ai.loseTimer = 0; }
      else if (heard) { ai.target.set(S.player.x, 0, S.player.z); ai.lastKnown.copy(ai.target); ai.loseTimer = Math.max(0, ai.loseTimer - dt); }   // still tracking by ear
      else {
        ai.loseTimer += dt; ai.target.copy(ai.lastKnown);   // chase toward last place it saw/heard you
        if (ai.loseTimer > 2.0) { ai.state = 'search'; ai.retargetTimer = 0; ai.detectTimer = 0; api.showMessage('It lost sight of you...', 2000); }
      }
      if (dist < CFG.CATCH_DISTANCE && !S.isHidden) { api.triggerJumpscare(); return; }
    } else if (ai.state === 'search') {
      speed = CFG.ENEMY_SPEED_STALK;   // searching nearby = normal pace
      ai.retargetTimer -= dt;
      if (ai.retargetTimer <= 0) {
        ai.retargetTimer = 2.5 + Math.random() * 2;
        const a = Math.random() * Math.PI * 2;
        ai.target.set(ai.lastKnown.x + Math.cos(a) * 12, 0, ai.lastKnown.z + Math.sin(a) * 12);
      }
      ai.loseTimer += dt;
      if (ai.loseTimer > 14) { ai.state = 'stalk'; ai.loseTimer = 0; pickStalkTarget(); }
    } else {
      // patrol: hurry to close the gap when far, ease to normal pace once near
      const farBoost = Math.max(0, Math.min(1, (dist - 12) / 30));   // 0 near (≤12m) → 1 far (≥42m)
      speed = CFG.ENEMY_SPEED_STALK * (1 + pressure * 0.7) * (1 + farBoost * 1.6);
      ai.retargetTimer -= dt;
      const tdx = ai.target.x - enemy.position.x, tdz = ai.target.z - enemy.position.z;
      if (tdx * tdx + tdz * tdz < 4 || ai.retargetTimer <= 0) { ai.retargetTimer = (3.5 + Math.random() * 3.5) * (1 - pressure * 0.55); pickStalkTarget(); }
    }

    // --- navigate to ai.target via A* so it rounds corners instead of crashing walls ---
    ai.pathTimer -= dt;
    const goalMoved = ai.pathGoal.distanceToSquared(ai.target) > 4;
    if (ai.pathTimer <= 0 || goalMoved || !ai.path) {
      ai.pathTimer = 0.3;
      ai.path = world.findPath(enemy.position.x, enemy.position.z, ai.target.x, ai.target.z);
      ai.pathIdx = 0;
      ai.pathGoal.copy(ai.target);
    }
    // pick the current waypoint (advance as we reach each)
    let goalX = ai.target.x, goalZ = ai.target.z;
    if (ai.path && ai.path.length) {
      while (ai.pathIdx < ai.path.length - 1) {
        const wp = ai.path[ai.pathIdx];
        const wdx = wp.x - enemy.position.x, wdz = wp.z - enemy.position.z;
        if (wdx * wdx + wdz * wdz < 1.4 * 1.4) ai.pathIdx++; else break;
      }
      const wp = ai.path[ai.pathIdx];
      goalX = wp.x; goalZ = wp.z;
    }

    dir.set(goalX - enemy.position.x, 0, goalZ - enemy.position.z);
    const len = dir.length();
    const ox = enemy.position.x, oz = enemy.position.z;   // pre-move position (for stuck detection)
    if (len > 0.1) {
      dir.divideScalar(len);
      const stepX = dir.x * speed * dt, stepZ = dir.z * speed * dt;
      const cx = enemy.position.x, cz = enemy.position.z;
      if (!blockedAt(cx + stepX, cz + stepZ)) {
        enemy.position.x = cx + stepX; enemy.position.z = cz + stepZ;
      } else {   // grazing a corner: slide along the clear axis
        if (!blockedAt(cx + stepX, cz)) enemy.position.x = cx + stepX;
        if (!blockedAt(enemy.position.x, cz + stepZ)) enemy.position.z = cz + stepZ;
        ai.pathTimer = 0;   // re-plan next frame
      }
      const targetRot = Math.atan2(dir.x, dir.z);
      let dr = targetRot - enemy.rotation.y;
      while (dr > Math.PI) dr -= Math.PI * 2;
      while (dr < -Math.PI) dr += Math.PI * 2;
      enemy.rotation.y += dr * Math.min(1, dt * 6);
    }
    enemy.position.y = Noise.height(enemy.position.x, enemy.position.z);

    // STUCK GUARD: it wanted to move but barely did (jammed on geometry / a dead path).
    // Give it a moment to wiggle free; if it can't, relocate it elsewhere on the map.
    if (!S.devMode) {
      const movedSq = (enemy.position.x - ox) ** 2 + (enemy.position.z - oz) ** 2;
      const wantsToMove = len > 0.1;
      const intended = speed * dt;
      if (wantsToMove && movedSq < (intended * 0.25) ** 2) ai.stuckTimer += dt;
      else ai.stuckTimer = 0;
      if (ai.stuckTimer > 1.0) {
        ai.stuckTimer = 0;
        const wasChase = ai.state === 'chase';
        spawn(api, { silent: true, dist: wasChase ? 16 : 24 });   // teleport free, keep the pressure if it was hunting
        if (wasChase) { ai.state = 'chase'; ai.lastKnown.set(S.player.x, 0, S.player.z); }
        return;
      }
    }

    // eyes flare red the moment it sees / is chasing you; faint otherwise
    const alert = canSee || ai.state === 'chase';
    body.setAlert(alert);

    if (useModel) {
      if (mixer) {
        mixer.update(dt);
        playClip(ai.state === 'chase' ? 'run' : (len > 0.1 ? 'walk' : 'idle'));
      }
    } else {
      body.animate(t, { state: ai.state, moving: len > 0.1, dt });
    }

    if (dist < 32) {
      const closeness = 1 - dist / 32;
      api.audio.setDread(ai.state === 'chase' ? Math.min(1, closeness + 0.35) : closeness);   // dev mode previews it too
      if (!S.devMode) { api.setDanger(closeness * 0.85); api.tickHeartbeat(dt, closeness); }
      else api.setDanger(0);
    } else { api.setDanger(0); api.audio.setDread(0); }

    if (S.devMode) {
      dbgRing.visible = dbgTarget.visible = true;
      dbgRing.position.set(enemy.position.x, enemy.position.y + 0.1, enemy.position.z);
      dbgRing.scale.setScalar(sightR);
      dbgTarget.position.set(ai.target.x, Noise.height(ai.target.x, ai.target.z) + 0.5, ai.target.z);
      api.setDebug(`DEV MODE  (no chase)\nstate:   ${ai.state}\ndist:    ${dist.toFixed(1)} m\nsightR:  ${sightR.toFixed(1)} m\nLOS:     ${losClear}\nhidden:  ${S.isHidden}`);
    } else hideDebug();
  }

  return { enemy, update };
}
const creature = createCreature();

// ============================================================
// AUDIO — fully synthesized (wind, birds, crickets, growl, scream)
// ============================================================
function createAudio() {
  let ctx = null;
  let hb = 0;
  let dread = 0, droneGain = null, droneFilter = null;

  function start() {
    if (ctx) return;
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    if (ctx.state === 'suspended') ctx.resume();   // iOS Safari starts suspended until a gesture

    // wind: filtered brown noise + slow swell
    const len = ctx.sampleRate * 4;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) { const w = Math.random() * 2 - 1; last = (last + 0.02 * w) / 1.02; data[i] = last * 3.5; }
    const noise = ctx.createBufferSource(); noise.buffer = buf; noise.loop = true;
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 420;
    const wg = ctx.createGain(); wg.gain.value = 0.07;
    noise.connect(lp).connect(wg).connect(ctx.destination); noise.start();
    const lfo = ctx.createOscillator(); lfo.frequency.value = 0.08;
    const lg = ctx.createGain(); lg.gain.value = 0.035; lfo.connect(lg).connect(wg.gain); lfo.start();

    // dread drone: two detuned low saws beating against each other, behind a wobbling lowpass.
    // Silent when the stalker is far; setDread() swells it as the creature closes in.
    const d1 = ctx.createOscillator(); d1.type = 'sawtooth'; d1.frequency.value = 41;
    const d2 = ctx.createOscillator(); d2.type = 'sawtooth'; d2.frequency.value = 41 * 1.013;   // ~0.5Hz beat
    droneFilter = ctx.createBiquadFilter(); droneFilter.type = 'lowpass'; droneFilter.frequency.value = 140; droneFilter.Q.value = 7;
    droneGain = ctx.createGain(); droneGain.gain.value = 0;
    d1.connect(droneFilter); d2.connect(droneFilter); droneFilter.connect(droneGain).connect(ctx.destination);
    d1.start(); d2.start();
    const dlfo = ctx.createOscillator(); dlfo.frequency.value = 0.13;
    const dlg = ctx.createGain(); dlg.gain.value = 55; dlfo.connect(dlg).connect(droneFilter.frequency); dlfo.start();

    scheduleWhisper();
    scheduleBreath();

    // map-specific ambience (forest birds/crickets, backrooms fluorescent hum)
    if (level.startAmbient) level.startAmbient(ctx, S);
  }

  // proximity dial (0 far .. 1 right behind you) — swells the drone, gates whispers/breath
  function setDread(x) {
    dread = Math.max(0, Math.min(1, x || 0));
    if (!ctx || !droneGain) return;
    const t = ctx.currentTime;
    droneGain.gain.setTargetAtTime(dread * 0.11, t, 0.3);
    droneFilter.frequency.setTargetAtTime(110 + dread * 340, t, 0.4);
  }

  function noiseBuf(dur) {
    const buf = ctx.createBuffer(1, Math.max(1, (ctx.sampleRate * dur) | 0), ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    return buf;
  }

  // breathy, formant-like noise sweep — sounds like a whisper just off your shoulder
  function whisper() {
    if (!ctx) return;
    const t = ctx.currentTime, dur = 0.6 + Math.random() * 0.8;
    const n = ctx.createBufferSource(); n.buffer = noiseBuf(dur);
    const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = 4.5;
    bp.frequency.setValueAtTime(700 + Math.random() * 900, t);
    bp.frequency.linearRampToValueAtTime(450 + Math.random() * 500, t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.045 + dread * 0.06, t + dur * 0.4);
    g.gain.linearRampToValueAtTime(0.0001, t + dur);
    let tail = g;
    if (ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = Math.random() * 1.6 - 0.8; g.connect(p); tail = p; }
    n.connect(bp).connect(g); tail.connect(ctx.destination);
    n.start(t); n.stop(t + dur);
  }
  function scheduleWhisper() {
    setTimeout(() => {
      if (ctx && dread > 0.4 && Math.random() < dread) whisper();
      scheduleWhisper();
    }, 4000 + Math.random() * 9000);
  }

  // slow ragged inhale — only when it's almost on top of you
  function breath() {
    if (!ctx) return;
    const t = ctx.currentTime, dur = 0.5;
    const n = ctx.createBufferSource(); n.buffer = noiseBuf(dur);
    const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = 2.2;
    bp.frequency.setValueAtTime(280, t); bp.frequency.linearRampToValueAtTime(1150, t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.07, t + dur * 0.6); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    n.connect(bp).connect(g).connect(ctx.destination); n.start(t); n.stop(t + dur);
  }
  function scheduleBreath() {
    setTimeout(() => {
      if (ctx && dread > 0.68) breath();
      scheduleBreath();
    }, 2600 + Math.random() * 2400);
  }

  function collect() {
    if (!ctx) return;
    const t = ctx.currentTime;
    [523.25, 659.25, 783.99].forEach((f, i) => {
      const o = ctx.createOscillator(), g = ctx.createGain(); o.type = 'sine'; o.frequency.value = f;
      g.gain.setValueAtTime(0, t + i * 0.07); g.gain.linearRampToValueAtTime(0.12, t + i * 0.07 + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t + i * 0.07 + 0.5);
      o.connect(g).connect(ctx.destination); o.start(t + i * 0.07); o.stop(t + i * 0.07 + 0.6);
    });
  }

  function thump() {
    if (!ctx) return;
    const t = ctx.currentTime;
    [0, 0.16].forEach((off, i) => {
      const o = ctx.createOscillator(), g = ctx.createGain(); o.type = 'sine';
      o.frequency.setValueAtTime(58, t + off); o.frequency.exponentialRampToValueAtTime(40, t + off + 0.12);
      g.gain.setValueAtTime(0, t + off); g.gain.linearRampToValueAtTime(i === 0 ? 0.30 : 0.20, t + off + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0001, t + off + 0.16);
      o.connect(g).connect(ctx.destination); o.start(t + off); o.stop(t + off + 0.2);
    });
  }
  function tickHeartbeat(dt, closeness) { hb -= dt; if (hb <= 0) { thump(); hb = 1.15 - closeness * 0.7; } }

  function growl() {
    if (!ctx) return;
    const t = ctx.currentTime, o = ctx.createOscillator(), g = ctx.createGain(), d = ctx.createWaveShaper();
    const curve = new Float32Array(256);
    for (let i = 0; i < 256; i++) curve[i] = Math.tanh(((i / 128) - 1) * 4);
    d.curve = curve; o.type = 'sawtooth';
    o.frequency.setValueAtTime(70, t); o.frequency.linearRampToValueAtTime(45, t + 1.2);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.16, t + 0.15); g.gain.exponentialRampToValueAtTime(0.0001, t + 1.4);
    o.connect(d).connect(g).connect(ctx.destination); o.start(t); o.stop(t + 1.5);
  }

  function scream() {
    if (!ctx) return;
    const t = ctx.currentTime, master = ctx.createGain();
    master.gain.setValueAtTime(0.0001, t); master.gain.exponentialRampToValueAtTime(0.85, t + 0.04);
    master.gain.setValueAtTime(0.85, t + 1.1); master.gain.exponentialRampToValueAtTime(0.0001, t + 1.7);
    master.connect(ctx.destination);
    const shaper = ctx.createWaveShaper();
    const curve = new Float32Array(512);
    for (let i = 0; i < 512; i++) curve[i] = Math.tanh(((i / 256) - 1) * 7);
    shaper.curve = curve; shaper.connect(master);
    [880, 932, 1245].forEach((f) => {
      const o = ctx.createOscillator(); o.type = 'sawtooth';
      o.frequency.setValueAtTime(f * (0.9 + Math.random() * 0.2), t); o.frequency.exponentialRampToValueAtTime(f * 0.32, t + 1.5);
      const vib = ctx.createOscillator(); vib.frequency.value = 24 + Math.random() * 14;
      const vibG = ctx.createGain(); vibG.gain.value = f * 0.10; vib.connect(vibG).connect(o.frequency);
      const g = ctx.createGain(); g.gain.value = 0.34; o.connect(g).connect(shaper);
      o.start(t); o.stop(t + 1.7); vib.start(t); vib.stop(t + 1.7);
    });
    const nBuf = ctx.createBuffer(1, ctx.sampleRate * 1.7, ctx.sampleRate);
    const nd = nBuf.getChannelData(0);
    for (let i = 0; i < nd.length; i++) nd[i] = (Math.random() * 2 - 1) * 0.8;
    const ns = ctx.createBufferSource(); ns.buffer = nBuf;
    const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = 1.2;
    bp.frequency.setValueAtTime(2600, t); bp.frequency.exponentialRampToValueAtTime(500, t + 1.5);
    const ng = ctx.createGain(); ng.gain.value = 0.5;
    ns.connect(bp).connect(ng).connect(shaper); ns.start(t);
  }

  return { start, collect, tickHeartbeat, growl, scream, setDread };
}
const audio = createAudio();

// ============================================================
// POST-PROCESSING — SSAO + Bloom + grade + SMAA + ACES output
// ============================================================
function createPostFX() {
  // PERFORMANCE MODE: render the scene straight to screen — no EffectComposer,
  // no bloom/SMAA/grade. Those full-screen passes were the entire framerate cost.
  // MSAA edge smoothing still comes free from `renderer` antialias on the direct path.
  function setSize(w, h) {}
  function render(t) { renderer.render(scene, camera); }
  return { setSize, render };
}
const postfx = createPostFX();

// ============================================================
// UI / DOM
// ============================================================
const UI = {
  overlay: document.getElementById('overlay'),
  count: document.getElementById('count'),
  message: document.getElementById('message'),
  prompt: document.getElementById('prompt'),
  staminaBar: document.getElementById('stamina-bar'),
  batteryBar: document.getElementById('battery-bar'),
  hiddenTag: document.getElementById('hidden-tag'),
  danger: document.getElementById('danger'),
  daynight: document.getElementById('daynight'),
  jumpscare: document.getElementById('jumpscare'),
  gameover: document.getElementById('gameover'),
  win: document.getElementById('wingame'),
  finalCount: document.getElementById('final-count'),
  debug: document.getElementById('debug'),
  touchUI: document.getElementById('touch-ui'),
  joy: document.getElementById('joy'),
  joyKnob: document.getElementById('joy-knob'),
};
document.getElementById('total').textContent = CFG.MUSHROOM_TOTAL;
function setDebug(text) { UI.debug.textContent = text; }

let messageTimer = null;
function showMessage(text, ms = 2600) {
  UI.message.textContent = text;
  UI.message.classList.add('show');
  clearTimeout(messageTimer);
  messageTimer = setTimeout(() => UI.message.classList.remove('show'), ms);
}
function setDanger(op) { UI.danger.style.opacity = op.toFixed(2); }

// hand UI hooks to the level for its ambience text (day/night banner, intro line)
ctx.ui = UI; ctx.showMessage = showMessage;

// procedural rotting-face jumpscare image — parametric so each level can theme
// its own monster via level.scareOpts: { skin:[r,g,b], eye:'#rgb', mouth:'gape'|'grin'|'mask',
// teeth, cap, capDots, maskColor, tint, paintExtra(ctx,s,cx,cy) }.
function paintScare(ctx, s, o) {
  const cx = s / 2, cy = s * 0.52;
  const sk = o.skin || [178, 172, 164];
  const rr = (x, y, w, h, r) => { ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); };

  // face mass
  for (let i = 0; i < 26; i++) {
    ctx.fillStyle = `rgba(${sk[0] - i * 3}, ${sk[1] - i * 3}, ${sk[2] - i * 3}, 0.16)`;
    ctx.beginPath(); ctx.ellipse(cx, cy, 195 - i * 2, 290 - i * 2, 0, 0, Math.PI * 2); ctx.fill();
  }
  for (let i = 0; i < 220; i++) {
    const a = Math.random() * Math.PI * 2, r = Math.random();
    const x = cx + Math.cos(a) * r * 175, y = cy + Math.sin(a) * r * 265;
    ctx.fillStyle = `rgba(${50 + Math.random() * 50 | 0}, ${44 + Math.random() * 38 | 0}, ${40 + Math.random() * 30 | 0}, ${0.05 + Math.random() * 0.13})`;
    ctx.beginPath(); ctx.ellipse(x, y, 4 + Math.random() * 22, 4 + Math.random() * 22, Math.random() * Math.PI, 0, Math.PI * 2); ctx.fill();
  }

  // optional cap / hairnet over the crown
  if (o.cap) {
    ctx.fillStyle = o.cap; ctx.beginPath(); ctx.ellipse(cx, cy - 150, 215, 160, 0, Math.PI, 0); ctx.fill();
    if (o.capDots) { ctx.strokeStyle = 'rgba(120,120,120,0.3)'; ctx.lineWidth = 1; for (let i = -10; i <= 10; i++) { ctx.beginPath(); ctx.moveTo(cx + i * 20, cy - 300); ctx.lineTo(cx + i * 20, cy - 150); ctx.stroke(); } }
  }

  // eyes — sunken sockets with a glowing iris
  const eyeY = cy - 60;
  [[-78], [78]].forEach(([ox]) => {
    for (let i = 0; i < 14; i++) { ctx.fillStyle = 'rgba(0,0,0,0.22)'; ctx.beginPath(); ctx.ellipse(cx + ox, eyeY, 62 - i * 3, 78 - i * 4, 0, 0, Math.PI * 2); ctx.fill(); }
    const eg = ctx.createRadialGradient(cx + ox, eyeY + 8, 0, cx + ox, eyeY + 8, 28);
    eg.addColorStop(0, o.eye || '#bcd0ff'); eg.addColorStop(0.6, o.eye || '#bcd0ff'); eg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = eg; ctx.beginPath(); ctx.arc(cx + ox, eyeY + 8, 28, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.95)'; ctx.beginPath(); ctx.arc(cx + ox + (Math.random() - 0.5) * 8, eyeY + 8, 5, 0, Math.PI * 2); ctx.fill();
  });

  // nose
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  ctx.beginPath(); ctx.ellipse(cx - 14, cy + 52, 9, 16, 0.2, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.ellipse(cx + 14, cy + 52, 9, 16, -0.2, 0, Math.PI * 2); ctx.fill();

  // mouth
  const mouth = o.mouth || 'gape';
  if (mouth === 'mask') {
    ctx.fillStyle = o.maskColor || '#eef1f0'; rr(cx - 120, cy + 64, 240, 156, 22); ctx.fill();
    ctx.strokeStyle = 'rgba(120,130,135,0.55)'; ctx.lineWidth = 3;
    for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.moveTo(cx - 120, cy + 92 + i * 32); ctx.lineTo(cx + 120, cy + 92 + i * 32); ctx.stroke(); }
    ctx.strokeStyle = 'rgba(120,130,135,0.4)'; ctx.beginPath(); ctx.moveTo(cx - 120, cy + 70); ctx.lineTo(cx - 200, cy + 30); ctx.moveTo(cx + 120, cy + 70); ctx.lineTo(cx + 200, cy + 30); ctx.stroke();
    ctx.fillStyle = 'rgba(120,20,16,0.5)'; ctx.beginPath(); ctx.ellipse(cx + 16, cy + 150, 46, 30, 0, 0, Math.PI * 2); ctx.fill();   // seeping stain
  } else if (mouth === 'grin') {
    ctx.fillStyle = 'rgba(0,0,0,0.88)'; ctx.beginPath();
    ctx.moveTo(cx - 168, cy + 64); ctx.quadraticCurveTo(cx, cy + 240, cx + 168, cy + 64); ctx.quadraticCurveTo(cx, cy + 120, cx - 168, cy + 64); ctx.fill();
    ctx.fillStyle = o.teeth || '#f1ecda';
    for (let i = -7; i <= 7; i++) { const tx = cx + i * 22; ctx.beginPath(); ctx.moveTo(tx - 10, cy + 74); ctx.lineTo(tx, cy + 74 + (16 + Math.random() * 12)); ctx.lineTo(tx + 10, cy + 74); ctx.closePath(); ctx.fill(); }
    for (let i = -7; i <= 7; i++) { const tx = cx + i * 22; ctx.beginPath(); ctx.moveTo(tx - 10, cy + 158); ctx.lineTo(tx, cy + 158 - (14 + Math.random() * 12)); ctx.lineTo(tx + 10, cy + 158); ctx.closePath(); ctx.fill(); }
  } else {
    for (let i = 0; i < 12; i++) { ctx.fillStyle = 'rgba(0,0,0,0.5)'; ctx.beginPath(); ctx.ellipse(cx, cy + 160, 78 - i * 4, 110 - i * 6, 0, 0, Math.PI * 2); ctx.fill(); }
    ctx.fillStyle = o.teeth || 'rgba(150,140,120,0.7)';
    for (let i = -3; i <= 3; i++) { ctx.beginPath(); ctx.moveTo(cx + i * 20 - 7, cy + 78); ctx.lineTo(cx + i * 20, cy + 105 + Math.random() * 14); ctx.lineTo(cx + i * 20 + 7, cy + 78); ctx.closePath(); ctx.fill(); }
  }

  // skin cracks
  ctx.strokeStyle = 'rgba(10,10,14,0.5)';
  for (let i = 0; i < 40; i++) {
    const a = Math.random() * Math.PI * 2; let x = cx + Math.cos(a) * 190, y = cy + Math.sin(a) * 280;
    ctx.lineWidth = 1 + Math.random() * 2; ctx.beginPath(); ctx.moveTo(x, y);
    for (let j = 0; j < 5; j++) { x += (Math.random() - 0.5) * 60 - Math.cos(a) * 20; y += (Math.random() - 0.5) * 60 - Math.sin(a) * 20; ctx.lineTo(x, y); }
    ctx.stroke();
  }

  if (o.paintExtra) o.paintExtra(ctx, s, cx, cy);
  if (o.tint) { ctx.fillStyle = o.tint; ctx.fillRect(0, 0, s, s); }
  for (let i = 0; i < 4500; i++) { ctx.fillStyle = `rgba(255,255,255,${Math.random() * 0.06})`; ctx.fillRect(Math.random() * s, Math.random() * s, 1.5, 1.5); }
}
function drawScareFace() {
  const c = document.createElement('canvas'); c.width = c.height = 768;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#000'; ctx.fillRect(0, 0, 768, 768);
  paintScare(ctx, 768, level.scareOpts || {});
  return c;
}

function triggerJumpscare() {
  if (S.gameOver) return;
  S.gameOver = true;
  document.exitPointerLock();
  UI.overlay.classList.add('hidden');
  UI.jumpscare.innerHTML = '';
  UI.jumpscare.appendChild(drawScareFace());
  UI.jumpscare.classList.add('show');
  audio.scream();
  setTimeout(() => {
    UI.jumpscare.classList.remove('show');
    UI.finalCount.textContent = S.collected;
    UI.gameover.classList.add('show');
  }, 1700);
}

const creatureApi = { showMessage, triggerJumpscare, audio, setDanger, setDebug, tickHeartbeat: audio.tickHeartbeat };

function toggleDevMode() {
  S.devMode = !S.devMode;
  UI.debug.style.display = S.devMode ? 'block' : 'none';
  setDanger(0);
  showMessage(S.devMode
    ? 'DEV MODE ON — stalker visible, will not chase, time locked to day. Press ` again to exit.'
    : 'DEV MODE OFF — normal play resumes.', 3000);
}

function toggleFlashlight() {
  if (!S.flashlightOn && S.battery <= 1) { showMessage('Flashlight dead — let it recharge.', 1500); return; }
  S.flashlightOn = !S.flashlightOn;
}

// ============================================================
// INPUT
// ============================================================
function startGame() {
  audio.start();
  if (IS_MOBILE) {
    // no pointer lock on touch devices: enter directly + show touch UI
    S.locked = true;
    UI.overlay.classList.add('hidden');
    UI.touchUI.style.display = 'block';
  } else {
    renderer.domElement.requestPointerLock();
  }
}
UI.overlay.addEventListener('click', startGame);
UI.gameover.addEventListener('click', () => location.reload());

document.addEventListener('pointerlockchange', () => {
  if (IS_MOBILE) return;
  S.locked = document.pointerLockElement === renderer.domElement;
  if (!S.gameOver) UI.overlay.classList.toggle('hidden', S.locked);
});
document.addEventListener('mousemove', (e) => {
  if (!S.locked || S.gameOver) return;
  S.yaw -= e.movementX * 0.0022;
  S.pitch -= e.movementY * 0.0022;
  S.pitch = Math.max(-Math.PI / 2 + 0.05, Math.min(Math.PI / 2 - 0.05, S.pitch));
});
document.addEventListener('keydown', (e) => {
  S.keys[e.code] = true;
  if (e.code === 'Backquote') { toggleDevMode(); return; }   // ` toggles dev mode anytime
  if (S.gameOver || !S.locked) return;
  if (e.code === 'KeyE') tryCollect();
  if (e.code === 'KeyC') S.crouching = !S.crouching;
  if (e.code === 'KeyF') toggleFlashlight();
});
document.addEventListener('keyup', (e) => { S.keys[e.code] = false; });

// ---- touch controls (mobile) ----
if (IS_MOBILE) {
  const JOY_R = 55;                 // joystick max travel (px)
  const LOOK_SENS = 0.005;
  let moveId = null, lookId = null, lookX = 0, lookY = 0;
  let lookStartX = 0, lookStartY = 0, lookStartT = 0, lookMoved = false;
  const raycaster = new THREE.Raycaster();
  const ndc = new THREE.Vector2();

  // tap on a mushroom (centered, then tap) collects it; falls back to nearest-in-range
  function tapCollect(x, y) {
    ndc.set((x / innerWidth) * 2 - 1, -(y / innerHeight) * 2 + 1);
    raycaster.setFromCamera(ndc, camera);
    const hits = raycaster.intersectObjects(mushrooms.group.children, true);
    if (hits.length) {
      let o = hits[0].object;
      while (o && o.parent !== mushrooms.group) o = o.parent;
      const m = mushrooms.list.find(e => e.obj === o && !e.collected);
      if (m) {
        const dx = m.obj.position.x - S.player.x, dz = m.obj.position.z - S.player.z;
        const reach = CFG.COLLECT_RADIUS * 2;   // forgiving tap range
        if (dx * dx + dz * dz < reach * reach) { collectOne(m); return; }
      }
    }
    tryCollect();
  }

  const bindButton = (id, onPress, toggle) => {
    const el = document.getElementById(id);
    el.addEventListener('touchstart', (e) => {
      e.preventDefault(); e.stopPropagation();
      if (S.gameOver) return;
      onPress();
      if (toggle) el.classList.toggle('active');
    }, { passive: false });
  };
  bindButton('btn-run',    () => { S.touchRun = !S.touchRun; }, true);
  bindButton('btn-crouch', () => { S.crouching = !S.crouching; }, true);
  bindButton('btn-light',  () => { toggleFlashlight(); document.getElementById('btn-light').classList.toggle('active', S.flashlightOn); }, false);
  bindButton('btn-jump',   () => { S.jumpQueued = true; }, false);
  bindButton('btn-collect', () => tryCollect(), false);

  const setJoy = (cx, cy, tx, ty) => {
    let dx = tx - cx, dy = ty - cy;
    const len = Math.hypot(dx, dy) || 1;
    if (len > JOY_R) { dx = dx / len * JOY_R; dy = dy / len * JOY_R; }
    UI.joyKnob.style.transform = `translate(${dx}px, ${dy}px)`;
    S.touchMove.x = dx / JOY_R;
    S.touchMove.y = -dy / JOY_R;   // up = forward
  };

  document.addEventListener('touchstart', (e) => {
    if (!S.locked || S.gameOver) return;
    e.preventDefault();
    for (const t of e.changedTouches) {
      if (t.clientX < innerWidth * 0.5 && moveId === null) {
        moveId = t.identifier;
        UI.joy.style.display = 'block';
        UI.joy.style.left = t.clientX + 'px';
        UI.joy.style.top = t.clientY + 'px';
        setJoy(t.clientX, t.clientY, t.clientX, t.clientY);
      } else if (lookId === null) {
        lookId = t.identifier; lookX = t.clientX; lookY = t.clientY;
        lookStartX = t.clientX; lookStartY = t.clientY; lookStartT = performance.now(); lookMoved = false;
      }
    }
  }, { passive: false });

  document.addEventListener('touchmove', (e) => {
    if (!S.locked || S.gameOver) return;
    e.preventDefault();
    for (const t of e.changedTouches) {
      if (t.identifier === moveId) {
        const r = UI.joy.getBoundingClientRect();
        setJoy(r.left + r.width / 2, r.top + r.height / 2, t.clientX, t.clientY);
      } else if (t.identifier === lookId) {
        S.yaw -= (t.clientX - lookX) * LOOK_SENS;
        S.pitch -= (t.clientY - lookY) * LOOK_SENS;
        S.pitch = Math.max(-Math.PI / 2 + 0.05, Math.min(Math.PI / 2 - 0.05, S.pitch));
        lookX = t.clientX; lookY = t.clientY;
        if (Math.hypot(t.clientX - lookStartX, t.clientY - lookStartY) > 10) lookMoved = true;
      }
    }
  }, { passive: false });

  const endTouch = (e) => {
    for (const t of e.changedTouches) {
      if (t.identifier === moveId) { moveId = null; UI.joy.style.display = 'none'; S.touchMove.x = S.touchMove.y = 0; }
      else if (t.identifier === lookId) {
        if (!lookMoved && performance.now() - lookStartT < 300) tapCollect(t.clientX, t.clientY);
        lookId = null;
      }
    }
  };
  document.addEventListener('touchend', endTouch);
  document.addEventListener('touchcancel', endTouch);

  // swap overlay copy for touch
  document.querySelector('#overlay .start').textContent = 'TAP TO ENTER THE FOREST';
}

function collectOne(m) {
  if (m.collected) return;
  m.collected = true; mushrooms.group.remove(m.obj);
  S.collected++; UI.count.textContent = S.collected; audio.collect();
  if (S.collected === CFG.MUSHROOM_TOTAL) { S.won = true; showMessage(level.winMessage || '✨ All gathered. You made it out. ✨', 4000); document.exitPointerLock(); setTimeout(() => { if (UI.win) UI.win.style.display = 'flex'; }, 1500); }
  else showMessage(`${level.itemName || 'Item'} found — ${CFG.MUSHROOM_TOTAL - S.collected} remain`, 2200);
  if (!S.won && S.collected === Math.ceil(CFG.MUSHROOM_TOTAL * 0.7)) showMessage('It can feel you now — it is circling closer.', 3400);
}
function tryCollect() {
  for (const m of mushrooms.list) {
    if (m.collected) continue;
    const dx = m.obj.position.x - S.player.x, dz = m.obj.position.z - S.player.z;
    if (dx * dx + dz * dz < CFG.COLLECT_RADIUS * CFG.COLLECT_RADIUS) { collectOne(m); return; }
  }
}

// ============================================================
// DAY/NIGHT — delegated to the level (sets S.nightFactor + lights/fog)
// The level may use UI.daynight / showMessage via ctx.ui (set below).
// ============================================================
function updateDayNight(dt) { level.updateAmbience(dt, ctx); }

// ============================================================
// PLAYER MOVEMENT
// ============================================================
const fwd = new THREE.Vector3(), right = new THREE.Vector3(), move = new THREE.Vector3(), camDir = new THREE.Vector3();
S.player.y = Noise.height(S.player.x, S.player.z) + CFG.EYE_HEIGHT;

function updatePlayer(dt) {
  if (!S.locked || S.gameOver) return;

  const eyeHNow = S.crouching ? CFG.CROUCH_HEIGHT : CFG.EYE_HEIGHT;
  const feetY = S.player.y - eyeHNow;   // for climb checks: are we above an object's top?

  fwd.set(-Math.sin(S.yaw), 0, -Math.cos(S.yaw));
  right.set(Math.cos(S.yaw), 0, -Math.sin(S.yaw));
  // combine keyboard + touch-joystick into forward/strafe amounts
  let f = 0, s = 0;
  if (S.keys['KeyW']) f += 1;
  if (S.keys['KeyS']) f -= 1;
  if (S.keys['KeyD']) s += 1;
  if (S.keys['KeyA']) s -= 1;
  f += S.touchMove.y;
  s += S.touchMove.x;
  move.set(0, 0, 0).addScaledVector(fwd, f).addScaledVector(right, s);
  const isMoving = move.lengthSq() > 0.0004;

  const wantRun = (S.keys['ShiftLeft'] || S.keys['ShiftRight'] || S.touchRun) && !S.crouching && !S.exhausted;
  const isRunning = wantRun && isMoving;

  if (isRunning) { S.stamina -= 22 * dt; if (S.stamina <= 0) { S.stamina = 0; S.exhausted = true; } }
  else { S.stamina = Math.min(100, S.stamina + 30 * dt); if (S.stamina > 25) S.exhausted = false; }
  UI.staminaBar.style.width = S.stamina + '%';
  UI.staminaBar.classList.toggle('low', S.stamina < 30);

  // flashlight battery: drains while on, slowly recharges while off
  if (S.flashlightOn) {
    S.battery -= CFG.FLASHLIGHT_DRAIN * dt;
    if (S.battery <= 0) { S.battery = 0; S.flashlightOn = false; showMessage('Your flashlight dies.', 2000); }
  } else {
    S.battery = Math.min(100, S.battery + CFG.FLASHLIGHT_RECHARGE * dt);
  }
  UI.batteryBar.style.width = S.battery + '%';
  UI.batteryBar.classList.toggle('low', S.battery < 25);

  const speed = S.crouching ? CFG.CROUCH_SPEED : (isRunning ? CFG.RUN_SPEED : CFG.WALK_SPEED);
  if (isMoving) {
    move.normalize().multiplyScalar(speed * dt);
    const PR = 0.35, b = CFG.WORLD_SIZE * 0.5 - 0.6;
    const STEP = 0.25;   // feet within this of the top = treat as standing on it, not a wall
    const hits = (x, z) => {
      for (const c of world.colliders) {
        const dx = x - c.x, dz = z - c.z, rr = c.r + PR;
        if (dx * dx + dz * dz < rr * rr) {
          if (c.top != null && feetY >= c.top - STEP) continue;   // on top / above it → walk freely
          return true;                                            // below the top → solid wall
        }
      }
      for (const w of world.walls) { if (x > w.minx - PR && x < w.maxx + PR && z > w.minz - PR && z < w.maxz + PR) return true; }
      return false;
    };
    let nx = Math.max(-b, Math.min(b, S.player.x + move.x));
    let nz = Math.max(-b, Math.min(b, S.player.z + move.z));
    if (!hits(nx, nz)) { S.player.x = nx; S.player.z = nz; }
    else if (!hits(nx, S.player.z)) S.player.x = nx;   // slide along walls
    else if (!hits(S.player.x, nz)) S.player.z = nz;
    S.bobPhase += dt * (isRunning ? 11 : S.crouching ? 5 : 7.5);
  }

  S.playerNoise = !isMoving ? 0.15 : S.crouching ? 0.25 : isRunning ? 1.0 : 0.6;

  S.isHidden = false;
  if (S.crouching) {
    for (const b of world.bushPositions) {
      const dx = S.player.x - b.x, dz = S.player.z - b.z;
      if (dx * dx + dz * dz < 2.1 * 2.1) { S.isHidden = true; break; }
    }
  }
  UI.hiddenTag.style.display = S.isHidden ? 'block' : 'none';

  const groundY = Noise.height(S.player.x, S.player.z);
  // stand on a climbable object's top if we're over its footprint and our feet have cleared it
  let standY = groundY;
  const FP = 0.35;
  for (const c of world.colliders) {
    if (c.top == null || c.top <= standY) continue;
    const dx = S.player.x - c.x, dz = S.player.z - c.z, rr = c.r + FP;
    if (dx * dx + dz * dz < rr * rr && feetY >= c.top - 0.5) standY = c.top;
  }
  const eyeH = S.crouching ? CFG.CROUCH_HEIGHT : CFG.EYE_HEIGHT;
  const bob = Math.sin(S.bobPhase) * (isMoving ? 0.055 : 0);
  const floorY = standY + eyeH + bob;
  if ((S.keys['Space'] || S.jumpQueued) && S.onGround && !S.crouching) { S.vy = CFG.JUMP_SPEED; S.onGround = false; }
  S.jumpQueued = false;   // one-shot: consume the touch-jump request each frame
  S.vy -= CFG.GRAVITY * dt;
  S.player.y += S.vy * dt;
  if (S.player.y <= floorY) { S.player.y = floorY; S.vy = 0; S.onGround = true; }   // landed / on terrain

  let near = false;
  for (const m of mushrooms.list) {
    if (m.collected) continue;
    const dx = m.obj.position.x - S.player.x, dz = m.obj.position.z - S.player.z;
    if (dx * dx + dz * dz < CFG.COLLECT_RADIUS * CFG.COLLECT_RADIUS) { near = true; break; }
  }
  UI.prompt.textContent = IS_MOBILE ? 'Tap to collect' : 'Press E to collect';
  UI.prompt.style.display = near ? 'block' : 'none';
}

// ============================================================
// MAIN LOOP
// ============================================================
const clock = new THREE.Clock();
function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), 0.05);
  const t = clock.elapsedTime;
  const gdt = (S.locked && !S.gameOver) ? dt : 0;   // freeze sim when unfocused

  updateDayNight(gdt);
  updatePlayer(dt);

  camera.position.copy(S.player);
  camera.rotation.set(0, 0, 0);
  camera.rotateY(S.yaw);
  camera.rotateX(S.pitch);

  flashlight.intensity = S.flashlightOn ? 90 : 0;
  flashlight.position.copy(camera.position);
  camera.getWorldDirection(camDir);
  flashlight.target.position.copy(camera.position).addScaledVector(camDir, 10);

  creature.update(gdt, t, creatureApi);
  world.update(t);
  mushrooms.update(t);

  postfx.render(t);
}
animate();

addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
  postfx.setSize(innerWidth, innerHeight);
});

}   // end runGame(level)