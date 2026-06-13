import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { SSAOPass } from 'three/addons/postprocessing/SSAOPass.js';
import { SMAAPass } from 'three/addons/postprocessing/SMAAPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

// ============================================================
// CONFIG — all tunable numbers in one place
// ============================================================
const CFG = {
  WORLD_SIZE: 360,
  TREE_COUNT: 900,
  GRASS_COUNT: 24000,
  ROCK_COUNT: 120,
  FERN_COUNT: 800,
  BUSH_COUNT: 80,
  LOG_COUNT: 30,
  MUSHROOM_TOTAL: 10,
  FIREFLY_COUNT: 140,
  DUST_COUNT: 300,
  EYE_HEIGHT: 1.7,
  CROUCH_HEIGHT: 0.95,
  WALK_SPEED: 4.2,
  RUN_SPEED: 8.5,
  CROUCH_SPEED: 2.0,
  COLLECT_RADIUS: 3.2,
  DAY_LENGTH: 240,
  ENEMY_SPEED_STALK: 3.2,
  ENEMY_SPEED_CHASE: 6.4,
  CATCH_DISTANCE: 1.7,
  ENABLE_SSAO: false,
  // --- custom stalker model (export from Blender as glTF) ---
  STALKER_MODEL: 'models/stalker.glb',  // drop your file here; falls back to procedural if missing
  STALKER_SCALE: 1.0,                   // tweak so model is ~3 units tall
  STALKER_YAW: 0,                       // radians, if the model faces the wrong way
};

// ============================================================
// MOBILE — detect touch devices, scale down scene for performance
// ============================================================
const IS_MOBILE = matchMedia('(pointer: coarse)').matches || /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent);
if (IS_MOBILE) {
  Object.assign(CFG, {
    TREE_COUNT: 350, GRASS_COUNT: 6000, FERN_COUNT: 300,
    BUSH_COUNT: 55, ROCK_COUNT: 70, FIREFLY_COUNT: 70, DUST_COUNT: 120,
  });
}

