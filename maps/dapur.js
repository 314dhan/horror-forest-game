// ============================================================
// LEVEL: DAPUR MBG — an abandoned "Makan Bergizi Gratis" catering kitchen.
// Endless stainless tray-racks under a dead range hood, blue epoxy floor
// gone tacky, trays of food left to rot. Something still works the line.
// Bag ten meal trays and find the way out. Consumed by engine.js runGame().
// ============================================================
let flickerHold = 0, cycleT = 0, wasDark = false;

export const dapur = {
  cfg: {
    WORLD_SIZE: 114, CELL: 6, WALL_H: 3.6, SHELF_H: 2.3, WALL_PROB: 0.30,
    HIDE_COUNT: 20, DUST_COUNT: 180,
    STALKER_MODEL: 'models/stalker_dapur.glb', STALKER_SCALE: 0.88, STALKER_YAW: 0,
  },
  cfgMobile: { WALL_PROB: 0.27, HIDE_COUNT: 14, DUST_COUNT: 80 },
  shadows: false,
  fog: { color: 0xb6c0c2, density: 0.032 },
  background: 0xb6c0c2,
  hideHint: 'The cook still walks the line after dark. RUN or HIDE (crouch behind the tray stacks).',
  itemName: 'Nampan makan bergizi',
  winMessage: '✨ All ten trays bagged. The loading-bay door rattles up — you escape the kitchen. ✨',
  scareOpts: {   // THE COOK — sallow, masked, hairnet, dragging a bloody cleaver
    skin: [170, 158, 128], eye: '#ff3a20', mouth: 'mask', maskColor: '#eef1f0',
    cap: '#e9e7df', capDots: true, tint: 'rgba(30,90,130,0.12)',
    paintExtra(ctx, s, cx, cy) {
      ctx.save();
      ctx.translate(s * 0.8, s * 0.34); ctx.rotate(0.5);
      ctx.fillStyle = '#c7ced2'; ctx.fillRect(-60, -10, 120, 150);                 // cleaver blade
      ctx.fillStyle = 'rgba(255,255,255,0.5)'; ctx.fillRect(-50, 0, 14, 130);       // glint
      ctx.fillStyle = '#2a2c2e'; ctx.fillRect(-14, 140, 28, 80);                    // handle
      ctx.fillStyle = 'rgba(140,18,14,0.7)'; ctx.beginPath(); ctx.ellipse(20, 70, 30, 60, 0.3, 0, Math.PI * 2); ctx.fill();   // blood smear
      ctx.restore();
    },
  },

  // ----------------------------------------------------------
  // TEXTURES — epoxy floor / steel wall / metal ceiling / tray rack / sign
  // ----------------------------------------------------------
  createTextures(ctx) {
    const { makeCanvas, albedoTex, normalTex } = ctx.tex;

    // glossy blue epoxy floor with scuffs + faint puddle sheen
    const floorC = makeCanvas(512, (c, s) => {
      c.fillStyle = '#2f6f93'; c.fillRect(0, 0, s, s);
      for (let i = 0; i < 5000; i++) { const v = Math.random(); c.fillStyle = `rgba(${30 + v * 40 | 0},${90 + v * 50 | 0},${120 + v * 50 | 0},0.10)`; c.fillRect(Math.random() * s, Math.random() * s, 3, 3); }
      for (let i = 0; i < 40; i++) {   // scuffs / drag marks
        c.strokeStyle = `rgba(20,40,55,${0.05 + Math.random() * 0.12})`; c.lineWidth = 1 + Math.random() * 2;
        c.beginPath(); const x = Math.random() * s, y = Math.random() * s; c.moveTo(x, y); c.lineTo(x + (Math.random() - 0.5) * 80, y + (Math.random() - 0.5) * 30); c.stroke();
      }
      for (let i = 0; i < 12; i++) {   // dried stains
        const x = Math.random() * s, y = Math.random() * s, r = 10 + Math.random() * 36;
        const g = c.createRadialGradient(x, y, 0, x, y, r);
        g.addColorStop(0, 'rgba(40,30,18,0.18)'); g.addColorStop(1, 'rgba(40,30,18,0)');
        c.fillStyle = g; c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.fill();
      }
    });
    const floorH = makeCanvas(256, (c, s) => {
      c.fillStyle = '#888'; c.fillRect(0, 0, s, s);
      for (let i = 0; i < 6000; i++) { const v = 110 + Math.random() * 40 | 0; c.fillStyle = `rgba(${v},${v},${v},0.4)`; c.fillRect(Math.random() * s, Math.random() * s, 2, 2); }
    });

    // wall: white upper, brushed-steel splashback lower band
    const wallC = makeCanvas(512, (c, s) => {
      c.fillStyle = '#e9ebea'; c.fillRect(0, 0, s, s);
      for (let i = 0; i < 3000; i++) { const v = 225 + Math.random() * 24 | 0; c.fillStyle = `rgba(${v},${v},${v},0.10)`; c.fillRect(Math.random() * s, Math.random() * s, 3, 3); }
      // steel splashback on the lower ~40%
      c.fillStyle = '#b9bfc2'; c.fillRect(0, s * 0.6, s, s * 0.4);
      for (let i = 0; i < 220; i++) { c.strokeStyle = `rgba(150,158,162,${0.15 + Math.random() * 0.2})`; c.beginPath(); const y = s * 0.6 + Math.random() * s * 0.4; c.moveTo(0, y); c.lineTo(s, y); c.stroke(); }
      c.fillStyle = 'rgba(90,96,100,0.5)'; c.fillRect(0, s * 0.6 - 2, s, 3);
    });

    // ceiling: corrugated metal sheet
    const ceilC = makeCanvas(256, (c, s) => {
      c.fillStyle = '#c2c6c5'; c.fillRect(0, 0, s, s);
      for (let i = 0; i < s; i += 12) { c.fillStyle = 'rgba(120,126,128,0.5)'; c.fillRect(i, 0, 5, s); c.fillStyle = 'rgba(255,255,255,0.18)'; c.fillRect(i + 6, 0, 3, s); }
      for (let i = 0; i < 30; i++) { c.fillStyle = `rgba(110,80,50,${0.04 + Math.random() * 0.08})`; const x = Math.random() * s, y = Math.random() * s; c.beginPath(); c.arc(x, y, 4 + Math.random() * 14, 0, Math.PI * 2); c.fill(); }   // rust spots
    });

    // tray rack: stainless shelves stacked with segmented meal trays of food
    const rackC = makeCanvas(512, (c, s) => {
      c.fillStyle = '#a9b0b4'; c.fillRect(0, 0, s, s);   // steel frame backing
      const rows = 5, rh = s / rows;
      for (let r = 0; r < rows; r++) {
        const y0 = r * rh;
        c.fillStyle = '#cfd5d8'; c.fillRect(0, y0 + 2, s, rh - 8);            // shelf shelf
        c.fillStyle = 'rgba(0,0,0,0.22)'; c.fillRect(0, y0 + rh - 6, s, 4);   // shadow gap
        // a row of steel meal trays (each a 2x3 segmented tray with food)
        let x = 6;
        const tw = 70, th = rh - 14;
        while (x < s - tw * 0.5) {
          c.fillStyle = '#d7dde0'; c.fillRect(x, y0 + 6, tw, th);            // tray
          c.strokeStyle = 'rgba(80,88,92,0.7)'; c.lineWidth = 2; c.strokeRect(x, y0 + 6, tw, th);
          // 6 compartments with food
          const foods = ['#f1efe6', '#f1efe6', '#7faa55', '#e8902a', '#caa53a', '#b8543a'];   // rice, rice, veg, orange, egg, sambal
          for (let cy = 0; cy < 2; cy++) for (let cx = 0; cx < 3; cx++) {
            const px = x + 4 + cx * (tw - 8) / 3, py = y0 + 9 + cy * (th - 6) / 2;
            const pw = (tw - 8) / 3 - 3, ph = (th - 6) / 2 - 3;
            c.fillStyle = '#c2c8cb'; c.fillRect(px, py, pw, ph);             // steel cell
            c.fillStyle = foods[(cy * 3 + cx) % foods.length];
            c.beginPath(); c.ellipse(px + pw / 2, py + ph / 2, pw * 0.36, ph * 0.36, 0, 0, Math.PI * 2); c.fill();
          }
          x += tw + 8;
        }
      }
    });

    // blue Badan Gizi Nasional / Dapur MBG sign
    const bannerC = makeCanvas(1024, (c, s) => {
      const h = s / 4;
      c.fillStyle = '#1f5fae'; c.fillRect(0, 0, s, h);
      c.fillStyle = '#7fb2e6'; c.fillRect(0, h * 0.84, s, h * 0.06);
      c.fillStyle = '#ffffff'; c.font = 'bold 66px Arial'; c.textAlign = 'center'; c.textBaseline = 'middle';
      c.fillText('BADAN GIZI NASIONAL', s / 2, h * 0.32);
      c.font = 'bold 92px Arial'; c.fillText('DAPUR  MBG', s / 2, h * 0.64);
    });

    return {
      floor: albedoTex(floorC, 1), floorN: normalTex(floorH, 1, 0.6),
      wall: albedoTex(wallC, 1),
      ceiling: albedoTex(ceilC, 1),
      rack: albedoTex(rackC, 1),
      banner: albedoTex(bannerC, 1),
    };
  },

  // ----------------------------------------------------------
  // LIGHTS — cold fluorescent fill, dimmed + flickering after hours
  // ----------------------------------------------------------
  setupLights(ctx) {
    const { THREE, scene } = ctx;
    const hemi = new THREE.HemisphereLight(0xf2f6ff, 0x9aa2a4, 1.0);
    scene.add(hemi);
    const ambient = new THREE.AmbientLight(0xeaf2ff, 0.65);
    scene.add(ambient);
    ctx.lvl.hemi = hemi; ctx.lvl.ambient = ambient;
  },

  // ----------------------------------------------------------
  // GROUND — epoxy floor + metal ceiling with fluorescent strips
  // ----------------------------------------------------------
  createGround(ctx) {
    const { THREE, scene, CFG, dummy, TEX } = ctx;
    const W = CFG.WORLD_SIZE;

    TEX.floor.repeat.set(W / 4, W / 4); TEX.floorN.repeat.set(W / 4, W / 4);
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(W, W),
      new THREE.MeshStandardMaterial({ map: TEX.floor, normalMap: TEX.floorN, normalScale: new THREE.Vector2(0.25, 0.25), roughness: 0.4, metalness: 0.15, color: 0xffffff }));
    floor.rotation.x = -Math.PI / 2; scene.add(floor);

    TEX.ceiling.repeat.set(W / 4, W / 4);
    const ceil = new THREE.Mesh(new THREE.PlaneGeometry(W, W),
      new THREE.MeshStandardMaterial({ map: TEX.ceiling, roughness: 0.85, metalness: 0.2, color: 0xc2c6c5 }));
    ceil.rotation.x = Math.PI / 2; ceil.position.y = CFG.WALL_H; scene.add(ceil);

    const panelMat = new THREE.MeshBasicMaterial({ color: 0xf4f8ff, fog: true });
    const panelGeo = new THREE.PlaneGeometry(CFG.CELL * 0.75, 0.5); panelGeo.rotateX(Math.PI / 2);
    const step = CFG.CELL * 2, coords = [];
    for (let x = -W / 2 + step; x < W / 2; x += step)
      for (let z = -W / 2 + step; z < W / 2; z += step) coords.push([x, z]);
    const panelMesh = new THREE.InstancedMesh(panelGeo, panelMat, coords.length);
    coords.forEach((p, i) => {
      dummy.position.set(p[0] + (Math.random() - 0.5) * 2, CFG.WALL_H - 0.03, p[1] + (Math.random() - 0.5) * 2);
      dummy.rotation.set(0, 0, 0); dummy.scale.setScalar(1); dummy.updateMatrix(); panelMesh.setMatrixAt(i, dummy.matrix);
    });
    scene.add(panelMesh);
    ctx.lvl.panelMat = panelMat;
  },

  // ----------------------------------------------------------
  // WORLD — a maze of stainless tray-racks (backrooms-style grid)
  // ----------------------------------------------------------
  createWorld(ctx) {
    const { THREE, scene, CFG, dummy, S, TEX } = ctx;
    const treePositions = [], bushPositions = [], colliders = [], walls = [], openCells = [];
    const W = CFG.WORLD_SIZE, CELL = CFG.CELL, H = CFG.WALL_H, SH = CFG.SHELF_H, TH = 0.5;
    const N = Math.round(W / CELL), half = W / 2;
    const line = (g) => -half + CELL * g, center = (g) => -half + CELL * (g + 0.5);
    const SPAWN = { x: S.player.x, z: S.player.z };
    const key = (a, b) => a * 1024 + b;
    const blockV = new Set(), blockH = new Set();
    const nearSpawn = (x, z) => (x - SPAWN.x) ** 2 + (z - SPAWN.z) ** 2 < 13 * 13;

    const wallSegs = [], rackSegs = [];
    const addSeg = (arr, cx, cz, sx, sz) => {
      arr.push({ cx, cz, sx, sz });
      walls.push({ minx: cx - sx / 2, maxx: cx + sx / 2, minz: cz - sz / 2, maxz: cz + sz / 2 });
    };

    for (let g = 0; g < N; g++) {
      addSeg(wallSegs, line(0), center(g), TH, CELL); addSeg(wallSegs, line(N), center(g), TH, CELL);
      addSeg(wallSegs, center(g), line(0), CELL, TH); addSeg(wallSegs, center(g), line(N), CELL, TH);
    }
    for (let gx = 1; gx < N; gx++) for (let gz = 0; gz < N; gz++)
      if (Math.random() < CFG.WALL_PROB && !nearSpawn(line(gx), center(gz))) { addSeg(rackSegs, line(gx), center(gz), TH, CELL); blockV.add(key(gx, gz)); }
    for (let gz = 1; gz < N; gz++) for (let gx = 0; gx < N; gx++)
      if (Math.random() < CFG.WALL_PROB && !nearSpawn(center(gx), line(gz))) { addSeg(rackSegs, center(gx), line(gz), CELL, TH); blockH.add(key(gx, gz)); }

    const boxGeo = new THREE.BoxGeometry(1, 1, 1); boxGeo.translate(0, 0.5, 0);
    const buildInstanced = (segs, mat, h, yBase = 0) => {
      if (!segs.length) return;
      const mesh = new THREE.InstancedMesh(boxGeo, mat, segs.length);
      segs.forEach((sg, i) => {
        dummy.position.set(sg.cx, yBase, sg.cz); dummy.rotation.set(0, 0, 0); dummy.scale.set(sg.sx, h, sg.sz);
        dummy.updateMatrix(); mesh.setMatrixAt(i, dummy.matrix);
      });
      mesh.instanceMatrix.needsUpdate = true; scene.add(mesh);
    };
    const wallMat = new THREE.MeshStandardMaterial({ map: TEX.wall, roughness: 0.85, metalness: 0.1, color: 0xeef0ef });
    const rackMat = new THREE.MeshStandardMaterial({ map: TEX.rack, roughness: 0.55, metalness: 0.45 });
    const steelMat = new THREE.MeshStandardMaterial({ color: 0xc6ccce, roughness: 0.4, metalness: 0.6 });
    buildInstanced(wallSegs, wallMat, H);
    buildInstanced(rackSegs, rackMat, SH);
    // brushed-steel top rail on every rack run
    const railSegs = rackSegs.map((sg) => ({ cx: sg.cx, cz: sg.cz, sx: sg.sx + 0.1, sz: sg.sz + 0.1 }));
    buildInstanced(railSegs, steelMat, 0.12, SH);

    // signage hung over a couple of aisles near spawn
    for (const bz of [SPAWN.z - 6, SPAWN.z - 18]) {
      const banner = new THREE.Mesh(new THREE.PlaneGeometry(9, 1.8), new THREE.MeshBasicMaterial({ map: TEX.banner }));
      banner.position.set(SPAWN.x, H - 0.95, bz); scene.add(banner);
    }

    // --- navmesh helpers ---
    const inB = (gx, gz) => gx >= 0 && gz >= 0 && gx < N && gz < N;
    const toCell = (x, z) => ({ gx: Math.max(0, Math.min(N - 1, Math.floor((x + half) / CELL))), gz: Math.max(0, Math.min(N - 1, Math.floor((z + half) / CELL))) });
    const edgeOpen = (gx, gz, nx, nz) => {
      if (nx === gx - 1) return !blockV.has(key(gx, gz));
      if (nx === gx + 1) return !blockV.has(key(gx + 1, gz));
      if (nz === gz - 1) return !blockH.has(key(gx, gz));
      if (nz === gz + 1) return !blockH.has(key(gx, gz + 1));
      return false;
    };

    // reachable-from-spawn flood fill — no sealed pockets host items/decor/cook
    const reachable = new Set();
    {
      const s0 = toCell(SPAWN.x, SPAWN.z), stack = [key(s0.gx, s0.gz)];
      reachable.add(key(s0.gx, s0.gz));
      while (stack.length) {
        const cur = stack.pop(), cgx = (cur / 1024) | 0, cgz = cur % 1024;
        for (const [nx, nz] of [[cgx - 1, cgz], [cgx + 1, cgz], [cgx, cgz - 1], [cgx, cgz + 1]]) {
          if (!inB(nx, nz) || !edgeOpen(cgx, cgz, nx, nz)) continue;
          const nk = key(nx, nz);
          if (!reachable.has(nk)) { reachable.add(nk); stack.push(nk); }
        }
      }
    }
    const reachableCells = [];
    for (let gx = 0; gx < N; gx++) for (let gz = 0; gz < N; gz++) if (reachable.has(key(gx, gz))) reachableCells.push({ gx, gz, x: center(gx), z: center(gz) });

    const occupied = new Set();
    const pickFreeCell = () => {
      for (let k = 0; k < 30; k++) {
        const c = reachableCells[(Math.random() * reachableCells.length) | 0];
        if (!c || nearSpawn(c.x, c.z) || occupied.has(key(c.gx, c.gz))) continue;
        return c;
      }
      return null;
    };

    // --- hide spots: stacks of empty steel trays to crouch behind ---
    const trayMat = new THREE.MeshStandardMaterial({ color: 0xc8ced1, roughness: 0.45, metalness: 0.55 });
    for (let placed = 0; placed < CFG.HIDE_COUNT; placed++) {
      const c = pickFreeCell();
      if (!c) break;
      occupied.add(key(c.gx, c.gz));
      const grp = new THREE.Group();
      for (let i = 0; i < 10; i++) {
        const tray = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.06, 0.7), trayMat);
        tray.position.set((i % 2) * 0.12 - 0.06, 0.12 + i * 0.075, 0);
        grp.add(tray);
      }
      grp.position.set(c.x, 0, c.z); scene.add(grp);
      colliders.push({ x: c.x, z: c.z, r: 0.85, top: 0.9 });
      bushPositions.push({ x: c.x, z: c.z });
    }

    // --- decor: big steel stockpots / woks on burner stands ---
    const potMat = new THREE.MeshStandardMaterial({ color: 0x9aa1a4, roughness: 0.35, metalness: 0.7 });
    const standMat = new THREE.MeshStandardMaterial({ color: 0x2b2e30, roughness: 0.8, metalness: 0.3 });
    for (let clusters = 0; clusters < 5; clusters++) {
      const c = pickFreeCell();
      if (!c) break;
      occupied.add(key(c.gx, c.gz));
      for (let i = 0; i < 3; i++) {
        const px = c.x - 1.1 + i * 1.1, pz = c.z;
        const stand = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.6, 0.8), standMat); stand.position.set(px, 0.3, pz);
        const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.36, 0.6, 16), potMat); pot.position.set(px, 0.9, pz);
        const broth = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.38, 0.04, 16), new THREE.MeshStandardMaterial({ color: 0x4a3b22, roughness: 0.9 })); broth.position.set(px, 1.18, pz);
        scene.add(stand, pot, broth);
      }
      colliders.push({ x: c.x, z: c.z, r: 1.7 });
    }

    // walkable navmesh = reachable minus collider cells
    for (const c of reachableCells) if (!occupied.has(key(c.gx, c.gz))) openCells.push({ x: c.x, z: c.z });

    // --- thin steam/dust drifting in the beams ---
    const dustGeo = new THREE.BufferGeometry();
    const dustPos = new Float32Array(CFG.DUST_COUNT * 3);
    for (let i = 0; i < CFG.DUST_COUNT; i++) { dustPos[i * 3] = (Math.random() - 0.5) * 30; dustPos[i * 3 + 1] = Math.random() * H; dustPos[i * 3 + 2] = (Math.random() - 0.5) * 30; }
    dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
    const dust = new THREE.Points(dustGeo, new THREE.PointsMaterial({ color: 0xeaf0f4, size: 0.03, transparent: true, opacity: 0.32, blending: THREE.AdditiveBlending, depthWrite: false }));
    scene.add(dust);
    function update(t) { dust.position.set(S.player.x, 0, S.player.z); dust.rotation.y = t * 0.01; }

    // --- AI: ray-vs-AABB visibility + grid A* over the maze edges ---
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
    function findPath(sx, sz, tx, tz) {
      const s = toCell(sx, sz), g = toCell(tx, tz);
      const sk = key(s.gx, s.gz), gk = key(g.gx, g.gz);
      if (sk === gk) return [{ x: tx, z: tz }];
      const open = [sk], came = new Map(), gScore = new Map([[sk, 0]]), fScore = new Map([[sk, 0]]), seen = new Set();
      let guard2 = 0;
      while (open.length && guard2++ < 6000) {
        let bi = 0; for (let i = 1; i < open.length; i++) if ((fScore.get(open[i]) ?? 1e9) < (fScore.get(open[bi]) ?? 1e9)) bi = i;
        const cur = open.splice(bi, 1)[0];
        if (cur === gk) break;
        seen.add(cur);
        const cgx = (cur / 1024) | 0, cgz = cur % 1024;
        for (const [nx, nz] of [[cgx - 1, cgz], [cgx + 1, cgz], [cgx, cgz - 1], [cgx, cgz + 1]]) {
          if (!inB(nx, nz) || !edgeOpen(cgx, cgz, nx, nz)) continue;
          const nk = key(nx, nz);
          if (occupied.has(nk) && nk !== gk) continue;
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

  // ----------------------------------------------------------
  // CREATURE — THE COOK: a stooped figure in a stained white apron,
  // hairnet and surgical mask, dragging a cleaver. Walks the line.
  // ----------------------------------------------------------
  createCreatureBody({ THREE, enemy }) {
    const rig = new THREE.Group(); enemy.add(rig);
    const dark = new THREE.MeshStandardMaterial({ color: 0x23262b, roughness: 0.85 });   // dark uniform under the apron
    const apronMat = new THREE.MeshStandardMaterial({ color: 0xdad6c8, roughness: 0.8 }); // grubby off-white apron
    const skin = new THREE.MeshStandardMaterial({ color: 0xcdbfa6, roughness: 0.6 });     // sallow skin
    const steel = new THREE.MeshStandardMaterial({ color: 0xc6ccce, roughness: 0.35, metalness: 0.7 });

    // legs
    const legGeo = new THREE.CylinderGeometry(0.1, 0.08, 1.05, 8); legGeo.translate(0, -0.52, 0);
    const legL = new THREE.Mesh(legGeo, dark); legL.position.set(-0.16, 1.05, 0);
    const legR = new THREE.Mesh(legGeo, dark); legR.position.set(0.16, 1.05, 0);
    const footGeo = new THREE.BoxGeometry(0.18, 0.1, 0.34); footGeo.translate(0, 0, 0.06);
    const footL = new THREE.Mesh(footGeo, dark); footL.position.y = -1.0; legL.add(footL);
    const footR = new THREE.Mesh(footGeo, dark); footR.position.y = -1.0; legR.add(footR);

    // torso + long stained apron over the front, stooped forward
    const torso = new THREE.Group(); torso.position.y = 1.05; torso.rotation.x = 0.12; rig.add(torso, legL, legR);
    const chest = new THREE.Mesh(new THREE.CylinderGeometry(0.27, 0.22, 0.95, 10), dark); chest.position.y = 0.47; torso.add(chest);
    const apron = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.92, 0.07), apronMat); apron.position.set(0, 0.32, 0.21); torso.add(apron);
    // dark stains down the apron
    const stain = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.4, 0.01), new THREE.MeshStandardMaterial({ color: 0x4a2418, roughness: 0.95 }));
    stain.position.set(0.06, 0.2, 0.25); torso.add(stain);

    // arms; right one hangs lower, dragging the cleaver
    const armGeo = new THREE.CylinderGeometry(0.07, 0.055, 0.95, 8); armGeo.translate(0, -0.47, 0);
    const armL = new THREE.Mesh(armGeo, apronMat); armL.position.set(-0.33, 0.84, 0); torso.add(armL);
    const armR = new THREE.Mesh(armGeo, apronMat); armR.position.set(0.33, 0.84, 0); armR.rotation.x = 0.5; torso.add(armR);
    const handGeo = new THREE.SphereGeometry(0.07, 8, 6);
    const handL = new THREE.Mesh(handGeo, skin); handL.position.y = -0.95; armL.add(handL);
    const handR = new THREE.Mesh(handGeo, skin); handR.position.y = -0.95; armR.add(handR);
    // cleaver in the right hand: a steel blade on a short handle
    const cleaver = new THREE.Group(); cleaver.position.y = -0.05; handR.add(cleaver);
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.34, 0.22), steel); blade.position.set(0, -0.2, 0.04); cleaver.add(blade);
    const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.16, 6), dark); handle.position.y = -0.02; cleaver.add(handle);

    // head: hairnet cap + surgical mask, sunken glowing eyes
    const head = new THREE.Group(); head.position.y = 0.98; torso.add(head);
    const skull = new THREE.Mesh(new THREE.SphereGeometry(0.18, 16, 14), skin); skull.scale.set(0.85, 1.0, 0.9); skull.position.y = 0.1; head.add(skull);
    const cap = new THREE.Mesh(new THREE.SphereGeometry(0.19, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0xeceae2, roughness: 0.9 })); cap.position.y = 0.16; head.add(cap);
    const mask = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.14, 0.12), new THREE.MeshStandardMaterial({ color: 0xeef1f0, roughness: 0.85 })); mask.position.set(0, 0.03, 0.12); head.add(mask);
    const socketMat = new THREE.MeshStandardMaterial({ color: 0x07070a, roughness: 1 });
    const socketL = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 8), socketMat); socketL.position.set(-0.07, 0.15, 0.13); socketL.scale.set(1, 1.2, 0.7); head.add(socketL);
    const socketR = socketL.clone(); socketR.position.x = 0.07; head.add(socketR);
    const eyeMat = new THREE.MeshBasicMaterial({ color: 0xbfe6ff, fog: false });
    const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.024, 8, 8), eyeMat); eyeL.position.set(-0.07, 0.15, 0.16); head.add(eyeL);
    const eyeR = eyeL.clone(); eyeR.position.x = 0.07; head.add(eyeR);
    const eyeGlow = new THREE.PointLight(0xbfe6ff, 0.5, 5, 2); eyeGlow.position.set(0, 0.15, 0.2); head.add(eyeGlow);
    head.rotation.x = 0.14;

    const proceduralParts = [legL, legR, chest, apron, stain, armL, armR, handL, handR, blade, handle, skull, cap, mask, socketL, socketR, eyeL, eyeR, eyeGlow];

    function setAlert(alert) {
      eyeMat.color.setHex(alert ? 0xff2a10 : 0xbfe6ff);
      eyeGlow.color.setHex(alert ? 0xff3415 : 0xbfe6ff); eyeGlow.intensity = alert ? 2.6 : 0.5;
    }
    function animate(t, info) {
      const moving = info.moving;
      const sp = info.state === 'chase' ? 7.5 : 3.4;
      const ph = t * sp;
      const swing = Math.sin(ph) * (moving ? 0.72 : 0.04);
      legL.rotation.x = swing; legR.rotation.x = -swing;
      footL.rotation.x = -swing * 0.5; footR.rotation.x = swing * 0.5;
      armL.rotation.x = -swing * 0.7; armR.rotation.x = 0.5 + swing * 0.25;   // right arm stays low with the cleaver
      torso.rotation.x = (info.state === 'chase' ? 0.26 : 0.12) + (moving ? Math.abs(Math.sin(ph)) * 0.02 : 0);
      torso.rotation.z = moving ? Math.sin(ph) * 0.03 : 0;
      cleaver.rotation.z = Math.sin(t * 2) * 0.08;                            // cleaver sways as it drags
      head.rotation.z = Math.sin(t * 1.3) * 0.05;
      rig.position.y = moving ? Math.abs(Math.sin(ph)) * 0.07 : 0;
    }
    return { proceduralParts, setAlert, animate };
  },

  // ----------------------------------------------------------
  // COLLECTIBLE — a glowing steel meal tray (nampan) of food
  // ----------------------------------------------------------
  buildCollectible({ THREE, beamGeo }) {
    const g = new THREE.Group();
    const tray = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.08, 0.46),
      new THREE.MeshStandardMaterial({ color: 0xcfd6d9, roughness: 0.35, metalness: 0.7, emissive: 0xffd07a, emissiveIntensity: 0.5 }));
    tray.position.y = 0.42;
    // little food mounds in the compartments
    const foods = [[-0.18, '#f2efe6'], [0.0, '#f2efe6'], [0.18, '#7faa55'], [-0.18, '#e8902a'], [0.0, '#caa53a'], [0.18, '#b8543a']];
    foods.forEach(([fx, col], i) => {
      const fz = i < 3 ? -0.1 : 0.1;
      const mound = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 6), new THREE.MeshStandardMaterial({ color: col, roughness: 0.8 }));
      mound.scale.y = 0.6; mound.position.set(fx, 0.47, fz); g.add(mound);
    });
    const light = new THREE.PointLight(0xffc060, 4, 12, 2); light.position.y = 0.7;
    const beam = new THREE.Mesh(beamGeo, new THREE.MeshBasicMaterial({ color: 0xffd28a, transparent: true, opacity: 0.16, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }));
    g.add(tray, light, beam);
    function pulse(t, nf) {
      const p = 1.0 + Math.sin(t * 2.4 + g.position.x) * 0.45;
      tray.material.emissiveIntensity = 0.35 + p * 0.4 + nf * 0.6;
      light.intensity = 3 + p * 2 + nf * 3;
      beam.material.opacity = 0.10 + nf * 0.14 + Math.sin(t * 1.8 + g.position.z) * 0.04;
      g.rotation.y = t * 0.5;
    }
    return { group: g, pulse };
  },

  // ----------------------------------------------------------
  // AMBIENCE — always after hours: flickering fluorescents, the cook present
  // ----------------------------------------------------------
  updateAmbience(dt, ctx) {
    const { S, lvl, ui, showMessage } = ctx;
    S.nightFactor = 1;   // the cook is always on the line — it never leaves

    // atmospheric power flicker: mostly lit, with sudden dark spells for dread.
    // Lighting only — it does NOT control the stalker.
    cycleT += dt;
    const LIT = 28, DARK = 12, FADE = 2.5, period = LIT + DARK;
    const tt = cycleT % period;
    let dk;
    if (tt < LIT - FADE) dk = 0;
    else if (tt < LIT) dk = (tt - (LIT - FADE)) / FADE;
    else if (tt < period - FADE) dk = 1;
    else dk = 1 - (tt - (period - FADE)) / FADE;

    flickerHold -= dt;
    if (flickerHold <= 0) flickerHold = 0.6 + Math.random() * 5.5;
    const hum = 0.97 + Math.sin(performance.now() * 0.04) * 0.03;
    const transition = dk > 0.05 && dk < 0.95;
    const glitch = (flickerHold < 0.1 || Math.random() < (transition ? 0.25 : 0.012)) ? (0.25 + Math.random() * 0.5) : 1.0;
    const f = hum * glitch;
    const lit = 1 - dk * 0.9;
    lvl.hemi.intensity = (0.13 + 0.7 * lit) * f;
    lvl.ambient.intensity = (0.09 + 0.44 * lit) * f;
    if (lvl.panelMat) { const p = lit * f; lvl.panelMat.color.setRGB(0.95 * p, 0.97 * p, p); }

    if (S.locked && !S.wasNight) {
      S.wasNight = true; ui.daynight.textContent = '🍱 After hours';
      showMessage('Bag 10 meal trays. The cook is still on the line — and the lights keep dying. Press F for light.', 5200);
    }
    const dark = dk > 0.6;
    if (dark && !wasDark) { wasDark = true; ui.daynight.textContent = '🛑 LIGHTS OUT'; showMessage('The lights die — the cook is still on the line.', 2800); }
    else if (!dark && wasDark) { wasDark = false; ui.daynight.textContent = '🍱 After hours'; showMessage('The fluorescents flicker back on.', 2000); }
  },

  // ----------------------------------------------------------
  // AUDIO — fridge compressors, a leaking gas hiss, a slow drip
  // ----------------------------------------------------------
  startAmbient(actx, S) {
    // fridge/compressor hum
    [54, 108].forEach((hz, i) => {
      const o = actx.createOscillator(); o.type = i ? 'sine' : 'triangle'; o.frequency.value = hz;
      const g = actx.createGain(); g.gain.value = i ? 0.010 : 0.014;
      o.connect(g).connect(actx.destination); o.start();
    });
    // low room rumble
    const r = actx.createOscillator(); r.type = 'sine'; r.frequency.value = 36;
    const rg = actx.createGain(); rg.gain.value = 0.02; r.connect(rg).connect(actx.destination); r.start();
    // faint leaking-gas hiss (high-passed noise)
    const len = actx.sampleRate * 2;
    const buf = actx.createBuffer(1, len, actx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    const noise = actx.createBufferSource(); noise.buffer = buf; noise.loop = true;
    const hp = actx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 6000;
    const ng = actx.createGain(); ng.gain.value = 0.006;
    noise.connect(hp).connect(ng).connect(actx.destination); noise.start();
  },
};
