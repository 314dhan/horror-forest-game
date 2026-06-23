// ============================================================
// LEVEL: WHISPERING PINES — open forest, real terrain, day/night sky.
// The stalker appears at night. Consumed by engine.js runGame().
// ============================================================
export const forest = {
  cfg: { WORLD_SIZE: 360, TREE_COUNT: 520, GRASS_COUNT: 11000, ROCK_COUNT: 90, FERN_COUNT: 420, BUSH_COUNT: 80, LOG_COUNT: 30, FIREFLY_COUNT: 140, DUST_COUNT: 300 },
  cfgMobile: { TREE_COUNT: 350, GRASS_COUNT: 6000, FERN_COUNT: 300, BUSH_COUNT: 55, ROCK_COUNT: 70, FIREFLY_COUNT: 70, DUST_COUNT: 120 },
  shadows: true,
  fog: { color: 0x9db896, density: 0.011 },
  background: 0x9db896,
  hideHint: 'Something is out there. RUN or HIDE (crouch in bushes).',
  itemName: 'Golden mushroom',
  winMessage: '✨ All ten gathered. The forest releases you. You survived. ✨',

  // The forest stalker is supplied by models/stalker.glb. Return an inert body so the engine
  // skips its built-in procedural wraith (and the stray smoke puff it leaves behind).
  createCreatureBody() {
    return { proceduralParts: [], setAlert() {}, animate() {} };
  },

  height(x, z, n) {
    const nx = x * 0.012, nz = z * 0.012;
    let h = n.fbm(nx, nz, 5) * 14 - 7;
    h += n.fbm(nx * 4, nz * 4, 3) * 1.2;
    const d = Math.sqrt(x * x + z * z) / (this.cfg.WORLD_SIZE * 0.55);
    h += Math.pow(Math.max(0, d - 0.7), 2) * 40;
    return h;
  },

  createTextures(ctx) {
    const { makeCanvas, albedoTex, normalTex } = ctx.tex;
    const { THREE } = ctx;
    const groundC = makeCanvas(1024, (c, s) => {
      c.fillStyle = '#3a3225'; c.fillRect(0, 0, s, s);
      for (let i = 0; i < 9000; i++) {
        const x = Math.random() * s, y = Math.random() * s, r = 2 + Math.random() * 9, t = Math.random();
        let col;
        if (t < 0.40) col = `rgba(${42 + Math.random()*22|0}, ${56 + Math.random()*26|0}, ${24 + Math.random()*14|0}, 0.30)`;
        else if (t < 0.72) col = `rgba(${58 + Math.random()*24|0}, ${46 + Math.random()*18|0}, ${30 + Math.random()*12|0}, 0.32)`;
        else if (t < 0.90) col = `rgba(${30 + Math.random()*14|0}, ${26 + Math.random()*12|0}, ${18 + Math.random()*8|0}, 0.34)`;
        else col = `rgba(${96 + Math.random()*40|0}, ${82 + Math.random()*28|0}, ${48 + Math.random()*16|0}, 0.22)`;
        c.fillStyle = col; c.beginPath(); c.ellipse(x, y, r, r * (0.5 + Math.random() * 0.5), Math.random() * Math.PI, 0, Math.PI * 2); c.fill();
      }
      for (let i = 0; i < 700; i++) {
        const x = Math.random() * s, y = Math.random() * s;
        c.save(); c.translate(x, y); c.rotate(Math.random() * Math.PI * 2);
        c.fillStyle = `rgba(${90 + Math.random()*50|0}, ${70 + Math.random()*35|0}, ${30 + Math.random()*15|0}, 0.30)`;
        c.beginPath(); c.ellipse(0, 0, 5 + Math.random() * 4, 2 + Math.random() * 2, 0, 0, Math.PI * 2); c.fill(); c.restore();
      }
    });
    const groundH = makeCanvas(512, (c, s) => {
      c.fillStyle = '#808080'; c.fillRect(0, 0, s, s);
      for (let i = 0; i < 2600; i++) {
        const x = Math.random() * s, y = Math.random() * s, r = 4 + Math.random() * 26;
        const g = c.createRadialGradient(x, y, 0, x, y, r); const v = 90 + Math.random() * 90 | 0;
        g.addColorStop(0, `rgba(${v},${v},${v},0.5)`); g.addColorStop(1, 'rgba(128,128,128,0)');
        c.fillStyle = g; c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.fill();
      }
    });
    const barkC = makeCanvas(512, (c, s) => {
      c.fillStyle = '#4a3b2a'; c.fillRect(0, 0, s, s);
      for (let i = 0; i < 220; i++) {
        const x = Math.random() * s, w = 3 + Math.random() * 14;
        c.fillStyle = Math.random() < 0.5
          ? `rgba(${28 + Math.random()*18|0}, ${22 + Math.random()*12|0}, ${14 + Math.random()*8|0}, 0.55)`
          : `rgba(${88 + Math.random()*30|0}, ${70 + Math.random()*22|0}, ${48 + Math.random()*14|0}, 0.35)`;
        c.fillRect(x, 0, w, s);
      }
      for (let i = 0; i < 90; i++) {
        c.strokeStyle = `rgba(20, 15, 10, ${0.2 + Math.random() * 0.3})`; c.lineWidth = 1 + Math.random() * 2;
        const y = Math.random() * s, x = Math.random() * s; c.beginPath(); c.moveTo(x, y); c.lineTo(x + 20 + Math.random() * 50, y + (Math.random() - 0.5) * 14); c.stroke();
      }
    });
    const barkH = makeCanvas(512, (c, s) => {
      c.fillStyle = '#808080'; c.fillRect(0, 0, s, s);
      for (let i = 0; i < 260; i++) { const x = Math.random() * s, w = 2 + Math.random() * 12; const v = Math.random() < 0.5 ? 40 + Math.random() * 40 : 170 + Math.random() * 70; c.fillStyle = `rgba(${v|0},${v|0},${v|0},0.5)`; c.fillRect(x, 0, w, s); }
      for (let i = 0; i < 80; i++) { c.strokeStyle = 'rgba(20,20,20,0.6)'; c.lineWidth = 1 + Math.random() * 2; const y = Math.random() * s, x = Math.random() * s; c.beginPath(); c.moveTo(x, y); c.lineTo(x + 20 + Math.random() * 60, y + (Math.random() - 0.5) * 12); c.stroke(); }
    });
    const foliageC = makeCanvas(256, (c, s) => {
      c.clearRect(0, 0, s, s);
      for (let i = 0; i < 320; i++) {
        const a = Math.random() * Math.PI * 2, d = Math.pow(Math.random(), 0.5) * s * 0.42;
        const x = s / 2 + Math.cos(a) * d, y = s / 2 + Math.sin(a) * d, r = 6 + Math.random() * 16, g = 60 + Math.random() * 70;
        c.fillStyle = `rgba(${g * 0.35|0}, ${g|0}, ${g * 0.30|0}, ${0.65 + Math.random() * 0.35})`; c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.fill();
      }
    });
    const grassC = makeCanvas(128, (c, s) => {
      c.clearRect(0, 0, s, s);
      for (let i = 0; i < 14; i++) {
        const x = 8 + Math.random() * (s - 16), w = 2.5 + Math.random() * 3.5, h = s * (0.55 + Math.random() * 0.45), lean = (Math.random() - 0.5) * 26, g = 70 + Math.random() * 80;
        c.fillStyle = `rgba(${g * 0.42|0}, ${g|0}, ${g * 0.3|0}, 0.95)`;
        c.beginPath(); c.moveTo(x - w / 2, s); c.quadraticCurveTo(x - w / 4 + lean / 2, s - h * 0.6, x + lean, s - h); c.quadraticCurveTo(x + w / 4 + lean / 2, s - h * 0.6, x + w / 2, s); c.closePath(); c.fill();
      }
    });
    const bark = albedoTex(barkC); bark.repeat.set(2, 4);
    const barkN = normalTex(barkH, 1); barkN.repeat.set(2, 4);
    const foliage = albedoTex(foliageC); foliage.wrapS = foliage.wrapT = THREE.ClampToEdgeWrapping;
    const grass = albedoTex(grassC); grass.wrapS = grass.wrapT = THREE.ClampToEdgeWrapping;
    return { ground: albedoTex(groundC, 28), groundN: normalTex(groundH, 28, 1.6), bark, barkN, foliage, grass };
  },

  setupLights(ctx) {
    const { THREE, scene, IS_MOBILE } = ctx;
    const hemi = new THREE.HemisphereLight(0xbfd8c2, 0x3a4a2c, 0.75); scene.add(hemi);
    const sun = new THREE.DirectionalLight(0xfff2d0, 2.6);
    sun.position.set(60, 90, 30); sun.castShadow = true;
    sun.shadow.mapSize.set(IS_MOBILE ? 1024 : 1536, IS_MOBILE ? 1024 : 1536);
    sun.shadow.camera.near = 10; sun.shadow.camera.far = 250;
    sun.shadow.camera.left = -70; sun.shadow.camera.right = 70; sun.shadow.camera.top = 70; sun.shadow.camera.bottom = -70;
    sun.shadow.bias = -0.0006; scene.add(sun, sun.target);

    const PAL = {
      day:   { top: 0x6fa8d8, hor: 0xcfdcc4, fog: 0x9db896, sun: 0xfff2d0, sunI: 2.6,  hemiI: 0.75, fogD: 0.011, hemiSky: 0xbfd8c2, hemiGnd: 0x3a4a2c },
      dusk:  { top: 0x3a3f6e, hor: 0xd8824a, fog: 0x6e5c50, sun: 0xff9a40, sunI: 1.1,  hemiI: 0.35, fogD: 0.013, hemiSky: 0x8a7a90, hemiGnd: 0x2a2a20 },
      night: { top: 0x0a1430, hor: 0x1b2c4a, fog: 0x121d33, sun: 0xb6cdff, sunI: 0.60, hemiI: 0.38, fogD: 0.013, hemiSky: 0x3e527e, hemiGnd: 0x16203a },
    };
    for (const k in PAL) for (const cc of ['top', 'hor', 'fog', 'sun', 'hemiSky', 'hemiGnd']) PAL[k][cc] = new THREE.Color(PAL[k][cc]);

    const skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false,
      uniforms: {
        topColor: { value: PAL.day.top.clone() }, horizonColor: { value: PAL.day.hor.clone() },
        sunDir: { value: new THREE.Vector3(0, 1, 0) }, moonDir: { value: new THREE.Vector3(0, -1, 0) },
        sunColor: { value: new THREE.Color(0xfff0c0) }, nightFactor: { value: 0 },
      },
      vertexShader: `varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: `
        varying vec3 vDir; uniform vec3 topColor, horizonColor, sunDir, moonDir, sunColor; uniform float nightFactor;
        float h21(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7)))*43758.5453); }
        void main(){
          vec3 d = normalize(vDir); float h = clamp(d.y, 0.0, 1.0);
          vec3 col = mix(horizonColor, topColor, pow(h, 0.55));
          float sd = max(dot(d, sunDir), 0.0);
          col += sunColor * pow(sd, 220.0) * 1.6 * (1.0 - nightFactor);
          col += sunColor * pow(sd, 7.0) * 0.22 * (1.0 - nightFactor);
          float md = max(dot(d, moonDir), 0.0);
          col += vec3(0.85,0.9,1.0) * pow(md, 900.0) * 1.4 * nightFactor;
          col += vec3(0.5,0.6,0.8) * pow(md, 16.0) * 0.10 * nightFactor;
          vec2 sp = d.xz / (d.y + 1.25); vec2 cell = floor(sp * 160.0);
          float star = step(0.9965, h21(cell)) * nightFactor * clamp(d.y*2.0, 0.0, 1.0);
          col += vec3(star * (0.4 + 0.6*h21(cell+7.0)));
          gl_FragColor = vec4(col, 1.0);
        }`,
    });
    scene.add(new THREE.Mesh(new THREE.SphereGeometry(500, 32, 16), skyMat));

    ctx.lvl.hemi = hemi; ctx.lvl.sun = sun; ctx.lvl.skyMat = skyMat; ctx.lvl.PAL = PAL;
    ctx.lvl.sunDir = new THREE.Vector3(); ctx.lvl.moonDir = new THREE.Vector3();
  },

  createGround(ctx) {
    const { THREE, scene, CFG, Noise, TEX } = ctx;
    const segs = 220;
    const geo = new THREE.PlaneGeometry(CFG.WORLD_SIZE * 1.6, CFG.WORLD_SIZE * 1.6, segs, segs);
    geo.rotateX(-Math.PI / 2);
    const pos = geo.attributes.position;
    const colors = new Float32Array(pos.count * 3);
    const mossy = new THREE.Color(0x5a7040), earthy = new THREE.Color(0x6b5d42), dark = new THREE.Color(0x3d4a2e), tmp = new THREE.Color();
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
    const mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map: TEX.ground, normalMap: TEX.groundN, normalScale: new THREE.Vector2(0.7, 0.7), vertexColors: true, roughness: 0.95, metalness: 0 }));
    mesh.receiveShadow = true; scene.add(mesh);
  },

  createWorld(ctx) {
    const { THREE, scene, CFG, dummy, S, Noise, TEX } = ctx;
    const treePositions = [], bushPositions = [], colliders = [], occluders = [], walls = [], openCells = [];

    const blobGeo = new THREE.IcosahedronGeometry(2.4, 1);
    { const p = blobGeo.attributes.position;
      for (let i = 0; i < p.count; i++) { const v = new THREE.Vector3(p.getX(i), p.getY(i), p.getZ(i)); v.multiplyScalar(0.75 + Noise.hash(v.x * 13.7, v.y * 9.1 + v.z * 5.3) * 0.5); p.setXYZ(i, v.x, v.y * 1.15, v.z); }
      blobGeo.computeVertexNormals();
    }
    const trunkGeo = new THREE.CylinderGeometry(0.22, 0.45, 7, 8); trunkGeo.translate(0, 3.5, 0);
    const trunkMat = new THREE.MeshStandardMaterial({ map: TEX.bark, normalMap: TEX.barkN, normalScale: new THREE.Vector2(1, 1), roughness: 0.9, color: 0xb8a890 });
    const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, CFG.TREE_COUNT); trunks.castShadow = trunks.receiveShadow = true;
    const foliageMatLow = new THREE.MeshStandardMaterial({ color: 0x2f4d22, roughness: 0.85, emissive: 0x0a1505, emissiveIntensity: 0.4 });
    const foliageMatHigh = new THREE.MeshStandardMaterial({ color: 0x456b2d, roughness: 0.8, emissive: 0x12200a, emissiveIntensity: 0.4 });
    const foliageLow = new THREE.InstancedMesh(blobGeo, foliageMatLow, CFG.TREE_COUNT);
    const foliageHigh = new THREE.InstancedMesh(blobGeo, foliageMatHigh, CFG.TREE_COUNT);
    foliageLow.castShadow = foliageHigh.castShadow = true;
    const col = new THREE.Color();
    for (let i = 0; i < CFG.TREE_COUNT; i++) {
      const p = Noise.spot(7), scale = 0.7 + Math.random() * 1.3;
      dummy.position.copy(p); dummy.rotation.set((Math.random() - 0.5) * 0.07, Math.random() * Math.PI * 2, (Math.random() - 0.5) * 0.05); dummy.scale.setScalar(scale); dummy.updateMatrix(); trunks.setMatrixAt(i, dummy.matrix);
      dummy.position.set(p.x + (Math.random() - 0.5) * 1.2, p.y + (4.4 + Math.random()) * scale, p.z + (Math.random() - 0.5) * 1.2);
      dummy.scale.set(scale * (0.9 + Math.random() * 0.5), scale * (0.8 + Math.random() * 0.4), scale * (0.9 + Math.random() * 0.5)); dummy.rotation.set(0, Math.random() * Math.PI, 0); dummy.updateMatrix(); foliageLow.setMatrixAt(i, dummy.matrix);
      col.setHSL(0.26 + Math.random() * 0.06, 0.42 + Math.random() * 0.2, 0.22 + Math.random() * 0.10); foliageLow.setColorAt(i, col);
      dummy.position.set(p.x + (Math.random() - 0.5), p.y + (6.2 + Math.random() * 1.4) * scale, p.z + (Math.random() - 0.5));
      dummy.scale.set(scale * (0.6 + Math.random() * 0.4), scale * (0.55 + Math.random() * 0.35), scale * (0.6 + Math.random() * 0.4)); dummy.updateMatrix(); foliageHigh.setMatrixAt(i, dummy.matrix);
      col.setHSL(0.25 + Math.random() * 0.07, 0.45 + Math.random() * 0.2, 0.26 + Math.random() * 0.12); foliageHigh.setColorAt(i, col);
      treePositions.push({ x: p.x, z: p.z, r: 0.5 * scale }); colliders.push({ x: p.x, z: p.z, r: 0.42 * scale }); occluders.push({ x: p.x, z: p.z, r: 1.0 * scale });
    }
    scene.add(trunks, foliageLow, foliageHigh);

    const bladeGeo = new THREE.PlaneGeometry(1, 1); bladeGeo.translate(0, 0.5, 0);
    const grassMat = new THREE.MeshStandardMaterial({ map: TEX.grass, transparent: true, alphaTest: 0.35, side: THREE.DoubleSide, roughness: 1, color: 0xa8c080 });
    grassMat.onBeforeCompile = (sh) => {
      sh.uniforms.uTime = { value: 0 }; grassMat.userData.shader = sh;
      sh.vertexShader = 'uniform float uTime;\n' + sh.vertexShader.replace('#include <begin_vertex>',
        `#include <begin_vertex>
         vec4 wp = instanceMatrix * vec4(transformed, 1.0);
         float sway = sin(uTime * 1.6 + wp.x * 0.35 + wp.z * 0.27) * 0.10 * transformed.y;
         transformed.x += sway; transformed.z += sway * 0.6;`);
    };
    const grass = new THREE.InstancedMesh(bladeGeo, grassMat, CFG.GRASS_COUNT);
    for (let i = 0; i < CFG.GRASS_COUNT; i++) {
      const p = Noise.spot(2); dummy.position.set(p.x, p.y - 0.02, p.z); dummy.rotation.set(0, Math.random() * Math.PI, 0);
      const s = 0.5 + Math.random() * 0.9; dummy.scale.set(s * (0.8 + Math.random() * 0.6), s, s); dummy.updateMatrix(); grass.setMatrixAt(i, dummy.matrix);
      col.setHSL(0.24 + Math.random() * 0.06, 0.4 + Math.random() * 0.25, 0.3 + Math.random() * 0.18); grass.setColorAt(i, col);
    }
    scene.add(grass);

    const fernGeo = new THREE.PlaneGeometry(1.6, 0.8); fernGeo.translate(0.7, 0.25, 0); fernGeo.rotateZ(0.45);
    const fernMat = new THREE.MeshStandardMaterial({ map: TEX.foliage, transparent: true, alphaTest: 0.4, side: THREE.DoubleSide, roughness: 1, color: 0x4d7a3a });
    const ferns = new THREE.InstancedMesh(fernGeo, fernMat, CFG.FERN_COUNT * 4); let fi = 0;
    for (let i = 0; i < CFG.FERN_COUNT; i++) {
      const p = Noise.spot(3), baseRot = Math.random() * Math.PI * 2, s = 0.5 + Math.random() * 0.8;
      for (let j = 0; j < 4; j++) { dummy.position.set(p.x, p.y, p.z); dummy.rotation.set(0, baseRot + j * Math.PI / 2 + (Math.random() - 0.5), 0); dummy.scale.setScalar(s); dummy.updateMatrix(); ferns.setMatrixAt(fi++, dummy.matrix); }
    }
    scene.add(ferns);

    const bushMat = new THREE.MeshStandardMaterial({ color: 0x24381c, roughness: 0.9 });
    const bushes = new THREE.InstancedMesh(blobGeo, bushMat, CFG.BUSH_COUNT); bushes.castShadow = bushes.receiveShadow = true;
    for (let i = 0; i < CFG.BUSH_COUNT; i++) {
      const p = Noise.spot(6, CFG.WORLD_SIZE * 0.45);
      dummy.position.set(p.x, p.y + 0.5, p.z); dummy.rotation.set(0, Math.random() * Math.PI * 2, 0);
      dummy.scale.set(0.9 + Math.random() * 0.4, 0.55 + Math.random() * 0.2, 0.9 + Math.random() * 0.4); dummy.updateMatrix(); bushes.setMatrixAt(i, dummy.matrix);
      col.setHSL(0.27 + Math.random() * 0.05, 0.4 + Math.random() * 0.15, 0.14 + Math.random() * 0.06); bushes.setColorAt(i, col);
      bushPositions.push({ x: p.x, z: p.z }); colliders.push({ x: p.x, z: p.z, r: 0.7 }); occluders.push({ x: p.x, z: p.z, r: 1.6 });
    }
    scene.add(bushes);

    const rockGeo = new THREE.DodecahedronGeometry(1, 1);
    { const p = rockGeo.attributes.position;
      for (let i = 0; i < p.count; i++) { const v = new THREE.Vector3(p.getX(i), p.getY(i), p.getZ(i)); v.multiplyScalar(0.7 + Noise.hash(v.x * 31.7, v.y * 17.3 + v.z * 11.9) * 0.55); p.setXYZ(i, v.x, v.y * 0.7, v.z); }
      rockGeo.computeVertexNormals();
    }
    const rocks = new THREE.InstancedMesh(rockGeo, new THREE.MeshStandardMaterial({ color: 0x7a7468, roughness: 0.95, flatShading: true }), CFG.ROCK_COUNT); rocks.castShadow = rocks.receiveShadow = true;
    for (let i = 0; i < CFG.ROCK_COUNT; i++) {
      const p = Noise.spot(5); dummy.position.set(p.x, p.y - 0.15, p.z); dummy.rotation.set(Math.random() * 0.4, Math.random() * Math.PI * 2, Math.random() * 0.4);
      const s = 0.3 + Math.pow(Math.random(), 2) * 2.2, sy = s * (0.6 + Math.random() * 0.4);
      dummy.scale.set(s * (0.8 + Math.random() * 0.5), sy, s * (0.8 + Math.random() * 0.5)); dummy.updateMatrix(); rocks.setMatrixAt(i, dummy.matrix);
      col.setHSL(0.1, 0.04 + Math.random() * 0.08, 0.32 + Math.random() * 0.18); rocks.setColorAt(i, col);
      // `top` = world Y of the rock's upper surface → player can stand on it once feet reach it
      if (s > 0.4) { colliders.push({ x: p.x, z: p.z, r: s * 0.85, top: (p.y - 0.15) + sy * 0.85 }); if (s > 0.7) occluders.push({ x: p.x, z: p.z, r: s * 0.9 }); }
    }
    scene.add(rocks);

    const logGeo = new THREE.CylinderGeometry(0.35, 0.42, 6, 8); logGeo.rotateZ(Math.PI / 2);
    const logs = new THREE.InstancedMesh(logGeo, trunkMat.clone(), CFG.LOG_COUNT); logs.castShadow = logs.receiveShadow = true;
    for (let i = 0; i < CFG.LOG_COUNT; i++) { const p = Noise.spot(8); dummy.position.set(p.x, p.y + 0.25, p.z); dummy.rotation.set((Math.random() - 0.5) * 0.2, Math.random() * Math.PI * 2, (Math.random() - 0.5) * 0.15); dummy.scale.setScalar(0.7 + Math.random() * 0.9); dummy.updateMatrix(); logs.setMatrixAt(i, dummy.matrix); }
    scene.add(logs);

    const ffGeo = new THREE.BufferGeometry();
    const ffPos = new Float32Array(CFG.FIREFLY_COUNT * 3), ffSeed = new Float32Array(CFG.FIREFLY_COUNT), ffBase = [];
    for (let i = 0; i < CFG.FIREFLY_COUNT; i++) { const p = Noise.spot(5); ffBase.push(p); ffPos[i * 3] = p.x; ffPos[i * 3 + 1] = p.y + 1 + Math.random() * 2.5; ffPos[i * 3 + 2] = p.z; ffSeed[i] = Math.random() * 100; }
    ffGeo.setAttribute('position', new THREE.BufferAttribute(ffPos, 3));
    const ffMat = new THREE.PointsMaterial({ color: 0xd8ffa0, size: 0.16, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false });
    scene.add(new THREE.Points(ffGeo, ffMat));

    const dustGeo = new THREE.BufferGeometry();
    const dustPos = new Float32Array(CFG.DUST_COUNT * 3);
    for (let i = 0; i < CFG.DUST_COUNT; i++) { dustPos[i * 3] = (Math.random() - 0.5) * 30; dustPos[i * 3 + 1] = Math.random() * 8; dustPos[i * 3 + 2] = (Math.random() - 0.5) * 30; }
    dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
    const dust = new THREE.Points(dustGeo, new THREE.PointsMaterial({ color: 0xfff8e0, size: 0.035, transparent: true, opacity: 0.45, blending: THREE.AdditiveBlending, depthWrite: false }));
    scene.add(dust);

    for (let i = 0; i < 260; i++) { const p = Noise.spot(10, CFG.WORLD_SIZE * 0.42); openCells.push({ x: p.x, z: p.z }); }

    function update(t) {
      if (grassMat.userData.shader) grassMat.userData.shader.uniforms.uTime.value = t;
      const arr = ffGeo.attributes.position.array;
      for (let i = 0; i < CFG.FIREFLY_COUNT; i++) { const s = ffSeed[i]; arr[i * 3] = ffBase[i].x + Math.sin(t * 0.4 + s) * 2.2; arr[i * 3 + 1] = ffBase[i].y + 1.6 + Math.sin(t * 0.7 + s * 2.1) * 0.9; arr[i * 3 + 2] = ffBase[i].z + Math.cos(t * 0.33 + s * 1.3) * 2.2; }
      ffGeo.attributes.position.needsUpdate = true;
      ffMat.opacity = S.nightFactor * (0.55 + Math.sin(t * 1.7) * 0.3);
      dust.position.set(S.player.x, Noise.height(S.player.x, S.player.z), S.player.z); dust.rotation.y = t * 0.01;
    }

    function segBlocked(ax, az, bx, bz) {
      const dx = bx - ax, dz = bz - az, L2 = dx * dx + dz * dz || 1e-6;
      for (const o of occluders) {
        let tt = ((o.x - ax) * dx + (o.z - az) * dz) / L2;
        if (tt < 0.04 || tt > 0.96) continue;
        const px = ax + dx * tt, pz = az + dz * tt, ddx = px - o.x, ddz = pz - o.z;
        if (ddx * ddx + ddz * ddz < o.r * o.r) return true;
      }
      return false;
    }

    // --- nav grid so the stalker rounds tree clusters instead of crashing them ---
    const NAV_CELL = 4, navHalf = CFG.WORLD_SIZE / 2, NAV_PAD = 0.5;   // pad ≈ enemy radius
    const NAV_N = Math.ceil(CFG.WORLD_SIZE / NAV_CELL);
    const navBlocked = new Uint8Array(NAV_N * NAV_N);
    const navIdx = (gx, gz) => gx * NAV_N + gz;
    const navCenter = (g) => -navHalf + NAV_CELL * (g + 0.5);
    const navCell = (x, z) => ({
      gx: Math.max(0, Math.min(NAV_N - 1, Math.floor((x + navHalf) / NAV_CELL))),
      gz: Math.max(0, Math.min(NAV_N - 1, Math.floor((z + navHalf) / NAV_CELL))),
    });
    for (const c of colliders) {
      const r = c.r + NAV_PAD;
      const x0 = Math.max(0, Math.floor((c.x - r + navHalf) / NAV_CELL)), x1 = Math.min(NAV_N - 1, Math.floor((c.x + r + navHalf) / NAV_CELL));
      const z0 = Math.max(0, Math.floor((c.z - r + navHalf) / NAV_CELL)), z1 = Math.min(NAV_N - 1, Math.floor((c.z + r + navHalf) / NAV_CELL));
      for (let gx = x0; gx <= x1; gx++) for (let gz = z0; gz <= z1; gz++) navBlocked[navIdx(gx, gz)] = 1;
    }
    function findPath(sx, sz, tx, tz) {
      const s = navCell(sx, sz), g = navCell(tx, tz);
      const sk = navIdx(s.gx, s.gz), gk = navIdx(g.gx, g.gz);
      if (sk === gk || navBlocked[gk]) return [{ x: tx, z: tz }];   // adjacent or goal in a tree: head straight
      const open = [sk], came = new Map(), gScore = new Map([[sk, 0]]), fScore = new Map([[sk, 0]]), seen = new Set();
      let guard = 0;
      while (open.length && guard++ < 4000) {
        let bi = 0; for (let i = 1; i < open.length; i++) if ((fScore.get(open[i]) ?? 1e9) < (fScore.get(open[bi]) ?? 1e9)) bi = i;
        const cur = open.splice(bi, 1)[0];
        if (cur === gk) break;
        seen.add(cur);
        const cgx = (cur / NAV_N) | 0, cgz = cur % NAV_N;
        for (const [nx, nz] of [[cgx - 1, cgz], [cgx + 1, cgz], [cgx, cgz - 1], [cgx, cgz + 1]]) {
          if (nx < 0 || nz < 0 || nx >= NAV_N || nz >= NAV_N) continue;
          const nk = navIdx(nx, nz);
          if (navBlocked[nk] || seen.has(nk)) continue;
          const tent = (gScore.get(cur) ?? 1e9) + 1;
          if (tent < (gScore.get(nk) ?? 1e9)) {
            came.set(nk, cur); gScore.set(nk, tent);
            fScore.set(nk, tent + Math.abs(nx - g.gx) + Math.abs(nz - g.gz));
            if (!open.includes(nk)) open.push(nk);
          }
        }
      }
      if (!came.has(gk)) return [{ x: tx, z: tz }];   // no route found: fall back to straight line
      const path = []; let cur = gk;
      while (cur !== sk) { const cgx = (cur / NAV_N) | 0, cgz = cur % NAV_N; path.push({ x: navCenter(cgx), z: navCenter(cgz) }); cur = came.get(cur); }
      path.reverse(); path.push({ x: tx, z: tz });
      return path;
    }

    return { treePositions, bushPositions, colliders, walls, openCells, update, segBlocked, findPath };
  },

  updateAmbience(dt, ctx) {
    const { THREE, scene, CFG, S, lvl, ui, showMessage } = ctx;
    const { hemi, sun, skyMat, PAL, sunDir, moonDir } = lvl;
    S.timeOfDay = (S.timeOfDay + dt / CFG.DAY_LENGTH) % 1;
    if (S.devMode) S.timeOfDay = 0.25;
    const ang = S.timeOfDay * Math.PI * 2, elev = Math.sin(ang);
    sunDir.set(Math.cos(ang) * 0.8, elev, 0.35).normalize();
    moonDir.copy(sunDir).multiplyScalar(-1);
    S.nightFactor = THREE.MathUtils.smoothstep(-elev, 0.02, 0.20);
    const duskW = Math.exp(-Math.pow(elev / 0.18, 2)) * (1 - S.nightFactor * 0.45);
    const num = (k) => { const v = PAL.day[k] + (PAL.night[k] - PAL.day[k]) * S.nightFactor; return v + (PAL.dusk[k] - v) * duskW; };
    const blend = (target, k) => { target.lerpColors(PAL.day[k], PAL.night[k], S.nightFactor); target.lerp(PAL.dusk[k], duskW); return target; };

    blend(scene.fog.color, 'fog'); scene.background.copy(scene.fog.color); scene.fog.density = num('fogD');
    blend(skyMat.uniforms.topColor.value, 'top'); blend(skyMat.uniforms.horizonColor.value, 'hor'); blend(skyMat.uniforms.sunColor.value, 'sun');
    skyMat.uniforms.sunDir.value.copy(sunDir); skyMat.uniforms.moonDir.value.copy(moonDir); skyMat.uniforms.nightFactor.value = S.nightFactor;
    blend(sun.color, 'sun'); sun.intensity = num('sunI');
    blend(hemi.color, 'hemiSky'); blend(hemi.groundColor, 'hemiGnd'); hemi.intensity = num('hemiI');
    const lightDir = elev > -0.05 ? sunDir : moonDir;
    sun.position.set(S.player.x + lightDir.x * 90, Math.max(12, lightDir.y * 90 + 20), S.player.z + lightDir.z * 90);
    sun.target.position.set(S.player.x, 0, S.player.z);

    if (S.nightFactor > 0.5 && !S.wasNight) { S.wasNight = true; ui.daynight.textContent = '🌙 Night'; showMessage('Night falls. Press F for your flashlight. Stay alert.', 4000); }
    else if (S.nightFactor <= 0.5 && S.wasNight) { S.wasNight = false; ui.daynight.textContent = '🌞 Day'; }
  },

  startAmbient(actx, S) {
    const chirp = () => {
      if (!actx) return;
      if (S.nightFactor < 0.4 && !S.gameOver) {
        const t = actx.currentTime, o = actx.createOscillator(), g = actx.createGain();
        const f = 2200 + Math.random() * 1800; o.frequency.setValueAtTime(f, t);
        const n = 2 + (Math.random() * 4 | 0);
        for (let i = 0; i < n; i++) {
          const tt = t + i * 0.09;
          o.frequency.setValueAtTime(f + Math.random() * 500, tt);
          o.frequency.exponentialRampToValueAtTime(f * (0.7 + Math.random() * 0.4), tt + 0.07);
          g.gain.setValueAtTime(0, tt); g.gain.linearRampToValueAtTime(0.025 + Math.random() * 0.02, tt + 0.015); g.gain.exponentialRampToValueAtTime(0.0001, tt + 0.08);
        }
        o.connect(g).connect(actx.destination); o.start(t); o.stop(t + n * 0.09 + 0.1);
      }
      setTimeout(chirp, 1500 + Math.random() * 6000);
    };
    setTimeout(chirp, 800);
    const cricket = () => {
      if (!actx) return;
      if (S.nightFactor > 0.6 && !S.gameOver) {
        const t = actx.currentTime, o = actx.createOscillator(), g = actx.createGain();
        o.frequency.value = 4200 + Math.random() * 600;
        for (let i = 0; i < 6; i++) { const tt = t + i * 0.055; g.gain.setValueAtTime(0, tt); g.gain.linearRampToValueAtTime(0.008, tt + 0.01); g.gain.linearRampToValueAtTime(0, tt + 0.045); }
        o.connect(g).connect(actx.destination); o.start(t); o.stop(t + 0.4);
      }
      setTimeout(cricket, 600 + Math.random() * 2500);
    };
    setTimeout(cricket, 2000);
  },
};