// ============================================================
// STATE — single mutable bag shared across systems
// ============================================================
const S = {
  player: new THREE.Vector3(0, 0, 20),
  yaw: 0, pitch: 0,
  keys: {},
  locked: false, gameOver: false, won: false,
  crouching: false, isHidden: false, flashlightOn: false,
  stamina: 100, exhausted: false,
  playerNoise: 0,
  collected: 0,
  timeOfDay: 0.40, nightFactor: 0, wasNight: false,
  bobPhase: 0,
  devMode: false,
  touchMove: { x: 0, y: 0 }, touchRun: false,   // virtual joystick + run button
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
    const nx = x * 0.012, nz = z * 0.012;
    let h = fbm(nx, nz, 5) * 14 - 7;
    h += fbm(nx * 4, nz * 4, 3) * 1.2;
    const d = Math.sqrt(x * x + z * z) / (CFG.WORLD_SIZE * 0.55);
    h += Math.pow(Math.max(0, d - 0.7), 2) * 40;
    return h;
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

function createTextures() {
  // ground albedo
  const groundC = makeCanvas(1024, (ctx, s) => {
    ctx.fillStyle = '#3a3225'; ctx.fillRect(0, 0, s, s);
    for (let i = 0; i < 9000; i++) {
      const x = Math.random() * s, y = Math.random() * s, r = 2 + Math.random() * 9, t = Math.random();
      let col;
      if (t < 0.40)      col = `rgba(${42 + Math.random()*22|0}, ${56 + Math.random()*26|0}, ${24 + Math.random()*14|0}, 0.30)`;
      else if (t < 0.72) col = `rgba(${58 + Math.random()*24|0}, ${46 + Math.random()*18|0}, ${30 + Math.random()*12|0}, 0.32)`;
      else if (t < 0.90) col = `rgba(${30 + Math.random()*14|0}, ${26 + Math.random()*12|0}, ${18 + Math.random()*8|0}, 0.34)`;
      else               col = `rgba(${96 + Math.random()*40|0}, ${82 + Math.random()*28|0}, ${48 + Math.random()*16|0}, 0.22)`;
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.ellipse(x, y, r, r * (0.5 + Math.random() * 0.5), Math.random() * Math.PI, 0, Math.PI * 2);
      ctx.fill();
    }
    for (let i = 0; i < 700; i++) {
      const x = Math.random() * s, y = Math.random() * s;
      ctx.save(); ctx.translate(x, y); ctx.rotate(Math.random() * Math.PI * 2);
      ctx.fillStyle = `rgba(${90 + Math.random()*50|0}, ${70 + Math.random()*35|0}, ${30 + Math.random()*15|0}, 0.30)`;
      ctx.beginPath(); ctx.ellipse(0, 0, 5 + Math.random() * 4, 2 + Math.random() * 2, 0, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }
  });
  // ground height (for normals): soft lumps + leaf bumps
  const groundH = makeCanvas(512, (ctx, s) => {
    ctx.fillStyle = '#808080'; ctx.fillRect(0, 0, s, s);
    for (let i = 0; i < 2600; i++) {
      const x = Math.random() * s, y = Math.random() * s, r = 4 + Math.random() * 26;
      const g = ctx.createRadialGradient(x, y, 0, x, y, r);
      const v = 90 + Math.random() * 90 | 0;
      g.addColorStop(0, `rgba(${v},${v},${v},0.5)`);
      g.addColorStop(1, 'rgba(128,128,128,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
    }
  });

  // bark albedo
  const barkC = makeCanvas(512, (ctx, s) => {
    ctx.fillStyle = '#4a3b2a'; ctx.fillRect(0, 0, s, s);
    for (let i = 0; i < 220; i++) {
      const x = Math.random() * s, w = 3 + Math.random() * 14;
      ctx.fillStyle = Math.random() < 0.5
        ? `rgba(${28 + Math.random()*18|0}, ${22 + Math.random()*12|0}, ${14 + Math.random()*8|0}, 0.55)`
        : `rgba(${88 + Math.random()*30|0}, ${70 + Math.random()*22|0}, ${48 + Math.random()*14|0}, 0.35)`;
      ctx.fillRect(x, 0, w, s);
    }
    for (let i = 0; i < 90; i++) {
      ctx.strokeStyle = `rgba(20, 15, 10, ${0.2 + Math.random() * 0.3})`;
      ctx.lineWidth = 1 + Math.random() * 2;
      const y = Math.random() * s, x = Math.random() * s;
      ctx.beginPath(); ctx.moveTo(x, y);
      ctx.lineTo(x + 20 + Math.random() * 50, y + (Math.random() - 0.5) * 14); ctx.stroke();
    }
  });
  // bark height: vertical ridges
  const barkH = makeCanvas(512, (ctx, s) => {
    ctx.fillStyle = '#808080'; ctx.fillRect(0, 0, s, s);
    for (let i = 0; i < 260; i++) {
      const x = Math.random() * s, w = 2 + Math.random() * 12;
      const v = Math.random() < 0.5 ? 40 + Math.random() * 40 : 170 + Math.random() * 70;
      ctx.fillStyle = `rgba(${v|0},${v|0},${v|0},0.5)`;
      ctx.fillRect(x, 0, w, s);
    }
    for (let i = 0; i < 80; i++) {
      ctx.strokeStyle = 'rgba(20,20,20,0.6)'; ctx.lineWidth = 1 + Math.random() * 2;
      const y = Math.random() * s, x = Math.random() * s;
      ctx.beginPath(); ctx.moveTo(x, y);
      ctx.lineTo(x + 20 + Math.random() * 60, y + (Math.random() - 0.5) * 12); ctx.stroke();
    }
  });

  // foliage alpha card (ferns)
  const foliageC = makeCanvas(256, (ctx, s) => {
    ctx.clearRect(0, 0, s, s);
    for (let i = 0; i < 320; i++) {
      const a = Math.random() * Math.PI * 2, d = Math.pow(Math.random(), 0.5) * s * 0.42;
      const x = s / 2 + Math.cos(a) * d, y = s / 2 + Math.sin(a) * d;
      const r = 6 + Math.random() * 16, g = 60 + Math.random() * 70;
      ctx.fillStyle = `rgba(${g * 0.35|0}, ${g|0}, ${g * 0.30|0}, ${0.65 + Math.random() * 0.35})`;
      ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
    }
  });
  // grass blades
  const grassC = makeCanvas(128, (ctx, s) => {
    ctx.clearRect(0, 0, s, s);
    for (let i = 0; i < 14; i++) {
      const x = 8 + Math.random() * (s - 16), w = 2.5 + Math.random() * 3.5;
      const h = s * (0.55 + Math.random() * 0.45), lean = (Math.random() - 0.5) * 26, g = 70 + Math.random() * 80;
      ctx.fillStyle = `rgba(${g * 0.42|0}, ${g|0}, ${g * 0.3|0}, 0.95)`;
      ctx.beginPath(); ctx.moveTo(x - w / 2, s);
      ctx.quadraticCurveTo(x - w / 4 + lean / 2, s - h * 0.6, x + lean, s - h);
      ctx.quadraticCurveTo(x + w / 4 + lean / 2, s - h * 0.6, x + w / 2, s);
      ctx.closePath(); ctx.fill();
    }
  });

  const bark = albedoTex(barkC); bark.repeat.set(2, 4);
  const barkN = normalTex(barkH, 1); barkN.repeat.set(2, 4);
  const foliage = albedoTex(foliageC); foliage.wrapS = foliage.wrapT = THREE.ClampToEdgeWrapping;
  const grass = albedoTex(grassC); grass.wrapS = grass.wrapT = THREE.ClampToEdgeWrapping;

  return {
    ground: albedoTex(groundC, 28),
    groundN: normalTex(groundH, 28, 1.6),
    bark, barkN, foliage, grass,
  };
}

// ============================================================
// RENDERER / SCENE / CAMERA
// ============================================================
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setSize(innerWidth, innerHeight);
renderer.setPixelRatio(Math.min(devicePixelRatio, IS_MOBILE ? 1.5 : 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.0;
renderer.outputColorSpace = THREE.SRGBColorSpace;
document.body.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.fog = new THREE.FogExp2(0x9db896, 0.011);
scene.background = new THREE.Color(0x9db896);

const camera = new THREE.PerspectiveCamera(70, innerWidth / innerHeight, 0.1, 600);

const TEX = createTextures();

// ============================================================
// LIGHTS
// ============================================================
const hemi = new THREE.HemisphereLight(0xbfd8c2, 0x3a4a2c, 0.75);
scene.add(hemi);

const sun = new THREE.DirectionalLight(0xfff2d0, 2.6);
sun.position.set(60, 90, 30);
sun.castShadow = true;
sun.shadow.mapSize.set(IS_MOBILE ? 1024 : 2048, IS_MOBILE ? 1024 : 2048);
sun.shadow.camera.near = 10;
sun.shadow.camera.far = 250;
sun.shadow.camera.left = -70; sun.shadow.camera.right = 70;
sun.shadow.camera.top = 70; sun.shadow.camera.bottom = -70;
sun.shadow.bias = -0.0006;
scene.add(sun, sun.target);

const flashlight = new THREE.SpotLight(0xfff4d8, 0, 45, 0.42, 0.45, 1.4);
scene.add(flashlight, flashlight.target);

// ============================================================
// SKY DOME — gradient + sun/moon + stars
// ============================================================
const PAL = {
  day:   { top: 0x6fa8d8, hor: 0xcfdcc4, fog: 0x9db896, sun: 0xfff2d0, sunI: 2.6,  hemiI: 0.75, fogD: 0.011, hemiSky: 0xbfd8c2, hemiGnd: 0x3a4a2c },
  dusk:  { top: 0x3a3f6e, hor: 0xd8824a, fog: 0x6e5c50, sun: 0xff9a40, sunI: 1.1,  hemiI: 0.35, fogD: 0.013, hemiSky: 0x8a7a90, hemiGnd: 0x2a2a20 },
  night: { top: 0x04060d, hor: 0x0a1220, fog: 0x05080d, sun: 0x8fa8d0, sunI: 0.22, hemiI: 0.07, fogD: 0.019, hemiSky: 0x16203a, hemiGnd: 0x040608 },
};
// pre-build THREE.Color instances per palette entry
for (const k in PAL) for (const c of ['top', 'hor', 'fog', 'sun', 'hemiSky', 'hemiGnd']) PAL[k][c] = new THREE.Color(PAL[k][c]);

const skyMat = new THREE.ShaderMaterial({
  side: THREE.BackSide, depthWrite: false, fog: false,
  uniforms: {
    topColor: { value: PAL.day.top.clone() },
    horizonColor: { value: PAL.day.hor.clone() },
    sunDir: { value: new THREE.Vector3(0, 1, 0) },
    moonDir: { value: new THREE.Vector3(0, -1, 0) },
    sunColor: { value: new THREE.Color(0xfff0c0) },
    nightFactor: { value: 0 },
  },
  vertexShader: `
    varying vec3 vDir;
    void main() { vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: `
    varying vec3 vDir;
    uniform vec3 topColor, horizonColor, sunDir, moonDir, sunColor;
    uniform float nightFactor;
    float h21(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7)))*43758.5453); }
    void main(){
      vec3 d = normalize(vDir);
      float h = clamp(d.y, 0.0, 1.0);
      vec3 col = mix(horizonColor, topColor, pow(h, 0.55));
      float sd = max(dot(d, sunDir), 0.0);
      col += sunColor * pow(sd, 220.0) * 1.6 * (1.0 - nightFactor);
      col += sunColor * pow(sd, 7.0) * 0.22 * (1.0 - nightFactor);
      float md = max(dot(d, moonDir), 0.0);
      col += vec3(0.85,0.9,1.0) * pow(md, 900.0) * 1.4 * nightFactor;
      col += vec3(0.5,0.6,0.8) * pow(md, 16.0) * 0.10 * nightFactor;
      vec2 sp = d.xz / (d.y + 1.25);
      vec2 cell = floor(sp * 160.0);
      float star = step(0.9965, h21(cell)) * nightFactor * clamp(d.y*2.0, 0.0, 1.0);
      col += vec3(star * (0.4 + 0.6*h21(cell+7.0)));
      gl_FragColor = vec4(col, 1.0);
    }`,
});
scene.add(new THREE.Mesh(new THREE.SphereGeometry(500, 32, 16), skyMat));

// ============================================================
// TERRAIN
// ============================================================
function createTerrain() {
  const segs = 220;
  const geo = new THREE.PlaneGeometry(CFG.WORLD_SIZE * 1.6, CFG.WORLD_SIZE * 1.6, segs, segs);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  const mossy = new THREE.Color(0x5a7040), earthy = new THREE.Color(0x6b5d42), dark = new THREE.Color(0x3d4a2e);
  const tmp = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i);
    pos.setY(i, Noise.height(x, z));
    const n = Noise.fbm(x * 0.03 + 50, z * 0.03 + 50, 3);
    tmp.copy(n < 0.45 ? dark : n < 0.7 ? mossy : earthy);
    tmp.lerp(mossy, Noise.fbm(x * 0.1, z * 0.1, 2) * 0.5);
    colors[i * 3] = tmp.r; colors[i * 3 + 1] = tmp.g; colors[i * 3 + 2] = tmp.b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({
    map: TEX.ground, normalMap: TEX.groundN, normalScale: new THREE.Vector2(0.7, 0.7),
    vertexColors: true, roughness: 0.95, metalness: 0,
  }));
  mesh.receiveShadow = true;
  scene.add(mesh);
}
createTerrain();

// ============================================================
// VEGETATION + PROPS  (returns runtime handles)
// ============================================================
function createWorld() {
  const treePositions = [];
  const bushPositions = [];
  const colliders = [];   // {x, z, r} solid footprints blocking player movement

  // shared ruffled blob for canopy + bushes (smooth-shaded for softer look)
  const blobGeo = new THREE.IcosahedronGeometry(2.4, 1);
  {
    const p = blobGeo.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const v = new THREE.Vector3(p.getX(i), p.getY(i), p.getZ(i));
      v.multiplyScalar(0.75 + Noise.hash(v.x * 13.7, v.y * 9.1 + v.z * 5.3) * 0.5);
      p.setXYZ(i, v.x, v.y * 1.15, v.z);
    }
    blobGeo.computeVertexNormals();
  }

  // --- trees ---
  const trunkGeo = new THREE.CylinderGeometry(0.22, 0.45, 7, 8);
  trunkGeo.translate(0, 3.5, 0);
  const trunkMat = new THREE.MeshStandardMaterial({
    map: TEX.bark, normalMap: TEX.barkN, normalScale: new THREE.Vector2(1, 1),
    roughness: 0.9, color: 0xb8a890,
  });
  const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, CFG.TREE_COUNT);
  trunks.castShadow = trunks.receiveShadow = true;

  const foliageMatLow = new THREE.MeshStandardMaterial({ color: 0x2f4d22, roughness: 0.85, emissive: 0x0a1505, emissiveIntensity: 0.4 });
  const foliageMatHigh = new THREE.MeshStandardMaterial({ color: 0x456b2d, roughness: 0.8, emissive: 0x12200a, emissiveIntensity: 0.4 });
  const foliageLow = new THREE.InstancedMesh(blobGeo, foliageMatLow, CFG.TREE_COUNT);
  const foliageHigh = new THREE.InstancedMesh(blobGeo, foliageMatHigh, CFG.TREE_COUNT);
  foliageLow.castShadow = foliageHigh.castShadow = true;

  const col = new THREE.Color();
  for (let i = 0; i < CFG.TREE_COUNT; i++) {
    const p = Noise.spot(7);
    const scale = 0.7 + Math.random() * 1.3;
    dummy.position.copy(p);
    dummy.rotation.set((Math.random() - 0.5) * 0.07, Math.random() * Math.PI * 2, (Math.random() - 0.5) * 0.05);
    dummy.scale.setScalar(scale);
    dummy.updateMatrix(); trunks.setMatrixAt(i, dummy.matrix);

    dummy.position.set(p.x + (Math.random() - 0.5) * 1.2, p.y + (4.4 + Math.random()) * scale, p.z + (Math.random() - 0.5) * 1.2);
    dummy.scale.set(scale * (0.9 + Math.random() * 0.5), scale * (0.8 + Math.random() * 0.4), scale * (0.9 + Math.random() * 0.5));
    dummy.rotation.set(0, Math.random() * Math.PI, 0);
    dummy.updateMatrix(); foliageLow.setMatrixAt(i, dummy.matrix);
    col.setHSL(0.26 + Math.random() * 0.06, 0.42 + Math.random() * 0.2, 0.22 + Math.random() * 0.10);
    foliageLow.setColorAt(i, col);

    dummy.position.set(p.x + (Math.random() - 0.5), p.y + (6.2 + Math.random() * 1.4) * scale, p.z + (Math.random() - 0.5));
    dummy.scale.set(scale * (0.6 + Math.random() * 0.4), scale * (0.55 + Math.random() * 0.35), scale * (0.6 + Math.random() * 0.4));
    dummy.updateMatrix(); foliageHigh.setMatrixAt(i, dummy.matrix);
    col.setHSL(0.25 + Math.random() * 0.07, 0.45 + Math.random() * 0.2, 0.26 + Math.random() * 0.12);
    foliageHigh.setColorAt(i, col);

    treePositions.push({ x: p.x, z: p.z, r: 0.5 * scale });
    colliders.push({ x: p.x, z: p.z, r: 0.42 * scale });
  }
  scene.add(trunks, foliageLow, foliageHigh);

  // --- grass (wind sway in vertex shader) ---
  const bladeGeo = new THREE.PlaneGeometry(1, 1); bladeGeo.translate(0, 0.5, 0);
  const grassMat = new THREE.MeshStandardMaterial({
    map: TEX.grass, transparent: true, alphaTest: 0.35, side: THREE.DoubleSide,
    roughness: 1, color: 0xa8c080,
  });
  grassMat.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = { value: 0 };
    grassMat.userData.shader = sh;
    sh.vertexShader = 'uniform float uTime;\n' + sh.vertexShader.replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
       vec4 wp = instanceMatrix * vec4(transformed, 1.0);
       float sway = sin(uTime * 1.6 + wp.x * 0.35 + wp.z * 0.27) * 0.10 * transformed.y;
       transformed.x += sway; transformed.z += sway * 0.6;`
    );
  };
  const grass = new THREE.InstancedMesh(bladeGeo, grassMat, CFG.GRASS_COUNT);
  for (let i = 0; i < CFG.GRASS_COUNT; i++) {
    const p = Noise.spot(2);
    dummy.position.set(p.x, p.y - 0.02, p.z);
    dummy.rotation.set(0, Math.random() * Math.PI, 0);
    const s = 0.5 + Math.random() * 0.9;
    dummy.scale.set(s * (0.8 + Math.random() * 0.6), s, s);
    dummy.updateMatrix(); grass.setMatrixAt(i, dummy.matrix);
    col.setHSL(0.24 + Math.random() * 0.06, 0.4 + Math.random() * 0.25, 0.3 + Math.random() * 0.18);
    grass.setColorAt(i, col);
  }
  scene.add(grass);

  // --- ferns ---
  const fernGeo = new THREE.PlaneGeometry(1.6, 0.8);
  fernGeo.translate(0.7, 0.25, 0); fernGeo.rotateZ(0.45);
  const fernMat = new THREE.MeshStandardMaterial({ map: TEX.foliage, transparent: true, alphaTest: 0.4, side: THREE.DoubleSide, roughness: 1, color: 0x4d7a3a });
  const ferns = new THREE.InstancedMesh(fernGeo, fernMat, CFG.FERN_COUNT * 4);
  let fi = 0;
  for (let i = 0; i < CFG.FERN_COUNT; i++) {
    const p = Noise.spot(3); const baseRot = Math.random() * Math.PI * 2; const s = 0.5 + Math.random() * 0.8;
    for (let j = 0; j < 4; j++) {
      dummy.position.set(p.x, p.y, p.z);
      dummy.rotation.set(0, baseRot + j * Math.PI / 2 + (Math.random() - 0.5), 0);
      dummy.scale.setScalar(s); dummy.updateMatrix(); ferns.setMatrixAt(fi++, dummy.matrix);
    }
  }
  scene.add(ferns);

  // --- hiding bushes ---
  const bushMat = new THREE.MeshStandardMaterial({ color: 0x24381c, roughness: 0.9 });
  const bushes = new THREE.InstancedMesh(blobGeo, bushMat, CFG.BUSH_COUNT);
  bushes.castShadow = bushes.receiveShadow = true;
  for (let i = 0; i < CFG.BUSH_COUNT; i++) {
    const p = Noise.spot(6, CFG.WORLD_SIZE * 0.45);
    dummy.position.set(p.x, p.y + 0.5, p.z);
    dummy.rotation.set(0, Math.random() * Math.PI * 2, 0);
    dummy.scale.set(0.9 + Math.random() * 0.4, 0.55 + Math.random() * 0.2, 0.9 + Math.random() * 0.4);
    dummy.updateMatrix(); bushes.setMatrixAt(i, dummy.matrix);
    col.setHSL(0.27 + Math.random() * 0.05, 0.4 + Math.random() * 0.15, 0.14 + Math.random() * 0.06);
    bushes.setColorAt(i, col);
    bushPositions.push({ x: p.x, z: p.z });
    // small solid core: blocks walking through, but hide-radius (2.1) still reaches it
    colliders.push({ x: p.x, z: p.z, r: 0.7 });
  }
  scene.add(bushes);

  // --- rocks ---
  const rockGeo = new THREE.DodecahedronGeometry(1, 1);
  {
    const p = rockGeo.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const v = new THREE.Vector3(p.getX(i), p.getY(i), p.getZ(i));
      v.multiplyScalar(0.7 + Noise.hash(v.x * 31.7, v.y * 17.3 + v.z * 11.9) * 0.55);
      p.setXYZ(i, v.x, v.y * 0.7, v.z);
    }
    rockGeo.computeVertexNormals();
  }
  const rocks = new THREE.InstancedMesh(rockGeo, new THREE.MeshStandardMaterial({ color: 0x7a7468, roughness: 0.95, flatShading: true }), CFG.ROCK_COUNT);
  rocks.castShadow = rocks.receiveShadow = true;
  for (let i = 0; i < CFG.ROCK_COUNT; i++) {
    const p = Noise.spot(5);
    dummy.position.set(p.x, p.y - 0.15, p.z);
    dummy.rotation.set(Math.random() * 0.4, Math.random() * Math.PI * 2, Math.random() * 0.4);
    const s = 0.3 + Math.pow(Math.random(), 2) * 2.2;
    dummy.scale.set(s * (0.8 + Math.random() * 0.5), s * (0.6 + Math.random() * 0.4), s * (0.8 + Math.random() * 0.5));
    dummy.updateMatrix(); rocks.setMatrixAt(i, dummy.matrix);
    col.setHSL(0.1, 0.04 + Math.random() * 0.08, 0.32 + Math.random() * 0.18);
    rocks.setColorAt(i, col);
    if (s > 0.7) colliders.push({ x: p.x, z: p.z, r: s * 0.8 });   // skip tiny pebbles
  }
  scene.add(rocks);

  // --- fallen logs ---
  const logGeo = new THREE.CylinderGeometry(0.35, 0.42, 6, 8); logGeo.rotateZ(Math.PI / 2);
  const logs = new THREE.InstancedMesh(logGeo, trunkMat.clone(), CFG.LOG_COUNT);
  logs.castShadow = logs.receiveShadow = true;
  for (let i = 0; i < CFG.LOG_COUNT; i++) {
    const p = Noise.spot(8);
    dummy.position.set(p.x, p.y + 0.25, p.z);
    dummy.rotation.set((Math.random() - 0.5) * 0.2, Math.random() * Math.PI * 2, (Math.random() - 0.5) * 0.15);
    dummy.scale.setScalar(0.7 + Math.random() * 0.9);
    dummy.updateMatrix(); logs.setMatrixAt(i, dummy.matrix);
  }
  scene.add(logs);

  // --- fireflies ---
  const ffGeo = new THREE.BufferGeometry();
  const ffPos = new Float32Array(CFG.FIREFLY_COUNT * 3);
  const ffSeed = new Float32Array(CFG.FIREFLY_COUNT);
  const ffBase = [];
  for (let i = 0; i < CFG.FIREFLY_COUNT; i++) {
    const p = Noise.spot(5); ffBase.push(p);
    ffPos[i * 3] = p.x; ffPos[i * 3 + 1] = p.y + 1 + Math.random() * 2.5; ffPos[i * 3 + 2] = p.z;
    ffSeed[i] = Math.random() * 100;
  }
  ffGeo.setAttribute('position', new THREE.BufferAttribute(ffPos, 3));
  const ffMat = new THREE.PointsMaterial({ color: 0xd8ffa0, size: 0.16, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false });
  const fireflies = new THREE.Points(ffGeo, ffMat);
  scene.add(fireflies);

  // --- dust motes near camera ---
  const dustGeo = new THREE.BufferGeometry();
  const dustPos = new Float32Array(CFG.DUST_COUNT * 3);
  for (let i = 0; i < CFG.DUST_COUNT; i++) {
    dustPos[i * 3] = (Math.random() - 0.5) * 30;
    dustPos[i * 3 + 1] = Math.random() * 8;
    dustPos[i * 3 + 2] = (Math.random() - 0.5) * 30;
  }
  dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
  const dust = new THREE.Points(dustGeo, new THREE.PointsMaterial({ color: 0xfff8e0, size: 0.035, transparent: true, opacity: 0.45, blending: THREE.AdditiveBlending, depthWrite: false }));
  scene.add(dust);

  function update(t) {
    if (grassMat.userData.shader) grassMat.userData.shader.uniforms.uTime.value = t;
    const arr = ffGeo.attributes.position.array;
    for (let i = 0; i < CFG.FIREFLY_COUNT; i++) {
      const s = ffSeed[i];
      arr[i * 3]     = ffBase[i].x + Math.sin(t * 0.4 + s) * 2.2;
      arr[i * 3 + 1] = ffBase[i].y + 1.6 + Math.sin(t * 0.7 + s * 2.1) * 0.9;
      arr[i * 3 + 2] = ffBase[i].z + Math.cos(t * 0.33 + s * 1.3) * 2.2;
    }
    ffGeo.attributes.position.needsUpdate = true;
    ffMat.opacity = S.nightFactor * (0.55 + Math.sin(t * 1.7) * 0.3);
    dust.position.set(S.player.x, Noise.height(S.player.x, S.player.z), S.player.z);
    dust.rotation.y = t * 0.01;
  }

  return { treePositions, bushPositions, colliders, update };
}
const world = createWorld();

