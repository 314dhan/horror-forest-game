// ============================================================
// LEVEL: KOPERASI DESA MERAH PUTIH — an Indonesian village co-op store
// after hours, sprawled into an endless backrooms-style maze of stocked
// gondola shelves. White tile floor, red/white walls, flickering
// fluorescents. The night warden walks the aisles. Bag ten paket sembako
// and slip out through the shutter. Consumed by engine.js runGame().
// ============================================================
let flickerHold = 0, cycleT = 0, wasDark = false;

export const koperasi = {
  cfg: {
    WORLD_SIZE: 120, CELL: 6, WALL_H: 3.4, SHELF_H: 2.4, WALL_PROB: 0.30,
    HIDE_COUNT: 20, DUST_COUNT: 180,
    STALKER_MODEL: null,   // use the level's own procedural warden, not models/stalker.glb
  },
  cfgMobile: { WALL_PROB: 0.27, HIDE_COUNT: 14, DUST_COUNT: 80 },
  shadows: false,
  fog: { color: 0xdcd6cc, density: 0.03 },
  background: 0xdcd6cc,
  hideHint: 'The warden walks the aisles after dark. RUN or HIDE (crouch behind the stacked sacks).',
  itemName: 'Paket sembako',
  winMessage: '✨ All ten bagged. The roller shutter grinds open — you slip out into the night. ✨',
  scareOpts: {   // THE NIGHT WARDEN — pale, amber-red glare, red co-op wash
    skin: [182, 172, 156], eye: '#ff5a30', mouth: 'gape', teeth: 'rgba(190,180,160,0.8)',
    tint: 'rgba(150,20,28,0.13)',
  },

  // ----------------------------------------------------------
  // TEXTURES — tile / wall / ceiling / shelf goods / banner
  // ----------------------------------------------------------
  createTextures(ctx) {
    const { makeCanvas, albedoTex, normalTex } = ctx.tex;

    // glossy off-white floor tiles with grout grid + faint marbling
    const tileC = makeCanvas(512, (c, s) => {
      c.fillStyle = '#e9e6dd'; c.fillRect(0, 0, s, s);
      const T = s / 4;
      for (let ty = 0; ty < 4; ty++) for (let tx = 0; tx < 4; tx++) {
        const v = 232 + Math.random() * 16 | 0;
        c.fillStyle = `rgb(${v},${v - 3},${v - 9})`;
        c.fillRect(tx * T + 1, ty * T + 1, T - 2, T - 2);
        c.strokeStyle = `rgba(180,176,166,${0.05 + Math.random() * 0.06})`; c.lineWidth = 1;
        for (let k = 0; k < 3; k++) {
          c.beginPath(); c.moveTo(tx * T + Math.random() * T, ty * T);
          c.bezierCurveTo(tx * T + Math.random() * T, ty * T + T * 0.4, tx * T + Math.random() * T, ty * T + T * 0.7, tx * T + Math.random() * T, ty * T + T);
          c.stroke();
        }
      }
      c.strokeStyle = 'rgba(150,146,134,0.55)'; c.lineWidth = 2;
      for (let i = 0; i <= 4; i++) { c.beginPath(); c.moveTo(i * T, 0); c.lineTo(i * T, s); c.stroke(); c.beginPath(); c.moveTo(0, i * T); c.lineTo(s, i * T); c.stroke(); }
    });
    const tileH = makeCanvas(256, (c, s) => {
      c.fillStyle = '#d2d2d2'; c.fillRect(0, 0, s, s);
      const T = s / 4; c.fillStyle = '#7a7a7a';
      for (let i = 0; i <= 4; i++) { c.fillRect(i * T - 1, 0, 2, s); c.fillRect(0, i * T - 1, s, 2); }
    });

    // cream painted perimeter wall with a red top band baked in
    const wallC = makeCanvas(512, (c, s) => {
      c.fillStyle = '#efe9df'; c.fillRect(0, 0, s, s);
      for (let i = 0; i < 4000; i++) { const v = 230 + Math.random() * 22 | 0; c.fillStyle = `rgba(${v},${v - 6},${v - 16},0.10)`; c.fillRect(Math.random() * s, Math.random() * s, 3, 3); }
      c.fillStyle = '#cf1f2d'; c.fillRect(0, 0, s, s * 0.22);                  // red top band
      c.fillStyle = '#ffffff'; c.fillRect(0, s * 0.22, s, s * 0.02);          // white pinstripe
    });

    // ceiling: white acoustic-panel grid
    const ceilC = makeCanvas(256, (c, s) => {
      c.fillStyle = '#f2f0ea'; c.fillRect(0, 0, s, s);
      c.strokeStyle = 'rgba(120,118,108,0.7)'; c.lineWidth = 4; c.strokeRect(0, 0, s, s);
      for (let i = 0; i < 2000; i++) { const v = 220 + Math.random() * 30 | 0; c.fillStyle = `rgba(${v},${v},${v - 4},0.18)`; c.fillRect(Math.random() * s, Math.random() * s, 2, 2); }
    });

    // gondola shelf goods — laden shelves of sembako (rice, oil, packets, boxes)
    const goodsC = makeCanvas(512, (c, s) => {
      c.fillStyle = '#d9d4cb'; c.fillRect(0, 0, s, s);
      const rows = 4, rh = s / rows;
      for (let r = 0; r < rows; r++) {
        const y0 = r * rh;
        c.fillStyle = '#c9ccd1'; c.fillRect(0, y0 + rh - 6, s, 6);
        c.fillStyle = 'rgba(0,0,0,0.18)'; c.fillRect(0, y0 + rh - 2, s, 2);
        const kind = r % 4; let x = 4;
        while (x < s - 8) {
          if (kind === 0) {               // rice sacks
            const w = 34 + Math.random() * 14, h = rh - 14;
            c.fillStyle = Math.random() < 0.5 ? '#cdbb86' : '#9fb27a';
            c.fillRect(x, y0 + rh - 8 - h, w, h);
            c.fillStyle = 'rgba(180,40,40,0.8)'; c.fillRect(x + 4, y0 + rh - 8 - h * 0.6, w - 8, 7);
            c.fillStyle = 'rgba(0,0,0,0.12)'; c.fillRect(x, y0 + rh - 8 - h, 3, h);
            x += w + 4;
          } else if (kind === 1) {        // cooking-oil bottles
            const w = 15 + Math.random() * 4, h = rh - 16;
            c.fillStyle = '#f4c520'; c.fillRect(x, y0 + rh - 8 - h, w, h);
            c.fillStyle = '#caa015'; c.fillRect(x, y0 + rh - 8 - h, w, 5);
            c.fillStyle = 'rgba(255,255,255,0.35)'; c.fillRect(x + 2, y0 + rh - 8 - h + 7, 3, h - 10);
            c.fillStyle = '#d23'; c.fillRect(x + 2, y0 + rh - 8 - h * 0.55, w - 4, 8);
            x += w + 5;
          } else if (kind === 2) {        // snack / noodle packets
            const w = 20 + Math.random() * 10, h = rh - 18;
            const cols = ['#e23b2e', '#1f8a4c', '#ec7a1c', '#2d5fb0', '#c9282d'];
            c.fillStyle = cols[(Math.random() * cols.length) | 0];
            c.fillRect(x, y0 + rh - 8 - h, w, h);
            c.fillStyle = 'rgba(255,255,255,0.55)'; c.fillRect(x + 3, y0 + rh - 8 - h * 0.7, w - 6, 6);
            x += w + 4;
          } else {                        // sugar / flour boxes
            const w = 26 + Math.random() * 10, h = rh - 16;
            c.fillStyle = Math.random() < 0.5 ? '#f3f1ea' : '#dfe6f0';
            c.fillRect(x, y0 + rh - 8 - h, w, h);
            c.strokeStyle = 'rgba(40,80,150,0.6)'; c.lineWidth = 2; c.strokeRect(x + 2, y0 + rh - 8 - h + 2, w - 4, h - 4);
            x += w + 5;
          }
        }
      }
    });

    // red co-op banner with white title
    const bannerC = makeCanvas(1024, (c, s) => {
      const h = s / 4;
      c.fillStyle = '#cf1f2d'; c.fillRect(0, 0, s, h);
      c.fillStyle = '#ffffff'; c.fillRect(0, h * 0.86, s, h * 0.05);
      c.fillStyle = '#ffffff'; c.font = 'bold 84px Arial'; c.textAlign = 'center'; c.textBaseline = 'middle';
      c.fillText('KOPERASI DESA', s / 2, h * 0.34);
      c.fillText('MERAH PUTIH', s / 2, h * 0.64);
    });

    return {
      tile: albedoTex(tileC, 1), tileN: normalTex(tileH, 1, 0.7),
      wall: albedoTex(wallC, 1),
      ceiling: albedoTex(ceilC, 1),
      goods: albedoTex(goodsC, 1),
      banner: albedoTex(bannerC, 1),
    };
  },

  // ----------------------------------------------------------
  // LIGHTS — bright fluorescent fill (dimmed + flickering after hours)
  // ----------------------------------------------------------
  setupLights(ctx) {
    const { THREE, scene } = ctx;
    const hemi = new THREE.HemisphereLight(0xffffff, 0xb8b2a4, 1.0);
    scene.add(hemi);
    const ambient = new THREE.AmbientLight(0xfff6e8, 0.7);
    scene.add(ambient);
    ctx.lvl.hemi = hemi; ctx.lvl.ambient = ambient;
  },

  // ----------------------------------------------------------
  // GROUND — tile floor + paneled ceiling with fluorescent strips
  // ----------------------------------------------------------
  createGround(ctx) {
    const { THREE, scene, CFG, dummy, TEX } = ctx;
    const W = CFG.WORLD_SIZE;

    TEX.tile.repeat.set(W / 2, W / 2); TEX.tileN.repeat.set(W / 2, W / 2);
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(W, W),
      new THREE.MeshStandardMaterial({ map: TEX.tile, normalMap: TEX.tileN, normalScale: new THREE.Vector2(0.3, 0.3), roughness: 0.55, metalness: 0.05, color: 0xffffff }));
    floor.rotation.x = -Math.PI / 2; scene.add(floor);

    TEX.ceiling.repeat.set(W / 3, W / 3);
    const ceil = new THREE.Mesh(new THREE.PlaneGeometry(W, W),
      new THREE.MeshStandardMaterial({ map: TEX.ceiling, roughness: 0.9, metalness: 0, color: 0xf2f0ea }));
    ceil.rotation.x = Math.PI / 2; ceil.position.y = CFG.WALL_H; scene.add(ceil);

    // fluorescent light strips (emissive planes) tiled across the ceiling
    const panelMat = new THREE.MeshBasicMaterial({ color: 0xfff8ec, fog: true });
    const panelGeo = new THREE.PlaneGeometry(CFG.CELL * 0.7, 0.55); panelGeo.rotateX(Math.PI / 2);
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
  // WORLD — a maze of shelves (backrooms-style grid) inside the store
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

    const wallSegs = [], shelfSegs = [];
    const addSeg = (arr, cx, cz, sx, sz) => {
      arr.push({ cx, cz, sx, sz });
      walls.push({ minx: cx - sx / 2, maxx: cx + sx / 2, minz: cz - sz / 2, maxz: cz + sz / 2 });
    };

    // perimeter walls (store outer shell)
    for (let g = 0; g < N; g++) {
      addSeg(wallSegs, line(0), center(g), TH, CELL); addSeg(wallSegs, line(N), center(g), TH, CELL);
      addSeg(wallSegs, center(g), line(0), CELL, TH); addSeg(wallSegs, center(g), line(N), CELL, TH);
    }
    // interior maze of gondola shelves
    for (let gx = 1; gx < N; gx++) for (let gz = 0; gz < N; gz++)
      if (Math.random() < CFG.WALL_PROB && !nearSpawn(line(gx), center(gz))) { addSeg(shelfSegs, line(gx), center(gz), TH, CELL); blockV.add(key(gx, gz)); }
    for (let gz = 1; gz < N; gz++) for (let gx = 0; gx < N; gx++)
      if (Math.random() < CFG.WALL_PROB && !nearSpawn(center(gx), line(gz))) { addSeg(shelfSegs, center(gx), line(gz), CELL, TH); blockH.add(key(gx, gz)); }

    // --- render perimeter + shelves as instanced boxes ---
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
    const wallMat = new THREE.MeshStandardMaterial({ map: TEX.wall, roughness: 0.9, metalness: 0, color: 0xf3ede3 });
    const goodsMat = new THREE.MeshStandardMaterial({ map: TEX.goods, roughness: 0.85, metalness: 0 });
    const redMat = new THREE.MeshStandardMaterial({ color: 0xcf1f2d, roughness: 0.55 });
    buildInstanced(wallSegs, wallMat, H);
    buildInstanced(shelfSegs, goodsMat, SH);
    // red steel top rail on every shelf run (sits just above the goods)
    const railSegs = shelfSegs.map((sg) => ({ cx: sg.cx, cz: sg.cz, sx: sg.sx + 0.08, sz: sg.sz + 0.08 }));
    buildInstanced(railSegs, redMat, 0.14, SH);

    // banners hung over a few aisles near spawn for signage
    for (const bz of [SPAWN.z - 6, SPAWN.z - 18]) {
      const banner = new THREE.Mesh(new THREE.PlaneGeometry(9, 1.8), new THREE.MeshBasicMaterial({ map: TEX.banner }));
      banner.position.set(SPAWN.x, H - 0.95, bz); scene.add(banner);
    }

    // --- navmesh helpers (used by reachability, placement, and A*) ---
    const inB = (gx, gz) => gx >= 0 && gz >= 0 && gx < N && gz < N;
    const toCell = (x, z) => ({ gx: Math.max(0, Math.min(N - 1, Math.floor((x + half) / CELL))), gz: Math.max(0, Math.min(N - 1, Math.floor((z + half) / CELL))) });
    const edgeOpen = (gx, gz, nx, nz) => {
      if (nx === gx - 1) return !blockV.has(key(gx, gz));
      if (nx === gx + 1) return !blockV.has(key(gx + 1, gz));
      if (nz === gz - 1) return !blockH.has(key(gx, gz));
      if (nz === gz + 1) return !blockH.has(key(gx, gz + 1));
      return false;
    };

    // BUG FIX: a random maze can seal off pockets. Flood-fill from the spawn so
    // ONLY genuinely reachable cells host items, hide spots, decor, and the warden.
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

    // cells filled by a floor-standing collider (sacks / gas) — kept OUT of the navmesh
    // so the warden never paths into one and wedges itself.
    const occupied = new Set();
    const pickFreeCell = () => {
      for (let k = 0; k < 30; k++) {
        const c = reachableCells[(Math.random() * reachableCells.length) | 0];
        if (!c || nearSpawn(c.x, c.z) || occupied.has(key(c.gx, c.gz))) continue;
        return c;
      }
      return null;
    };

    // --- hide spots: stacked rice sacks the player can crouch behind ---
    const sackTan = new THREE.MeshStandardMaterial({ color: 0xc9b784, roughness: 0.95 });
    const sackGrn = new THREE.MeshStandardMaterial({ color: 0x9fb27a, roughness: 0.95 });
    for (let placed = 0; placed < CFG.HIDE_COUNT; placed++) {
      const c = pickFreeCell();
      if (!c) break;
      occupied.add(key(c.gx, c.gz));
      const grp = new THREE.Group();
      for (let i = 0; i < 4; i++) {
        const sack = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.46, 0.85), i % 2 ? sackGrn : sackTan);
        sack.position.set((i % 2) * 0.5 - 0.25, 0.23 + Math.floor(i / 2) * 0.47, Math.floor(i / 2) * 0.3 - 0.15);
        grp.add(sack);
      }
      grp.position.set(c.x, 0, c.z); scene.add(grp);
      colliders.push({ x: c.x, z: c.z, r: 0.95, top: 0.96 });   // low — can clamber on top
      bushPositions.push({ x: c.x, z: c.z });
    }

    // --- decor: green LPG (3kg) gas cylinder clusters ---
    const lpgMat = new THREE.MeshStandardMaterial({ color: 0x4a9d3f, roughness: 0.6, metalness: 0.2 });
    const valveMat = new THREE.MeshStandardMaterial({ color: 0x9a9a9a, roughness: 0.5, metalness: 0.6 });
    for (let clusters = 0; clusters < 5; clusters++) {
      const c = pickFreeCell();
      if (!c) break;
      occupied.add(key(c.gx, c.gz));
      for (let i = 0; i < 6; i++) {
        const gx = c.x - 1 + (i % 3) * 1.0, gz = c.z - 0.5 + Math.floor(i / 3) * 1.0;
        const bdy = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.4, 0.92, 14), lpgMat); bdy.position.set(gx, 0.46, gz);
        const top = new THREE.Mesh(new THREE.SphereGeometry(0.4, 14, 7, 0, Math.PI * 2, 0, Math.PI / 2), lpgMat); top.position.set(gx, 0.92, gz);
        const valve = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.16, 8), valveMat); valve.position.set(gx, 1.14, gz);
        scene.add(bdy, top, valve);
      }
      colliders.push({ x: c.x, z: c.z, r: 1.7 });
    }

    // walkable navmesh = reachable cells minus the ones a collider sits in
    for (const c of reachableCells) if (!occupied.has(key(c.gx, c.gz))) openCells.push({ x: c.x, z: c.z });

    // --- thin drifting dust in the light beams ---
    const dustGeo = new THREE.BufferGeometry();
    const dustPos = new Float32Array(CFG.DUST_COUNT * 3);
    for (let i = 0; i < CFG.DUST_COUNT; i++) { dustPos[i * 3] = (Math.random() - 0.5) * 30; dustPos[i * 3 + 1] = Math.random() * H; dustPos[i * 3 + 2] = (Math.random() - 0.5) * 30; }
    dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
    const dust = new THREE.Points(dustGeo, new THREE.PointsMaterial({ color: 0xfff4e0, size: 0.025, transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false }));
    scene.add(dust);
    function update(t) { dust.position.set(S.player.x, 0, S.player.z); dust.rotation.y = t * 0.01; }

    // --- AI helpers: ray-vs-AABB visibility + grid A* over the maze edges ---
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
          if (occupied.has(nk) && nk !== gk) continue;   // route around floor colliders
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
  // CREATURE — THE NIGHT WARDEN: a gaunt, uniformed shopkeeper that
  // walks the aisles on real legs (no hover). Hollow eyes glow when it
  // spots you. Supplied to the engine via createCreatureBody.
  // ----------------------------------------------------------
  createCreatureBody({ THREE, enemy }) {
    const rig = new THREE.Group(); enemy.add(rig);
    const suit = new THREE.MeshStandardMaterial({ color: 0x1b1d26, roughness: 0.85 });   // dark trousers/sleeves
    const apronMat = new THREE.MeshStandardMaterial({ color: 0xb81322, roughness: 0.7 }); // red co-op apron
    const skin = new THREE.MeshStandardMaterial({ color: 0xd7cdba, roughness: 0.6 });     // sickly pale skin

    // legs (pivot at the hip so they swing)
    const legGeo = new THREE.CylinderGeometry(0.1, 0.08, 1.05, 8); legGeo.translate(0, -0.52, 0);
    const legL = new THREE.Mesh(legGeo, suit); legL.position.set(-0.16, 1.05, 0);
    const legR = new THREE.Mesh(legGeo, suit); legR.position.set(0.16, 1.05, 0);
    const footGeo = new THREE.BoxGeometry(0.18, 0.1, 0.34); footGeo.translate(0, 0, 0.06);
    const footL = new THREE.Mesh(footGeo, suit); footL.position.y = -1.0; legL.add(footL);
    const footR = new THREE.Mesh(footGeo, suit); footR.position.y = -1.0; legR.add(footR);

    // torso + red apron over the chest
    const torso = new THREE.Group(); torso.position.y = 1.05; rig.add(torso, legL, legR);
    const chest = new THREE.Mesh(new THREE.CylinderGeometry(0.27, 0.22, 0.92, 10), suit); chest.position.y = 0.46; torso.add(chest);
    const apron = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.78, 0.06), apronMat); apron.position.set(0, 0.4, 0.2); torso.add(apron);
    const sash = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.09, 0.07), new THREE.MeshStandardMaterial({ color: 0xf2f2ee, roughness: 0.7 })); sash.position.set(0, 0.66, 0.2); torso.add(sash);

    // arms (pivot at the shoulder)
    const armGeo = new THREE.CylinderGeometry(0.07, 0.05, 0.92, 8); armGeo.translate(0, -0.46, 0);
    const armL = new THREE.Mesh(armGeo, suit); armL.position.set(-0.32, 0.84, 0); torso.add(armL);
    const armR = new THREE.Mesh(armGeo, suit); armR.position.set(0.32, 0.84, 0); torso.add(armR);
    const handGeo = new THREE.SphereGeometry(0.07, 8, 6);
    const handL = new THREE.Mesh(handGeo, skin); handL.position.y = -0.92; armL.add(handL);
    const handR = new THREE.Mesh(handGeo, skin); handR.position.y = -0.92; armR.add(handR);

    // neck + gaunt head, tilted; hollow sockets with deep-set glow
    const head = new THREE.Group(); head.position.y = 0.98; torso.add(head);
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.08, 0.16, 8), skin); neck.position.y = -0.06; head.add(neck);
    const skull = new THREE.Mesh(new THREE.SphereGeometry(0.18, 16, 14), skin); skull.scale.set(0.82, 1.08, 0.9); skull.position.y = 0.12; head.add(skull);
    const jaw = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.1, 0.2), skin); jaw.position.set(0, 0.0, 0.03); head.add(jaw);
    const socketMat = new THREE.MeshStandardMaterial({ color: 0x07070a, roughness: 1 });
    const socketL = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 8), socketMat); socketL.position.set(-0.07, 0.14, 0.13); socketL.scale.set(1, 1.3, 0.7); head.add(socketL);
    const socketR = socketL.clone(); socketR.position.x = 0.07; head.add(socketR);
    const eyeMat = new THREE.MeshBasicMaterial({ color: 0xffd27a, fog: false });
    const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.024, 8, 8), eyeMat); eyeL.position.set(-0.07, 0.14, 0.16); head.add(eyeL);
    const eyeR = eyeL.clone(); eyeR.position.x = 0.07; head.add(eyeR);
    const eyeGlow = new THREE.PointLight(0xffc060, 0.5, 5, 2); eyeGlow.position.set(0, 0.14, 0.2); head.add(eyeGlow);
    head.rotation.x = 0.12;   // permanent forward droop

    const proceduralParts = [legL, legR, chest, apron, sash, armL, armR, handL, handR, neck, skull, jaw, socketL, socketR, eyeL, eyeR, eyeGlow];

    function setAlert(alert) {
      eyeMat.color.setHex(alert ? 0xff2a10 : 0xffd27a);
      eyeGlow.color.setHex(alert ? 0xff3415 : 0xffc060);
      eyeGlow.intensity = alert ? 2.6 : 0.5;
    }

    function animate(t, info) {
      const moving = info.moving;
      const sp = info.state === 'chase' ? 7.5 : 3.6;
      const ph = t * sp;
      const swing = Math.sin(ph) * (moving ? 0.75 : 0.04);   // stride
      legL.rotation.x = swing; legR.rotation.x = -swing;
      footL.rotation.x = -swing * 0.5; footR.rotation.x = swing * 0.5;
      armL.rotation.x = -swing * 0.7; armR.rotation.x = swing * 0.7;
      torso.rotation.x = (info.state === 'chase' ? 0.22 : 0.06) + (moving ? Math.abs(Math.sin(ph)) * 0.02 : 0);
      torso.rotation.z = moving ? Math.sin(ph) * 0.03 : 0;
      head.rotation.z = Math.sin(t * 1.4) * 0.05;            // unsettling head twitch
      rig.position.y = moving ? Math.abs(Math.sin(ph)) * 0.07 : 0;   // footfall bob, planted on the floor
    }

    return { proceduralParts, setAlert, animate };
  },

  // ----------------------------------------------------------
  // COLLECTIBLE — a glowing paket sembako (wrapped grocery parcel)
  // ----------------------------------------------------------
  buildCollectible({ THREE, beamGeo }) {
    const g = new THREE.Group();
    const parcel = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.55, 0.4),
      new THREE.MeshStandardMaterial({ color: 0xd9c79a, roughness: 0.7, emissive: 0xff7a1a, emissiveIntensity: 0.8 }));
    parcel.position.y = 0.35;
    const band = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.16, 0.42),
      new THREE.MeshStandardMaterial({ color: 0xcf1f2d, roughness: 0.5, emissive: 0xcf1f2d, emissiveIntensity: 0.5 }));
    band.position.y = 0.35;
    const light = new THREE.PointLight(0xffa030, 4, 12, 2); light.position.y = 0.6;
    const beam = new THREE.Mesh(beamGeo, new THREE.MeshBasicMaterial({ color: 0xffc060, transparent: true, opacity: 0.16, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }));
    g.add(parcel, band, light, beam);
    function pulse(t, nf) {
      const p = 1.0 + Math.sin(t * 2.4 + g.position.x) * 0.45;
      parcel.material.emissiveIntensity = 0.5 + p * 0.5 + nf * 0.6;
      light.intensity = 3 + p * 2 + nf * 3;
      beam.material.opacity = 0.10 + nf * 0.14 + Math.sin(t * 1.8 + g.position.z) * 0.04;
      g.rotation.y = t * 0.6;
    }
    return { group: g, pulse };
  },

  // ----------------------------------------------------------
  // AMBIENCE — always "after hours": flickering fluorescents, warden present
  // ----------------------------------------------------------
  updateAmbience(dt, ctx) {
    const { S, lvl, ui, showMessage } = ctx;
    S.nightFactor = 1;   // the warden always walks the aisles — it never leaves

    // atmospheric power flicker: mostly lit, with sudden dark spells for dread.
    // This only drives the lighting; it does NOT control the stalker.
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
    lvl.hemi.intensity = (0.14 + 0.72 * lit) * f;
    lvl.ambient.intensity = (0.1 + 0.46 * lit) * f;
    if (lvl.panelMat) { const p = lit * f; lvl.panelMat.color.setRGB(p, 0.97 * p, 0.9 * p); }

    if (S.locked && !S.wasNight) {
      S.wasNight = true; ui.daynight.textContent = '🛒 After hours';
      showMessage('Bag 10 paket sembako. The warden walks the aisles — and the lights keep failing. Press F for light.', 5200);
    }
    const dark = dk > 0.6;
    if (dark && !wasDark) { wasDark = true; ui.daynight.textContent = '🛑 LIGHTS OUT'; showMessage('The lights die — it is still in here with you.', 2800); }
    else if (!dark && wasDark) { wasDark = false; ui.daynight.textContent = '🛒 After hours'; showMessage('The lights flicker back on.', 2000); }
  },

  // ----------------------------------------------------------
  // AUDIO — fluorescent ballast hum + cooler compressor rumble
  // ----------------------------------------------------------
  startAmbient(actx, S) {
    [50, 100].forEach((hz, i) => {
      const o = actx.createOscillator(); o.type = i ? 'sine' : 'sawtooth'; o.frequency.value = hz;
      const g = actx.createGain(); g.gain.value = i ? 0.010 : 0.016;
      const flick = actx.createOscillator(); flick.type = 'square'; flick.frequency.value = 0.7 + i * 1.1;
      const fg = actx.createGain(); fg.gain.value = i ? 0.003 : 0.005; flick.connect(fg).connect(g.gain); flick.start();
      o.connect(g).connect(actx.destination); o.start();
    });
    const r = actx.createOscillator(); r.type = 'sine'; r.frequency.value = 38;
    const rg = actx.createGain(); rg.gain.value = 0.02;
    r.connect(rg).connect(actx.destination); r.start();
  },
};
