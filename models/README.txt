STALKER MODEL — Blender → game pipeline
=======================================

The game auto-loads  models/stalker.glb  if it exists.
No file? It silently uses the built-in procedural creature. Drop your file
in here, refresh, and it takes over.

--------------------------------------------------
1. MODEL IN BLENDER
--------------------------------------------------
- Build / sculpt your creature.
- Add an Armature (skeleton) and skin the mesh to it (weight paint).
  Animation is what sells realism — a static mesh just slides around.
- Scale + placement:
    * Stand the creature UPRIGHT, FEET AT THE ORIGIN (z/y = 0).
      The game places the model's origin on the ground, so feet-at-origin
      means it won't float or sink.
    * Face the creature toward +Y in Blender (Blender's forward).
      glTF export converts Blender +Y(forward)/+Z(up) to the game's
      +Z forward / +Y up. If it ends up facing backwards in-game,
      set CFG.STALKER_YAW in engine.js to Math.PI (3.14159).
- Apply transforms before export:  Object > Apply > All Transforms.

--------------------------------------------------
2. ANIMATIONS (name them exactly)
--------------------------------------------------
Create these actions in the Dope Sheet > Action Editor. The game picks a
clip by name (case-insensitive):

    walk     -> played while stalking / searching (looping)
    run      -> played while chasing the player (looping)
    idle     -> played when standing still (looping)   [optional]
    scream   -> reserved for the catch moment          [optional]

Loop the cycles cleanly (first frame == last pose). Push each action down
as an NLA strip OR enable "Bake all actions" on export so every action is
exported as its own clip.

--------------------------------------------------
3. EXPORT (.glb)
--------------------------------------------------
File > Export > glTF 2.0 (.glb/.gltf)
    Format:        glTF Binary (.glb)
    Include:       Selected Objects (select mesh + armature)
    Transform:     +Y Up  (default, leave on)
    Data > Mesh:   Apply Modifiers, UVs, Normals, Tangents
    Data > Material: Export materials (place textures inline)
    Animation:     ON
                   Animation Mode: Actions (or "NLA Tracks")
                   ✓ Bake All Actions
                   ✓ Export Deformation Bones only (smaller file)
    Compression:   OFF  (Draco needs an extra loader — leave it off)

Save as:  forest-game/models/stalker.glb

--------------------------------------------------
4. TUNE IN engine.js  (CFG block, top of file)
--------------------------------------------------
    STALKER_MODEL: 'models/stalker.glb'   // path
    STALKER_SCALE: 1.0                     // raise/lower until ~3 units tall
    STALKER_YAW:   0                       // set to Math.PI if facing backwards

Open the browser console (F12) after it loads — it prints the detected
clip names, e.g.  stalker clips: ["walk","run","idle"]
so you can confirm the names matched.

--------------------------------------------------
NOTES
--------------------------------------------------
- Must be served over http (start.bat) — file:// can't fetch the .glb.
- If textures look wrong, re-export with materials embedded (glb packs them).
- Keep polycount reasonable for phones (< ~50k tris) — one animated model
  is fine, but the mobile build also already lowers tree/grass counts.