// ============================================================
// MUSHROOMS — collectibles with beacon beams
// ============================================================
function createMushrooms() {
  const list = [];
  const group = new THREE.Group();
  scene.add(group);
  const beamGeo = new THREE.CylinderGeometry(0.45, 0.85, 34, 10, 1, true);
  beamGeo.translate(0, 17, 0);

  for (let i = 0; i < CFG.MUSHROOM_TOTAL; i++) {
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
    g.userData = { cap, light, beam };
    g.position.copy(Noise.spot(12, CFG.WORLD_SIZE * 0.34));
    group.add(g);
    list.push({ obj: g, collected: false });
  }

  function update(t) {
    for (const m of list) {
      if (m.collected) continue;
      const pulse = 1.0 + Math.sin(t * 2.4 + m.obj.position.x) * 0.45;
      m.obj.userData.cap.material.emissiveIntensity = pulse + S.nightFactor * 0.8;
      m.obj.userData.light.intensity = 3 + pulse * 2 + S.nightFactor * 3;
      m.obj.userData.beam.material.opacity = 0.10 + S.nightFactor * 0.14 + Math.sin(t * 1.8 + m.obj.position.z) * 0.04;
      m.obj.rotation.y = t * 0.4;
    }
  }
  return { list, group, update };
}
const mushrooms = createMushrooms();

