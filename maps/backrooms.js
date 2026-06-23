// ============================================================
// LEVEL: THE BACKROOMS — enclosed maze, flat floor, low ceiling,
// fluorescent buzz, constant dread (always "night").
// Consumed by engine.js runGame().
// ============================================================
let flickerHold = 0, cycleT = 0, wasDark = false;

export const backrooms = {
  cfg: { WORLD_SIZE: 168, CELL: 8, WALL_H: 3.2, WALL_PROB: 0.32, HIDE_COUNT: 22, DUST_COUNT: 220,
    STALKER_MODEL: 'models/stalker_backrooms.glb', STALKER_SCALE: 0.82, STALKER_YAW: 0 },
  cfgMobile: { HIDE_COUNT: 16, DUST_COUNT: 90 },
  shadows: false,
  fog: { color: 0x6b6033, density: 0.045 },
  background: 0x6b6033,
  hideHint: 'Something is in here with you. RUN or HIDE (crouch in a dark alcove).',
  itemName: 'Almond water',
  winMessage: '✨ All ten gathered. A fire exit flickers open. ✨',
  scareOpts: {   // THE SMILER — dingy-yellow husk, glowing eyes, a grin too wide
    skin: [156, 142, 70], eye: '#fff2a0', mouth: 'grin', teeth: '#efe7c8',
    tint: 'rgba(150,135,30,0.12)',
  },

  createTextures(ctx) {
    const { makeCanvas, albedoTex, normalTex } = ctx.tex;
    const carpetC = makeCanvas(512, (c, s) => {
      c.fillStyle = '#8a7a2e'; c.fillRect(0, 0, s, s);
      for (let i = 0; i < 22000; i++) {
        const x = Math.random() * s, y = Math.random() * s;
        c.fillStyle = Math.random() < 0.5
          ? `rgba(${120 + Math.random()*40|0}, ${108 + Math.random()*36|0}, ${46 + Math.random()*22|0}, 0.18)`
          : `rgba(${70 + Math.random()*24|0}, ${62 + Math.random()*20|0}, ${24 + Math.random()*12|0}, 0.20)`;
        c.fillRect(x, y, 1.6, 1.6);
      }
      for (let i = 0; i < 40; i++) {
        const x = Math.random() * s, y = Math.random() * s, r = 8 + Math.random() * 40;
        const g = c.createRadialGradient(x, y, 0, x, y, r);
        g.addColorStop(0, 'rgba(40,34,12,0.30)'); g.addColorStop(1, 'rgba(40,34,12,0)');
        c.fillStyle = g; c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.fill();
      }
    });
    const carpetH = makeCanvas(256, (c, s) => {
      c.fillStyle = '#808080'; c.fillRect(0, 0, s, s);
      for (let i = 0; i < 9000; i++) { const v = 90 + Math.random() * 80 | 0; c.fillStyle = `rgba(${v},${v},${v},0.5)`; c.fillRect(Math.random() * s, Math.random() * s, 2, 2); }
    });
    const wallC = makeCanvas(512, (c, s) => {
      c.fillStyle = '#b59b1e'; c.fillRect(0, 0, s, s);
      for (let i = 0; i < 6000; i++) {
        const x = Math.random() * s, y = Math.random() * s;
        c.fillStyle = Math.random() < 0.5
          ? `rgba(${190 + Math.random()*30|0}, ${168 + Math.random()*28|0}, ${40 + Math.random()*24|0}, 0.10)`
          : `rgba(${130 + Math.random()*24|0}, ${110 + Math.random()*20|0}, ${24 + Math.random()*16|0}, 0.12)`;
        c.fillRect(x, y, 2, 2);
      }
      for (let i = 0; i < 5; i++) { c.fillStyle = 'rgba(150,128,28,0.10)'; c.fillRect(i * s / 5 + Math.random() * 6, 0, 2 + Math.random() * 3, s); }
      for (let i = 0; i < 18; i++) {
        const x = Math.random() * s, w = 10 + Math.random() * 40;
        const g = c.createLinearGradient(x, 0, x, s);
        g.addColorStop(0, 'rgba(60,48,12,0.0)'); g.addColorStop(0.4, 'rgba(60,48,12,0.22)'); g.addColorStop(1, 'rgba(60,48,12,0.0)');
        c.fillStyle = g; c.fillRect(x, Math.random() * s * 0.4, w, s);
      }
    });
    const wallH = makeCanvas(256, (c, s) => {
      c.fillStyle = '#808080'; c.fillRect(0, 0, s, s);
      for (let i = 0; i < 4000; i++) { const v = 110 + Math.random() * 40 | 0; c.fillStyle = `rgba(${v},${v},${v},0.4)`; c.fillRect(Math.random() * s, Math.random() * s, 2, 2); }
    });
    const ceilC = makeCanvas(256, (c, s) => {
      c.fillStyle = '#cfcab0'; c.fillRect(0, 0, s, s);
      for (let i = 0; i < 4000; i++) { const v = 180 + Math.random() * 50 | 0; c.fillStyle = `rgba(${v},${v},${v*0.93|0},0.25)`; c.fillRect(Math.random() * s, Math.random() * s, 2, 2); }
      c.strokeStyle = 'rgba(70,66,52,0.8)'; c.lineWidth = 6; c.strokeRect(0, 0, s, s);
    });
    return {
      carpet: albedoTex(carpetC, 1), carpetN: normalTex(carpetH, 1, 1.0),
      wall: albedoTex(wallC, 1), wallN: normalTex(wallH, 1, 0.8),
      ceiling: albedoTex(ceilC, 1),
    };
  },

  setupLights(ctx) {
    const { THREE, scene } = ctx;
    const hemi = new THREE.HemisphereLight(0xfff3c0, 0x6b5e22, 1.15);
    scene.add(hemi);
    const ambient = new THREE.AmbientLight(0xfff0b0, 0.85);
    scene.add(ambient);
    ctx.lvl.hemi = hemi; ctx.lvl.ambient = ambient;
  },

  createGround(ctx) {
    const { THREE, scene, CFG, dummy, TEX } = ctx;
    const W = CFG.WORLD_SIZE;
    TEX.carpet.repeat.set(W / 2, W / 2); TEX.carpetN.repeat.set(W / 2, W / 2);
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(W, W),
      new THREE.MeshStandardMaterial({ map: TEX.carpet, normalMap: TEX.carpetN, normalScale: new THREE.Vector2(0.6, 0.6), roughness: 1, metalness: 0, color: 0xb9a64a }));
    floor.rotation.x = -Math.PI / 2; scene.add(floor);

    TEX.ceiling.repeat.set(W / 4, W / 4);
    const ceil = new THREE.Mesh(new THREE.PlaneGeometry(W, W),
      new THREE.MeshStandardMaterial({ map: TEX.ceiling, roughness: 0.9, metalness: 0, color: 0xb8b49a }));
    ceil.rotation.x = Math.PI / 2; ceil.position.y = CFG.WALL_H; scene.add(ceil);

    const panelMat = new THREE.MeshBasicMaterial({ color: 0xfff7d2, fog: true });
    const panelGeo = new THREE.PlaneGeometry(2.2, 0.9); panelGeo.rotateX(Math.PI / 2);
    const step = CFG.CELL * 2, coords = [];
    for (let x = -W / 2 + step; x < W / 2; x += step)
      for (let z = -W / 2 + step; z < W / 2; z += step) coords.push([x, z]);
    const panelMesh = new THREE.InstancedMesh(panelGeo, panelMat, coords.length);
    coords.forEach((c, i) => {
      dummy.position.set(c[0] + (Math.random() - 0.5) * 3, CFG.WALL_H - 0.02, c[1] + (Math.random() - 0.5) * 3);
      dummy.rotation.set(0, 0, 0); dummy.scale.setScalar(1); dummy.updateMatrix(); panelMesh.setMatrixAt(i, dummy.matrix);
    });
    scene.add(panelMesh);
    ctx.lvl.panelMat = panelMat;
  },

  createWorld(ctx) {
    const { THREE, scene, CFG, dummy, S, TEX } = ctx;
    const treePositions = [], bushPositions = [], colliders = [], walls = [], openCells = [];
    const W = CFG.WORLD_SIZE, CELL = CFG.CELL, H = CFG.WALL_H, TH = 0.5;
    const N = Math.round(W / CELL), half = W / 2;
    const line = (g) => -half + CELL * g, center = (g) => -half + CELL * (g + 0.5);
    const SPAWN = { x: S.player.x, z: S.player.z };
    const key = (a, b) => a * 1024 + b;
    const blockV = new Set(), blockH = new Set();

    const mats = [];
    const addWall = (cx, cz, sx, sz) => {
      dummy.position.set(cx, 0, cz); dummy.rotation.set(0, 0, 0); dummy.scale.set(sx, H, sz);
      dummy.updateMatrix(); mats.push(dummy.matrix.clone());
      walls.push({ minx: cx - sx / 2, maxx: cx + sx / 2, minz: cz - sz / 2, maxz: cz + sz / 2 });
    };
    const nearSpawn = (x, z) => (x - SPAWN.x) ** 2 + (z - SPAWN.z) ** 2 < 12 * 12;

    for (let g = 0; g < N; g++) {
      addWall(line(0), center(g), TH, CELL); addWall(line(N), center(g), TH, CELL);
      addWall(center(g), line(0), CELL, TH); addWall(center(g), line(N), CELL, TH);
    }
    for (let gx = 1; gx < N; gx++) for (let gz = 0; gz < N; gz++)
      if (Math.random() < CFG.WALL_PROB && !nearSpawn(line(gx), center(gz))) { addWall(line(gx), center(gz), TH, CELL); blockV.add(key(gx, gz)); }
    for (let gz = 1; gz < N; gz++) for (let gx = 0; gx < N; gx++)
      if (Math.random() < CFG.WALL_PROB && !nearSpawn(center(gx), line(gz))) { addWall(center(gx), line(gz), CELL, TH); blockH.add(key(gx, gz)); }

    const boxGeo = new THREE.BoxGeometry(1, 1, 1); boxGeo.translate(0, 0.5, 0);
    const wallMat = new THREE.MeshStandardMaterial({ map: TEX.wall, normalMap: TEX.wallN, normalScale: new THREE.Vector2(0.5, 0.5), roughness: 1, metalness: 0, color: 0xc9af2a });
    const wallMesh = new THREE.InstancedMesh(boxGeo, wallMat, mats.length);
    for (let i = 0; i < mats.length; i++) wallMesh.setMatrixAt(i, mats[i]);
    wallMesh.instanceMatrix.needsUpdate = true; scene.add(wallMesh);

    for (let gx = 0; gx < N; gx++) for (let gz = 0; gz < N; gz++) openCells.push({ x: center(gx), z: center(gz) });
    for (let i = 0; i < CFG.HIDE_COUNT; i++) { const c = openCells[(Math.random() * openCells.length) | 0]; bushPositions.push({ x: c.x, z: c.z }); }

    const dustGeo = new THREE.BufferGeometry();
    const dustPos = new Float32Array(CFG.DUST_COUNT * 3);
    for (let i = 0; i < CFG.DUST_COUNT; i++) { dustPos[i * 3] = (Math.random() - 0.5) * 30; dustPos[i * 3 + 1] = Math.random() * CFG.WALL_H; dustPos[i * 3 + 2] = (Math.random() - 0.5) * 30; }
    dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
    const dust = new THREE.Points(dustGeo, new THREE.PointsMaterial({ color: 0xfff8e0, size: 0.03, transparent: true, opacity: 0.4, blending: THREE.AdditiveBlending, depthWrite: false }));
    scene.add(dust);

    function update(t) { dust.position.set(S.player.x, 0, S.player.z); dust.rotation.y = t * 0.01; }

    function segBlocked(ax, az, bx, bz) {
      const dx = bx - ax, dz = bz - az;
      for (const w of walls) {
        let t0 = 0, t1 = 1;
        if (Math.abs(dx) < 1e-6) { if (ax < w.minx || ax > w.maxx) continue; }
        else { let ta = (w.minx - ax) / dx, tb = (w.maxx - ax) / dx; if (ta > tb) { const s = ta; ta = tb; tb = s; } t0 = Math.max(t0, ta); t1 = Math.min(t1, tb); if (t0 > t1) continue; }
        if (Math.abs(dz) < 1e-6) { if (az < w.minz || az > w.maxz) continue; }
        else { let ta = (w.minz - az) / dz, tb = (w.maxz - az) / dz; if (ta > tb) { const s = ta; ta = tb; tb = s; } t0 = Math.max(t0, ta); t1 = Math.min(t1, tb); if (t0 > t1) continue; }
        return true;
      }
      return false;
    }
    const inB = (gx, gz) => gx >= 0 && gz >= 0 && gx < N && gz < N;
    const toCell = (x, z) => ({ gx: Math.max(0, Math.min(N - 1, Math.floor((x + half) / CELL))), gz: Math.max(0, Math.min(N - 1, Math.floor((z + half) / CELL))) });
    const edgeOpen = (gx, gz, nx, nz) => {
      if (nx === gx - 1) return !blockV.has(key(gx, gz));
      if (nx === gx + 1) return !blockV.has(key(gx + 1, gz));
      if (nz === gz - 1) return !blockH.has(key(gx, gz));
      if (nz === gz + 1) return !blockH.has(key(gx, gz + 1));
      return false;
    };
    function findPath(sx, sz, tx, tz) {
      const s = toCell(sx, sz), g = toCell(tx, tz);
      const sk = key(s.gx, s.gz), gk = key(g.gx, g.gz);
      if (sk === gk) return [{ x: tx, z: tz }];
      const open = [sk], came = new Map(), gScore = new Map([[sk, 0]]), fScore = new Map([[sk, 0]]), seen = new Set();
      let guard = 0;
      while (open.length && guard++ < 5000) {
        let bi = 0; for (let i = 1; i < open.length; i++) if ((fScore.get(open[i]) ?? 1e9) < (fScore.get(open[bi]) ?? 1e9)) bi = i;
        const cur = open.splice(bi, 1)[0];
        if (cur === gk) break;
        seen.add(cur);
        const cgx = (cur / 1024) | 0, cgz = cur % 1024;
        for (const [nx, nz] of [[cgx - 1, cgz], [cgx + 1, cgz], [cgx, cgz - 1], [cgx, cgz + 1]]) {
          if (!inB(nx, nz) || !edgeOpen(cgx, cgz, nx, nz)) continue;
          const nk = key(nx, nz);
          if (seen.has(nk)) continue;
          const tent = (gScore.get(cur) ?? 1e9) + 1;
          if (tent < (gScore.get(nk) ?? 1e9)) {
            came.set(nk, cur); gScore.set(nk, tent);
            fScore.set(nk, tent + Math.abs(nx - g.gx) + Math.abs(nz - g.gz));
            if (!open.includes(nk)) open.push(nk);
          }
        }
      }
      if (!came.has(gk)) return null;
      const path = []; let cur = gk;
      while (cur !== sk) { const cgx = (cur / 1024) | 0, cgz = cur % 1024; path.push({ x: center(cgx), z: center(cgz) }); cur = came.get(cur); }
      path.reverse(); path.push({ x: tx, z: tz });
      return path;
    }

    return { treePositions, bushPositions, colliders, walls, openCells, update, segBlocked, findPath };
  },

  updateAmbience(dt, ctx) {
    const { S, lvl, ui, showMessage } = ctx;
    S.nightFactor = 1;   // the entity never leaves these halls

    // atmospheric brown-out: mostly lit, with sudden dark spells for dread.
    // Lighting only — it does NOT control the stalker.
    cycleT += dt;
    const LIT = 30, DARK = 12, FADE = 3, period = LIT + DARK;
    const tt = cycleT % period;
    let dk;
    if (tt < LIT - FADE) dk = 0;
    else if (tt < LIT) dk = (tt - (LIT - FADE)) / FADE;
    else if (tt < period - FADE) dk = 1;
    else dk = 1 - (tt - (period - FADE)) / FADE;

    flickerHold -= dt;
    if (flickerHold <= 0) flickerHold = 0.4 + Math.random() * 4.5;
    const buzz = 0.95 + Math.sin(performance.now() * 0.05) * 0.05;
    const transition = dk > 0.05 && dk < 0.95;
    const glitch = (flickerHold < 0.12 || Math.random() < (transition ? 0.28 : 0.02)) ? (0.25 + Math.random() * 0.5) : 1.0;
    const f = buzz * glitch;
    const lit = 1 - dk * 0.9;
    lvl.hemi.intensity = (0.1 + 0.5 * lit) * f;
    lvl.ambient.intensity = (0.07 + 0.35 * lit) * f;
    if (lvl.panelMat) { const p = lit * f; lvl.panelMat.color.setRGB(p, 0.97 * p, 0.82 * p); }

    if (S.locked && !S.wasNight) {
      S.wasNight = true; ui.daynight.textContent = '⚠ The Backrooms';
      showMessage('You noclipped out of reality. Find 10 and escape — and the lights do not hold. Press F for light.', 5200);
    }
    const dark = dk > 0.6;
    if (dark && !wasDark) { wasDark = true; ui.daynight.textContent = '🛑 LIGHTS OUT'; showMessage('The fluorescents brown out — it is right there in the dark.', 2800); }
    else if (!dark && wasDark) { wasDark = false; ui.daynight.textContent = '⚠ The Backrooms'; showMessage('The hum returns. The lights hold... for now.', 2000); }
  },

  // ----------------------------------------------------------
  // CREATURE — THE SMILER: a tall, pale, dingy-yellow husk with absurdly
  // long dangling arms and a wide glowing grin. Walks (no hover). Supplied
  // to the engine via createCreatureBody.
  // ----------------------------------------------------------
  createCreatureBody({ THREE, enemy }) {
    const rig = new THREE.Group(); enemy.add(rig);
    const skin = new THREE.MeshStandardMaterial({ color: 0xb6a878, roughness: 0.85 });   // dingy backrooms-yellow husk
    const dark = new THREE.MeshStandardMaterial({ color: 0x2a2616, roughness: 0.9 });

    // long thin legs (pivot at hip)
    const legGeo = new THREE.CylinderGeometry(0.1, 0.07, 1.35, 8); legGeo.translate(0, -0.67, 0);
    const legL = new THREE.Mesh(legGeo, skin); legL.position.set(-0.18, 1.35, 0);
    const legR = new THREE.Mesh(legGeo, skin); legR.position.set(0.18, 1.35, 0);
    const footGeo = new THREE.BoxGeometry(0.2, 0.1, 0.4); footGeo.translate(0, 0, 0.08);
    const footL = new THREE.Mesh(footGeo, dark); footL.position.y = -1.3; legL.add(footL);
    const footR = new THREE.Mesh(footGeo, dark); footR.position.y = -1.3; legR.add(footR);

    // gaunt tall torso
    const torso = new THREE.Group(); torso.position.y = 1.35; rig.add(torso, legL, legR);
    const chest = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.18, 1.0, 10), skin); chest.position.y = 0.5; torso.add(chest);
    const ribs = new THREE.Mesh(new THREE.SphereGeometry(0.26, 12, 10), skin); ribs.scale.set(1, 0.7, 0.7); ribs.position.y = 0.78; torso.add(ribs);

    // VERY long arms that dangle past the knees (pivot at shoulder)
    const armGeo = new THREE.CylinderGeometry(0.07, 0.045, 1.7, 8); armGeo.translate(0, -0.85, 0);
    const armL = new THREE.Mesh(armGeo, skin); armL.position.set(-0.3, 0.92, 0); torso.add(armL);
    const armR = new THREE.Mesh(armGeo, skin); armR.position.set(0.3, 0.92, 0); torso.add(armR);
    const handGeo = new THREE.ConeGeometry(0.09, 0.3, 6); handGeo.translate(0, -0.15, 0);   // tapered claw
    const handL = new THREE.Mesh(handGeo, skin); handL.position.y = -1.7; armL.add(handL);
    const handR = new THREE.Mesh(handGeo, skin); handR.position.y = -1.7; armR.add(handR);

    // small head with a wide glowing grin + crescent eyes
    const head = new THREE.Group(); head.position.y = 1.12; torso.add(head);
    const skull = new THREE.Mesh(new THREE.SphereGeometry(0.17, 16, 14), skin); skull.scale.set(0.95, 1.05, 0.95); head.add(skull);
    const eyeMat = new THREE.MeshBasicMaterial({ color: 0xfff0a0, fog: false });
    const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.03, 8, 8), eyeMat); eyeL.position.set(-0.07, 0.05, 0.14); eyeL.scale.set(1.4, 0.7, 1); head.add(eyeL);
    const eyeR = eyeL.clone(); eyeR.position.x = 0.07; head.add(eyeR);
    const grinMat = new THREE.MeshBasicMaterial({ color: 0xfff4c0, fog: false });
    const grin = new THREE.Mesh(new THREE.TorusGeometry(0.085, 0.022, 6, 12, Math.PI), grinMat);   // upward arc = grin
    grin.position.set(0, -0.04, 0.15); grin.rotation.z = Math.PI; head.add(grin);
    const eyeGlow = new THREE.PointLight(0xfff0a0, 0.5, 5, 2); eyeGlow.position.set(0, 0.02, 0.2); head.add(eyeGlow);
    head.rotation.x = 0.06;

    const proceduralParts = [legL, legR, chest, ribs, armL, armR, handL, handR, skull, eyeL, eyeR, grin, eyeGlow];

    function setAlert(alert) {
      const c = alert ? 0xff2a10 : 0xfff0a0;
      eyeMat.color.setHex(c); grinMat.color.setHex(alert ? 0xff5530 : 0xfff4c0);
      eyeGlow.color.setHex(alert ? 0xff3415 : 0xfff0a0); eyeGlow.intensity = alert ? 2.8 : 0.5;
    }
    function animate(t, info) {
      const moving = info.moving;
      const sp = info.state === 'chase' ? 7 : 3.2;
      const ph = t * sp;
      const swing = Math.sin(ph) * (moving ? 0.7 : 0.03);
      legL.rotation.x = swing; legR.rotation.x = -swing;
      footL.rotation.x = -swing * 0.5; footR.rotation.x = swing * 0.5;
      // arms hang and swing lazily, with a constant creepy dangle sway
      const dangle = Math.sin(t * 1.6) * 0.08;
      armL.rotation.x = -swing * 0.5 + dangle; armR.rotation.x = swing * 0.5 - dangle;
      armL.rotation.z = 0.05 + Math.sin(t * 1.1) * 0.04; armR.rotation.z = -0.05 - Math.sin(t * 1.1) * 0.04;
      torso.rotation.x = (info.state === 'chase' ? 0.18 : 0.04) + (moving ? Math.abs(Math.sin(ph)) * 0.02 : 0);
      head.rotation.z = Math.sin(t * 0.9) * 0.12;   // slow unsettling head tilt
      rig.position.y = moving ? Math.abs(Math.sin(ph)) * 0.06 : 0;
    }
    return { proceduralParts, setAlert, animate };
  },

  // ----------------------------------------------------------
  // COLLECTIBLE — a glowing carton of almond water
  // ----------------------------------------------------------
  buildCollectible({ THREE, beamGeo }) {
    const g = new THREE.Group();
    const carton = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.6, 0.34),
      new THREE.MeshStandardMaterial({ color: 0xf3efe2, roughness: 0.6, emissive: 0xbfe0ff, emissiveIntensity: 0.6 }));
    carton.position.y = 0.42;
    const label = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.2, 0.36),
      new THREE.MeshStandardMaterial({ color: 0x3a78c8, roughness: 0.5, emissive: 0x1c4fa0, emissiveIntensity: 0.4 }));
    label.position.y = 0.42;
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.1, 8),
      new THREE.MeshStandardMaterial({ color: 0xe0e0e0, roughness: 0.4 }));
    cap.position.set(0.09, 0.76, 0.09);
    const light = new THREE.PointLight(0xbfe0ff, 4, 12, 2); light.position.y = 0.7;
    const beam = new THREE.Mesh(beamGeo, new THREE.MeshBasicMaterial({ color: 0xcfe6ff, transparent: true, opacity: 0.16, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }));
    g.add(carton, label, cap, light, beam);
    function pulse(t, nf) {
      const p = 1.0 + Math.sin(t * 2.4 + g.position.x) * 0.45;
      carton.material.emissiveIntensity = 0.4 + p * 0.4 + nf * 0.6;
      light.intensity = 3 + p * 2 + nf * 3;
      beam.material.opacity = 0.10 + nf * 0.14 + Math.sin(t * 1.8 + g.position.z) * 0.04;
      g.rotation.y = t * 0.5;
    }
    return { group: g, pulse };
  },

  startAmbient(actx, S) {
    [120, 60].forEach((hz, i) => {
      const o = actx.createOscillator(); o.type = i ? 'sine' : 'sawtooth'; o.frequency.value = hz;
      const g = actx.createGain(); g.gain.value = i ? 0.012 : 0.018;
      const flick = actx.createOscillator(); flick.type = 'square'; flick.frequency.value = 0.5 + i * 1.3;
      const fg = actx.createGain(); fg.gain.value = i ? 0.004 : 0.006; flick.connect(fg).connect(g.gain); flick.start();
      o.connect(g).connect(actx.destination); o.start();
    });
  },
};
