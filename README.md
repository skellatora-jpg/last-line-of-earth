
# Dragon Ball: Last Line of Earth — a fan fiction FPS

Unofficial, non-commercial fan game. Original characters and story set alongside Dragon Ball events.

## Play
**In your browser:** the GitHub Pages link for this repository (Settings → Pages), served from the `gh-pages` branch.

**Windows:** download `LastLineOfEarth.exe` from the Releases page. It is portable, so no install is needed.

**From the source:** open `game/index.html` in a modern desktop browser (Chrome/Edge/Firefox). It works straight from disk. Click to capture the mouse.

**Controls:** WASD move · Shift sprint · Space jump (hold in mid-air = jetpack) · Ctrl/C slide (in the air = ground pound) · Q / mouse 4-5 dash · Right mouse grapple · Left mouse fire (hold to charge the Rail and Arm Cannon) · 1-6 / wheel weapons · F melee / finisher · G ki grenade · X kiai (skill) · V Last Line ultimate · Esc pause

### Testing stages
- Main menu → **STAGE SELECT (TEST)**: every campaign mission, Resistance Op, Endless War and Boss Rush, unlocked, with an optional god mode.
- Direct link: `game/index.html?stage=m5` (add `&god=1` for god mode). Stage ids: `m1`–`m12`, `s1`–`s4`, `endless`, `bossrush`.

### Desktop build (Windows .exe)
The same build runs in an Electron window (`desktop/main.cjs`, F11 toggles fullscreen).
- `npm install` (one-time download of Electron and electron-builder)
- `npm run desktop`: play in a desktop window
- `npm run dist:win`: writes a portable `dist/LastLineOfEarth.exe`

## Art pipeline
- **Characters:** original designs in a 90s-anime 16-bit fighting-game pixel style. Blender rigs (`tools/sprites/build_sprites.py`) give the pose and colour guide for every frame (20 frames × 5 angles). A local Stable Diffusion XL model then draws each frame (`tools/sprites/ai_sprites.py --free`: Animagine XL + pixel-art LoRA, loose ControlNet guidance so the model draws the anatomy itself), snapped to a per-character palette. Dialogue portraits are repainted the same way (`tools/sprites/ai_portraits.py`). Run everything with `tools/sprites/rebuild_cast.sh`.
- **Weapons:** Blender renders from the player's eye (`tools/sprites/build_weapons.py`) → pixel-art pass (`tools/sprites/pixelize_weapons.py`: chunky texels, hue-shifted ramps, ordered dither, coloured contours, rim light).
- **Level textures:** generated in code (`src/pixeltex.js`): stone blocks, concrete, metal panels, canyon strata, facades, floors, crates, barrels, sandbags, grates, debris decals.

## Content
- 12-mission campaign in three acts. The story follows Pvt. Kenji Akagi from Red Ribbon soldier to resistance fighter.
- 10 boss encounters built on a modular bullet-hell framework (`src/bullethell.js`). Patterns include spiral, ring, wall, homing, sweep, beam, orbs, charge, AoE, rain, nova, summon and cross.
- Encounter types: traditional, survival (invulnerable Zorvath), escape (the Hunter mech), objective-based (Great Ape and moon relays), siege (reactor), defense (shuttles) and a beam-clash finale.
- 4 Resistance Ops side missions, plus Endless War and Boss Rush.
- Systems: Legendary difficulty, 7 Dragon Balls with a Shenron wish screen, intel and codex archive, a 12-skill tree, and XP levels.

## Level design
Mission 1 has been rebuilt as a hand-authored route, following what classic and modern boomer shooters do (Doom, Duke Nukem 3D, Shadow Warrior, Boltgun, Ion Fury):
- **Looping, gated routes instead of open grids.** Barricades and solid city blocks shape a path that folds back on itself: firebase → avenue → collapsed tower → shop interior → bus terminal arena → key-locked gate → Central Plaza.
- **Contrast.** Tight interiors (the Kame Mart) alternate with open arenas (the bus terminal and the plaza boss fight).
- **Colored keycards and locked doors.** Keys are bright, glowing and marked on the HUD, a classic readability fix. Picking up a key springs an ambush.
- **Monster closets and ambushes,** used as story beats (the Kame Mart storeroom).
- **Secrets.** Shoot open cracked walls, or jet/grapple onto rooftops. A "SECRET FOUND" fanfare plays, and the debrief shows secrets found and kill %.
- **Landmarks and navigation.** The 70 m East City Tower is visible from everywhere, and objective markers show the way. Boltgun 1's lack of navigation help was its most common criticism.
- **Build-engine interactivity.** Destructible cars, crates, barriers and walls, attack pods crashing in, burning ruins.
- Toolkit: `src/level.js` (keys, doors, secrets, closets, interiors, blockades, pod drops). City generator: `src/city.js`.

## Tech (free tools only)
- **Engine:** Three.js with ES modules, bundled by esbuild (`node tools/build.js`, which writes `game/`).
- **Audio:** procedural Web Audio for SFX, creature vocals and dialogue voice blips.
- **Music:** generated locally with ACE-Step 1.5 in ComfyUI (`tools/music/gen_music.py`). Eight original anime rock/metal instrumentals stream from `game/music/` with crossfades and loop points.
- **Sprites:** two passes.
  1. Blender (headless) renders a toon-shaded 3D base: 8 directions (5 rendered, the rest mirrored) × 20 animation frames (`tools/sprites/build_sprites.py`).
  2. A local AI repaint in ComfyUI turns each frame into Dragon Ball-style pixel art (`tools/sprites/ai_sprites.py`, `ai_batch.sh`). It uses Animagine XL 3.1, the pixel-art-xl LoRA and xinsir ControlNet Union (canny) guided by the Blender render. Each character gets a fixed seed and a shared palette so frames stay consistent.
- `node tools/build.js` prefers finished AI atlases (`assets/sprites_ai/*.done`) over the Blender ones. Add `--partial-ai` to include atlases that are still in progress.
<img width="1920" height="1080" alt="3_boss_warning" src="https://github.com/user-attachments/assets/357eba96-ee2f-473c-8237-85e0094fcf02" /><img width="1920" height="1080" alt="1_battle" src="https://github.com/user-attachments/assets/d6697e02-5749-4a46-acc4-db60eb0d4559" />
<img width="1920" height="1080" alt="4_eternal_dragon" src="https://github.com/user-attachments/assets/b717a026-1faf-4c07-9388-d778d33e682c" />
<img width="1277" height="748" alt="5_bonus_space_battle" src="https://github.com/user-attachments/assets/dec20e4a-24f7-4ddb-a269-f27c6ab9a71b" />

## Dev console
- `DBG.start('m7')` jumps to a mission.
- `DBG.god()` gives effectively infinite health.