// ============================================================
// CREATURE — model + stalk/chase/search AI
// ============================================================
function createCreature() {
  const enemy = new THREE.Group();
  const skin = new THREE.MeshStandardMaterial({ color: 0x0a0a0c, roughness: 0.95 });
  const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.34, 1.7, 4, 10), skin); body.position.y = 1.55;
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.27, 12, 10), skin); head.position.set(0, 2.75, 0.06); head.scale.set(0.85, 1.25, 0.9);
  const armGeo = new THREE.CylinderGeometry(0.06, 0.045, 1.5, 6);
  const armL = new THREE.Mesh(armGeo, skin); armL.position.set(-0.42, 1.45, 0); armL.rotation.z = 0.12;
  const armR = new THREE.Mesh(armGeo, skin); armR.position.set(0.42, 1.45, 0); armR.rotation.z = -0.12;
  const eyeMat = new THREE.MeshBasicMaterial({ color: 0xe8f4ff, fog: false });
  const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 8), eyeMat); eyeL.position.set(-0.09, 2.82, 0.26);
  const eyeR = eyeL.clone(); eyeR.position.x = 0.09;
  const eyeGlow = new THREE.PointLight(0xbfd8ff, 1.5, 6, 2); eyeGlow.position.set(0, 2.8, 0.3);
  enemy.add(body, head, armL, armR, eyeL, eyeR, eyeGlow);
  enemy.traverse(o => { if (o.isMesh) o.castShadow = true; });
  enemy.visible = false;
  scene.add(enemy);

  // --- optional custom model from Blender (models/stalker.glb) ---
  // Procedural body above is the fallback/stand-in; if a glTF loads, it replaces it.
  const proceduralParts = [body, head, armL, armR, eyeL, eyeR, eyeGlow];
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
  new GLTFLoader().load(
    CFG.STALKER_MODEL,
    (gltf) => {
      const model = gltf.scene;
      model.scale.setScalar(CFG.STALKER_SCALE);
      model.rotation.y = CFG.STALKER_YAW;
      model.traverse(o => { if (o.isMesh) { o.castShadow = true; o.frustumCulled = false; } });
      enemy.add(model);
      proceduralParts.forEach(p => { p.visible = false; });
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
    detectTimer: 0, loseTimer: 0, retargetTimer: 0, spawnedOnce: false,
  };
  const dir = new THREE.Vector3();
  const ENEMY_RADIUS = 0.5;
  function blockedAt(x, z) {
    for (const c of world.colliders) {
      const dx = x - c.x, dz = z - c.z, rr = c.r + ENEMY_RADIUS;
      if (dx * dx + dz * dz < rr * rr) return true;
    }
    return false;
  }

  function pickStalkTarget() {
    const a = Math.random() * Math.PI * 2, d = 15 + Math.random() * 45;
    ai.target.set(S.player.x + Math.cos(a) * d, 0, S.player.z + Math.sin(a) * d);
  }
  function spawn(api, opts = {}) {
    const a = Math.random() * Math.PI * 2, d = opts.dist != null ? opts.dist : 70 + Math.random() * 30;
    enemy.position.set(S.player.x + Math.cos(a) * d, 0, S.player.z + Math.sin(a) * d);
    enemy.position.y = Noise.height(enemy.position.x, enemy.position.z);
    ai.active = true; ai.state = 'stalk'; ai.detectTimer = 0; ai.retargetTimer = 0;
    pickStalkTarget(); enemy.visible = true;
    if (!opts.silent && !ai.spawnedOnce) { ai.spawnedOnce = true; api.showMessage('Something is out there. RUN or HIDE (crouch in bushes).', 4500); }
  }
  function despawn() { ai.active = false; enemy.visible = false; }

  function update(dt, t, api) {
    if (S.won) { despawn(); hideDebug(); return; }

    if (S.devMode) {
      // observation mode: always present, wanders, never hunts the player
      if (!ai.active) spawn(api, { silent: true, dist: 18 });
      ai.state = 'stalk'; ai.detectTimer = 0;
    } else {
      if (S.nightFactor > 0.6 && !ai.active && !S.gameOver) spawn(api);
      if (S.nightFactor < 0.25 && ai.active) { despawn(); api.showMessage('Dawn breaks. It retreats... for now.', 3500); }
    }
    if (!ai.active) { api.setDanger(0); hideDebug(); return; }

    const dx = S.player.x - enemy.position.x, dz = S.player.z - enemy.position.z;
    const dist = Math.sqrt(dx * dx + dz * dz);

    let detectR = 10 + S.playerNoise * 30;
    if (S.isHidden) detectR = 2.2;
    if (S.flashlightOn) detectR += 8;

    if (!S.devMode && ai.state !== 'chase') {
      if (dist < detectR) {
        ai.detectTimer += dt;
        if (ai.detectTimer > 0.45) { ai.state = 'chase'; ai.loseTimer = 0; api.audio.growl(); api.showMessage('IT SEES YOU — RUN!', 2000); }
      } else ai.detectTimer = Math.max(0, ai.detectTimer - dt);
    }

    let speed = CFG.ENEMY_SPEED_STALK;
    if (ai.state === 'chase') {
      speed = CFG.ENEMY_SPEED_CHASE;
      const canSee = !S.isHidden && dist < 55;
      if (canSee) { ai.target.set(S.player.x, 0, S.player.z); ai.lastKnown.copy(ai.target); ai.loseTimer = 0; }
      else {
        ai.loseTimer += dt; ai.target.copy(ai.lastKnown);
        if (ai.loseTimer > 3.5) { ai.state = 'search'; ai.retargetTimer = 0; ai.detectTimer = 0; }
      }
      if (dist < CFG.CATCH_DISTANCE && !S.isHidden) { api.triggerJumpscare(); return; }
    } else if (ai.state === 'search') {
      speed = CFG.ENEMY_SPEED_STALK * 1.25;
      ai.retargetTimer -= dt;
      if (ai.retargetTimer <= 0) {
        ai.retargetTimer = 2.5 + Math.random() * 2;
        const a = Math.random() * Math.PI * 2;
        ai.target.set(ai.lastKnown.x + Math.cos(a) * 12, 0, ai.lastKnown.z + Math.sin(a) * 12);
      }
      ai.loseTimer += dt;
      if (ai.loseTimer > 14) { ai.state = 'stalk'; ai.loseTimer = 0; pickStalkTarget(); }
    } else {
      ai.retargetTimer -= dt;
      const tdx = ai.target.x - enemy.position.x, tdz = ai.target.z - enemy.position.z;
      if (tdx * tdx + tdz * tdz < 4 || ai.retargetTimer <= 0) { ai.retargetTimer = 4 + Math.random() * 4; pickStalkTarget(); }
    }

    dir.set(ai.target.x - enemy.position.x, 0, ai.target.z - enemy.position.z);
    const len = dir.length();
    if (len > 0.1) {
      dir.divideScalar(len);
      const stepX = dir.x * speed * dt, stepZ = dir.z * speed * dt;
      const cx = enemy.position.x, cz = enemy.position.z;
      // try full move, else slide along whichever axis is clear
      if (!blockedAt(cx + stepX, cz + stepZ)) {
        enemy.position.x = cx + stepX; enemy.position.z = cz + stepZ;
      } else {
        if (!blockedAt(cx + stepX, cz)) enemy.position.x = cx + stepX;
        if (!blockedAt(enemy.position.x, cz + stepZ)) enemy.position.z = cz + stepZ;
        else if (ai.state === 'stalk') pickStalkTarget();   // wedged while wandering: pick new goal
      }
      const targetRot = Math.atan2(dir.x, dir.z);
      let dr = targetRot - enemy.rotation.y;
      while (dr > Math.PI) dr -= Math.PI * 2;
      while (dr < -Math.PI) dr += Math.PI * 2;
      enemy.rotation.y += dr * Math.min(1, dt * 6);
    }
    enemy.position.y = Noise.height(enemy.position.x, enemy.position.z);

    if (useModel) {
      if (mixer) {
        mixer.update(dt);
        playClip(ai.state === 'chase' ? 'run' : (len > 0.1 ? 'walk' : 'idle'));
      }
    } else {
      // procedural lurch (stand-in body only)
      const animSpeed = ai.state === 'chase' ? 14 : 7;
      const sway = Math.sin(t * animSpeed);
      body.rotation.z = sway * 0.06; body.position.y = 1.55 + Math.abs(sway) * 0.1;
      head.rotation.z = sway * 0.18; head.rotation.x = ai.state === 'chase' ? 0.35 : 0.1;
      armL.rotation.x = sway * 0.5; armR.rotation.x = -sway * 0.5;
    }

    if (!S.devMode && dist < 32) {
      const closeness = 1 - dist / 32;
      api.setDanger(closeness * 0.85);
      api.tickHeartbeat(dt, closeness);
    } else api.setDanger(0);

    if (S.devMode) {
      dbgRing.visible = dbgTarget.visible = true;
      dbgRing.position.set(enemy.position.x, enemy.position.y + 0.1, enemy.position.z);
      dbgRing.scale.setScalar(detectR);
      dbgTarget.position.set(ai.target.x, Noise.height(ai.target.x, ai.target.z) + 0.5, ai.target.z);
      api.setDebug(`DEV MODE  (no chase)\nstate:   ${ai.state}\ndist:    ${dist.toFixed(1)} m\ndetectR: ${detectR.toFixed(1)} m\nnoise:   ${S.playerNoise.toFixed(2)}\nhidden:  ${S.isHidden}`);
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

  function start() {
    if (ctx) return;
    ctx = new (window.AudioContext || window.webkitAudioContext)();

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

    const chirp = () => {
      if (!ctx) return;
      if (S.nightFactor < 0.4 && !S.gameOver) {
        const t = ctx.currentTime, o = ctx.createOscillator(), g = ctx.createGain();
        const f = 2200 + Math.random() * 1800; o.frequency.setValueAtTime(f, t);
        const n = 2 + (Math.random() * 4 | 0);
        for (let i = 0; i < n; i++) {
          const tt = t + i * 0.09;
          o.frequency.setValueAtTime(f + Math.random() * 500, tt);
          o.frequency.exponentialRampToValueAtTime(f * (0.7 + Math.random() * 0.4), tt + 0.07);
          g.gain.setValueAtTime(0, tt); g.gain.linearRampToValueAtTime(0.025 + Math.random() * 0.02, tt + 0.015);
          g.gain.exponentialRampToValueAtTime(0.0001, tt + 0.08);
        }
        o.connect(g).connect(ctx.destination); o.start(t); o.stop(t + n * 0.09 + 0.1);
      }
      setTimeout(chirp, 1500 + Math.random() * 6000);
    };
    setTimeout(chirp, 800);

    const cricket = () => {
      if (!ctx) return;
      if (S.nightFactor > 0.6 && !S.gameOver) {
        const t = ctx.currentTime, o = ctx.createOscillator(), g = ctx.createGain();
        o.frequency.value = 4200 + Math.random() * 600;
        for (let i = 0; i < 6; i++) { const tt = t + i * 0.055; g.gain.setValueAtTime(0, tt); g.gain.linearRampToValueAtTime(0.008, tt + 0.01); g.gain.linearRampToValueAtTime(0, tt + 0.045); }
        o.connect(g).connect(ctx.destination); o.start(t); o.stop(t + 0.4);
      }
      setTimeout(cricket, 600 + Math.random() * 2500);
    };
    setTimeout(cricket, 2000);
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

  return { start, collect, tickHeartbeat, growl, scream };
}
const audio = createAudio();

// ============================================================
// POST-PROCESSING — SSAO + Bloom + grade + SMAA + ACES output
// ============================================================
function createPostFX() {
  const composer = new EffectComposer(renderer);
  const size = new THREE.Vector2(innerWidth, innerHeight);

  if (CFG.ENABLE_SSAO) {
    const ssao = new SSAOPass(scene, camera, innerWidth, innerHeight);
    ssao.kernelRadius = 0.9;
    ssao.minDistance = 0.002;
    ssao.maxDistance = 0.08;
    composer.addPass(ssao);
  } else {
    composer.addPass(new RenderPass(scene, camera));
  }

  const bloom = new UnrealBloomPass(size.clone(), 0.55, 0.6, 0.85);
  composer.addPass(bloom);

  const grade = new ShaderPass({
    uniforms: {
      tDiffuse: { value: null }, uTime: { value: 0 },
      uVig: { value: 1.15 }, uGrain: { value: 0.05 }, uContrast: { value: 1.05 }, uSat: { value: 1.12 },
    },
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
    fragmentShader: `
      varying vec2 vUv; uniform sampler2D tDiffuse;
      uniform float uTime, uVig, uGrain, uContrast, uSat;
      void main(){
        vec4 c = texture2D(tDiffuse, vUv);
        c.rgb = (c.rgb - 0.5) * uContrast + 0.5;
        float l = dot(c.rgb, vec3(0.2126, 0.7152, 0.0722));
        c.rgb = mix(vec3(l), c.rgb, uSat);
        float vig = smoothstep(0.9, 0.25, length(vUv - 0.5) * uVig);
        c.rgb *= mix(0.35, 1.0, vig);
        float g = fract(sin(dot(vUv + uTime, vec2(12.9898, 78.233))) * 43758.5453);
        c.rgb += (g - 0.5) * uGrain;
        gl_FragColor = c;
      }`,
  });
  composer.addPass(grade);

  composer.addPass(new OutputPass());
  composer.addPass(new SMAAPass(innerWidth * renderer.getPixelRatio(), innerHeight * renderer.getPixelRatio()));

  function setSize(w, h) { composer.setSize(w, h); bloom.resolution.set(w, h); }
  function render(t) {
    grade.uniforms.uTime.value = t;
    bloom.strength = 0.5 + S.nightFactor * 0.7;   // mushrooms/eyes glow harder at night
    composer.render();
  }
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
  hiddenTag: document.getElementById('hidden-tag'),
  danger: document.getElementById('danger'),
  daynight: document.getElementById('daynight'),
  jumpscare: document.getElementById('jumpscare'),
  gameover: document.getElementById('gameover'),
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

// procedural rotting-face jumpscare image
function drawScareFace() {
  const c = document.createElement('canvas'); c.width = c.height = 768;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#000'; ctx.fillRect(0, 0, 768, 768);
  const cx = 384, cy = 400;
  for (let i = 0; i < 26; i++) {
    ctx.fillStyle = `rgba(${178 - i * 3}, ${172 - i * 3}, ${164 - i * 3}, 0.16)`;
    ctx.beginPath(); ctx.ellipse(cx, cy, 195 - i * 2, 290 - i * 2, 0, 0, Math.PI * 2); ctx.fill();
  }
  for (let i = 0; i < 220; i++) {
    const a = Math.random() * Math.PI * 2, r = Math.random();
    const x = cx + Math.cos(a) * r * 175, y = cy + Math.sin(a) * r * 265;
    ctx.fillStyle = `rgba(${50 + Math.random() * 50|0}, ${44 + Math.random() * 38|0}, ${40 + Math.random() * 30|0}, ${0.05 + Math.random() * 0.13})`;
    ctx.beginPath(); ctx.ellipse(x, y, 4 + Math.random() * 22, 4 + Math.random() * 22, Math.random() * Math.PI, 0, Math.PI * 2); ctx.fill();
  }
  [[-78, -60], [78, -60]].forEach(([ox, oy]) => {
    for (let i = 0; i < 14; i++) { ctx.fillStyle = 'rgba(0,0,0,0.22)'; ctx.beginPath(); ctx.ellipse(cx + ox, cy + oy, 62 - i * 3, 78 - i * 4, 0, 0, Math.PI * 2); ctx.fill(); }
    ctx.fillStyle = 'rgba(230,240,255,0.95)'; ctx.beginPath(); ctx.arc(cx + ox + (Math.random() - 0.5) * 10, cy + oy + 8, 5, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(180,200,255,0.4)'; ctx.beginPath(); ctx.arc(cx + ox, cy + oy + 8, 11, 0, Math.PI * 2); ctx.fill();
  });
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  ctx.beginPath(); ctx.ellipse(cx - 14, cy + 52, 9, 16, 0.2, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.ellipse(cx + 14, cy + 52, 9, 16, -0.2, 0, Math.PI * 2); ctx.fill();
  for (let i = 0; i < 12; i++) { ctx.fillStyle = 'rgba(0,0,0,0.5)'; ctx.beginPath(); ctx.ellipse(cx, cy + 160, 78 - i * 4, 110 - i * 6, 0, 0, Math.PI * 2); ctx.fill(); }
  ctx.fillStyle = 'rgba(150,140,120,0.7)';
  for (let i = -3; i <= 3; i++) { ctx.beginPath(); ctx.moveTo(cx + i * 20 - 7, cy + 78); ctx.lineTo(cx + i * 20, cy + 105 + Math.random() * 14); ctx.lineTo(cx + i * 20 + 7, cy + 78); ctx.closePath(); ctx.fill(); }
  ctx.strokeStyle = 'rgba(10,10,14,0.5)';
  for (let i = 0; i < 40; i++) {
    const a = Math.random() * Math.PI * 2; let x = cx + Math.cos(a) * 190, y = cy + Math.sin(a) * 280;
    ctx.lineWidth = 1 + Math.random() * 2; ctx.beginPath(); ctx.moveTo(x, y);
    for (let j = 0; j < 5; j++) { x += (Math.random() - 0.5) * 60 - Math.cos(a) * 20; y += (Math.random() - 0.5) * 60 - Math.sin(a) * 20; ctx.lineTo(x, y); }
    ctx.stroke();
  }
  for (let i = 0; i < 4500; i++) { ctx.fillStyle = `rgba(255,255,255,${Math.random() * 0.06})`; ctx.fillRect(Math.random() * 768, Math.random() * 768, 1.5, 1.5); }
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
  if (e.code === 'KeyF') S.flashlightOn = !S.flashlightOn;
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
  bindButton('btn-light',  () => { S.flashlightOn = !S.flashlightOn; }, true);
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
  if (S.collected === CFG.MUSHROOM_TOTAL) { S.won = true; showMessage('✨ All ten gathered. The forest releases you. You survived. ✨', 10000); }
  else showMessage(`Golden mushroom found — ${CFG.MUSHROOM_TOTAL - S.collected} remain`, 2200);
}
function tryCollect() {
  for (const m of mushrooms.list) {
    if (m.collected) continue;
    const dx = m.obj.position.x - S.player.x, dz = m.obj.position.z - S.player.z;
    if (dx * dx + dz * dz < CFG.COLLECT_RADIUS * CFG.COLLECT_RADIUS) { collectOne(m); return; }
  }
}

// ============================================================
// DAY/NIGHT
// ============================================================
const sunDir = new THREE.Vector3(), moonDir = new THREE.Vector3();
function updateDayNight(dt) {
  S.timeOfDay = (S.timeOfDay + dt / CFG.DAY_LENGTH) % 1;
  if (S.devMode) S.timeOfDay = 0.25;   // lock to high noon
  const ang = S.timeOfDay * Math.PI * 2;
  const elev = Math.sin(ang);
  sunDir.set(Math.cos(ang) * 0.8, elev, 0.35).normalize();
  moonDir.copy(sunDir).multiplyScalar(-1);

  S.nightFactor = THREE.MathUtils.smoothstep(-elev, 0.02, 0.20);
  const duskW = Math.exp(-Math.pow(elev / 0.18, 2)) * (1 - S.nightFactor * 0.45);

  const num = (key) => {
    const v = PAL.day[key] + (PAL.night[key] - PAL.day[key]) * S.nightFactor;
    return v + (PAL.dusk[key] - v) * duskW;
  };
  const blendColor = (target, key) => {
    target.lerpColors(PAL.day[key], PAL.night[key], S.nightFactor);
    target.lerp(PAL.dusk[key], duskW);
    return target;
  };

  blendColor(scene.fog.color, 'fog');
  scene.background.copy(scene.fog.color);
  scene.fog.density = num('fogD');

  blendColor(skyMat.uniforms.topColor.value, 'top');
  blendColor(skyMat.uniforms.horizonColor.value, 'hor');
  blendColor(skyMat.uniforms.sunColor.value, 'sun');
  skyMat.uniforms.sunDir.value.copy(sunDir);
  skyMat.uniforms.moonDir.value.copy(moonDir);
  skyMat.uniforms.nightFactor.value = S.nightFactor;

  blendColor(sun.color, 'sun');
  sun.intensity = num('sunI');
  blendColor(hemi.color, 'hemiSky');
  blendColor(hemi.groundColor, 'hemiGnd');
  hemi.intensity = num('hemiI');

  const lightDir = elev > -0.05 ? sunDir : moonDir;
  sun.position.set(S.player.x + lightDir.x * 90, Math.max(12, lightDir.y * 90 + 20), S.player.z + lightDir.z * 90);
  sun.target.position.set(S.player.x, 0, S.player.z);

  if (S.nightFactor > 0.5 && !S.wasNight) {
    S.wasNight = true; UI.daynight.textContent = '🌙 Night';
    showMessage('Night falls. Press F for your flashlight. Stay alert.', 4000);
  } else if (S.nightFactor <= 0.5 && S.wasNight) {
    S.wasNight = false; UI.daynight.textContent = '🌞 Day';
  }
}

// ============================================================
// PLAYER MOVEMENT
// ============================================================
const fwd = new THREE.Vector3(), right = new THREE.Vector3(), move = new THREE.Vector3(), camDir = new THREE.Vector3();
S.player.y = Noise.height(S.player.x, S.player.z) + CFG.EYE_HEIGHT;

function updatePlayer(dt) {
  if (!S.locked || S.gameOver) return;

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
  else { S.stamina = Math.min(100, S.stamina + 14 * dt); if (S.stamina > 25) S.exhausted = false; }
  UI.staminaBar.style.width = S.stamina + '%';
  UI.staminaBar.classList.toggle('low', S.stamina < 30);

  const speed = S.crouching ? CFG.CROUCH_SPEED : (isRunning ? CFG.RUN_SPEED : CFG.WALK_SPEED);
  if (isMoving) {
    move.normalize().multiplyScalar(speed * dt);
    const nx = S.player.x + move.x, nz = S.player.z + move.z;
    let blocked = false;
    for (const c of world.colliders) {
      const dx = nx - c.x, dz = nz - c.z, rr = c.r + 0.35;
      if (dx * dx + dz * dz < rr * rr) { blocked = true; break; }
    }
    if (!blocked) {
      const b = CFG.WORLD_SIZE * 0.5;
      S.player.x = Math.max(-b, Math.min(b, nx));
      S.player.z = Math.max(-b, Math.min(b, nz));
    }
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
  const eyeH = S.crouching ? CFG.CROUCH_HEIGHT : CFG.EYE_HEIGHT;
  const bob = Math.sin(S.bobPhase) * (isMoving ? 0.055 : 0);
  S.player.y += ((groundY + eyeH + bob) - S.player.y) * Math.min(1, dt * 12);

  let near = false;
  for (const m of mushrooms.list) {
    if (m.collected) continue;
    const dx = m.obj.position.x - S.player.x, dz = m.obj.position.z - S.player.z;
    if (dx * dx + dz * dz < CFG.COLLECT_RADIUS * CFG.COLLECT_RADIUS) { near = true; break; }
  }
  UI.prompt.textContent = IS_MOBILE ? 'Tap the mushroom to collect' : 'Press E to collect';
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