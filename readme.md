# Aero Team

**Aero Team** is a browser-based, single-file 3D open-world driving and racing experiment built with WebGPU and Web Audio.

This project is a fork of and heavily expanded from [viktorkav/uno-com-escada](https://github.com/viktorkav/uno-com-escada). The main aim of this project was to explore how browser-based procedural generation works from the ground up, and to test how far a zero-asset, code-only 3D world can be pushed on a **MacBook M5 Pro** machine.

Every 3D model, texture, building, tree, road network, skybox, and engine sound in this game is generated mathematically at runtime in the browser, with zero external `.glb`, `.png`, `.jpg`, or `.mp3` assets.

![Aurelian V12 in the city](<Screenshots/Screenshot 2026-12-28 at 3.03.51 PM.png>)

---

## Screenshots

| City Driving (Aurelian V12) | Circuit Cornering (Toro V10 Stradale) |
| :---: | :---: |
| ![Rear view in the city](<Screenshots/Screenshot 2026-12-28 at 3.02.57 PM.png>) | ![Toro V10 on track](<Screenshots/Screenshot 2026-12-28 at 3.00.47 PM.png>) |

| Bonnet Cam & Volumetric Sky | Grandstand & Procedural Crowd |
| :---: | :---: |
| ![Bonnet cam on circuit](<Screenshots/Screenshot 2026-12-28 at 3.01.02 PM.png>) | ![Kestrel T4 at grandstand](<Screenshots/Screenshot 2026-12-28 at 3.00.34 PM.png>) |

![Kestrel T4 with pedestrian](<Screenshots/Screenshot 2026-12-28 at 3.00.14 PM.png>)

---

## What Was Expanded

Building on the original circuit foundation from `uno-com-escada`, this fork expands the project into a full open-world driving sandbox:

* **Full City (Port Aero):** Multiple distinct districts (Old Town, Downtown, Westgate, Northside, Grand Avenue, Meridian Park, Foundry Quarter, Eastgate Heights) with skyscrapers, mid-rise blocks, brick lanes, storefronts with 3D parallax interiors, parks, plazas, a petrol station, parking lots, traffic lights, and street furniture.
* **Suburbs:** Residential neighborhoods (Fernhill and Maple Ridge) featuring winding streets, cul-de-sacs, driveways, yards, fences, pools, playgrounds, a school, and six distinct procedural house plans.
* **Highways & River Bridge:** Multi-lane East and South Highways with guardrails, overhead gantries, and a cable-stayed bridge spanning a procedural river valley, forming an outer loop around the city, circuit, and suburbs.
* **8 Drivable Cars:** Toro V10 Stradale, Aero GT8 Fastback, Scarlatto V8 Berlinetta, Kaizen R6, Nordring S6 Coupe, Aurelian V12 Limousine, Kestrel T4 Liftback, and Zephyr TT8, each with its own body geometry, interior, wheel design, physics profile, and engine sound.
* **AI Street Racing & Circuit Field:** Challenge roving sports cars in traffic by pulling up next to them and honking twice (or pick a rival from the pause menu). The game dynamically plots a point-to-point route across the road network with glowing checkpoints, braking chevrons, and a finish gantry. The GP circuit also features an active field of AI racers with pit stops.
* **Living World:** Pooled AI traffic (hatchbacks, sedans, SUVs, vans, taxis, and sports cars) obeying traffic lights and intersections, parked cars that wake up with physics when hit, and animated pedestrians walking sidewalks and crossing at crosswalks.

---

## What Is Procedural Generation?

Procedural generation is the practice of creating content algorithmically using math, rules, and deterministic pseudo-random numbers instead of manually authoring files in tools like Blender or Photoshop.

In a traditional 3D game, a city and 8 cars might require hundreds of megabytes of 3D meshes, image textures, and audio recordings. In a procedural engine:

1. **Deterministic Seeds:** A seeded random number generator ensures the same world, buildings, trees, and layouts are generated consistently every time you load the page.
2. **Signed Distance Fields (SDFs) & Splines:** Shapes like car bodies, road ribbons, and mountain ridges are defined by mathematical curves and smooth blending functions.
3. **Noise Functions:** Multi-octave Perlin/gradient noise and Worley (cellular) noise create organic variation for terrain height, clouds, asphalt wear, bark, and grass.
4. **Rule-Based Grammars:** Buildings, suburbs, and road networks are assembled from architectural rules (lot sizes, setbacks, window bays, roof pitches, and street grids).

Because everything is generated on the fly in JavaScript and WGSL shaders, the entire game compiles down into a single self-contained `index.html` file.

---

## How the Game Works

### WebGPU Rendering Pipeline
The engine uses a custom deferred rendering pipeline written directly in WebGPU and WGSL:

* **G-Buffer Pass:** Renders albedo, octahedral-encoded normals, roughness, metalness, clearcoat, subsurface scattering, emissive, wetness, and motion vectors.
* **Cascaded Shadow Maps (CSM) + Static Shadow Map:** 3 dynamic cascades (`2048x2048`) follow the camera/car, backed by a `4096x4096` static shadow map for distant terrain and structures.
* **Real-Time Reflections & IBL:** A dynamic `512x512` cubemap updates two faces per frame around the car, generates blurred mip levels for rough reflections, and computes Spherical Harmonics (SH) for ambient irradiance. Screen-Space Reflections (SSR) handle wet asphalt and water.
* **Volumetric Sky & Atmosphere:** Pre-bakes a `4096x1024` physically based Rayleigh/Mie atmosphere with raymarched volumetric cumulus and cirrus clouds using a 3D noise volume.
* **Post-Processing:** Half-resolution Screen-Space Ambient Occlusion (SSAO) and volumetric fog with bilateral blur, Temporal Anti-Aliasing (TAA) with Catmull-Rom history sampling, tile-based Motion Blur, 6-level Bloom, Auto-Exposure, and AgX tone mapping.

### Vehicle Physics & AI
* **120 Hz Physics Loop:** Each car uses a 4-wheel Pacejka-style tire model with load transfer, aerodynamic downforce, suspension roll/pitch/heave, switchable AWD/RWD drivetrains, and 6-speed automatic gearboxes with per-car torque curves and turbo spool lag.
* **Soft-Body-Style Visual Damage:** Impacts deform the car mesh in the vertex shader (`car_dent`) and scrape the clearcoat down to bare metal in the fragment shader.
* **Navigation & Racing AI:** Traffic follows a directed lane graph with Intelligent Driver Model (IDM) spacing and junction conflict resolution. Race rivals plan racing lines, look ahead 14 steps to weave around traffic, and dynamically adjust pace.

---

## How the Textures Are Made

Not a single external image file is loaded. All surface detail comes from three procedural techniques:

1. **GPU-Baked Noise Textures (`noisebake`):** On startup, a WebGPU shader bakes a `512x512` tileable 2D RGBA noise texture (multi-octave gradient noise, Worley noise, and high-frequency hash) and a `64x64x64` 3D noise volume for volumetric clouds.
2. **Real-Time Procedural Shaders (WGSL):**
   * **Roads & Asphalt (`mat_track`):** Computes aggregate stone grain, tar seams, cracks, oil stains, rubbered-in racing lines, braking marks, painted lane markings, zebra crosswalks, and reflective puddles mathematically per pixel.
   * **Buildings & Interior Parallax (`mat_city`):** Generates brick bonds, mortar joints, concrete panels, stucco, siding, and corrugated metal in the shader. Shopfront windows and apartment windows raycast into virtual 3D rooms (`shopRoom` and `roomHit`) with parallax shelves, goods, furniture, blinds, and silhouettes.
   * **Car Paint & Materials (`mat_car`):** Computes metallic paint flake, clearcoat, anti-aliased panel gaps using screen-space derivatives (`dpdx`/`dpdy`), hexagonal grilles, carbon fiber weave, and drilled brake rotors.
   * **Terrain & Foliage (`world_ground`, `veg_grass`, `veg_tree`):** Blends mowed grass, tall grass, gravel traps, dirt edges, and bark ridges using world-space coordinates and noise derivatives.
3. **Runtime HTML5 2D Canvas Atlases:** For text, signage, and organic sprites, the game draws onto offscreen `<canvas>` elements at startup and uploads them as mipmapped WebGPU textures:
   * **City & Road Atlas (`2048x3840`):** Shop fascias, blade signs, street name plaques, highway gantries, billboards, posters, and road signs.
   * **Car Atlas (`1024x1024`):** License plates, model badges, taxi roof signs, and tire sidewall lettering.
   * **Vegetation Atlas (`4096x2048`):** Procedurally drawn twigs, leaves, palm fronds, ferns, and grass tufts, plus 8-angle baked tree impostors for distant forests.
   * **Crowd Atlas:** Procedurally drawn spectator sprites for the circuit grandstands.

---

## How the Sounds Are Made

All audio is synthesized in real time using the **Web Audio API** via a custom **AudioWorklet** processor (with a `ScriptProcessorNode` fallback), running at 48 kHz with zero audio samples:

* **Physical Waveguide Engine Synthesis (`engCore`):** Each of the 8 cars has its own firing order (inline-4, V6, inline-6, cross-plane V8, flat-plane V8, V10, V12), cylinder runner lengths, exhaust pipe segments, and collector cross-coupling. Pressure pulses travel down digital delay lines with wall damping and reflections, mixed with intake resonance, valvetrain tick, turbocharger whine, blow-off valve flutter, and overrun exhaust pops.
* **Dual-Tone Horns & Race Signals (`hornCore`):** Each car has a distinct dual-frequency FM-modulated horn, plus countdown beeps for street races.
* **Tires, Surfaces & Impacts:** Filtered noise and pitch-modulated sine harmonics synthesize tire scrub, tire squeal (split left/right), road rumble, gravel/grass crunch, kerb thumps, and crash impacts.
* **Dynamic Environment:** Distance-based air absorption, Doppler shift on TV cameras, aerodynamic wind rush, forest foliage rustling, cicadas, procedural multi-note birdsong, grandstand crowd cheers/claps, and low-frequency city traffic rumble.

---

## Controls

| Action | Keyboard | Gamepad |
| :--- | :--- | :--- |
| **Throttle** | `W` or `Up` | Right Trigger |
| **Brake / Reverse** | `S` or `Down` | Left Trigger |
| **Steer** | `A` / `D` or `Left` / `Right` | Left Stick |
| **Handbrake** | `Space` | `A` |
| **Cycle Camera** | `C` | `Y` |
| **Look Back** | `V` (hold) | `RB` (hold) |
| **Horn / Challenge Racer** | `H` (press twice near a racer) | `B` |
| **Repair / Reset to Road** | `R` | `X` |
| **Pause / Menu** | `Esc` | `Start` |
| **Next Car / Drivetrain / Paint** | `G` / `T` / `P` | - |
| **Traffic & Pedestrians** | `N` (Off / Normal / Busy) | - |
| **World Map / Perf HUD** | `M` / `J` | - |
| **Mute Audio / Time of Day** | `U` / `O` | - |
| **Benchmark (60s) / AI Lap** | `B` / `F` | - |
| **Studio Camera Poses** | `1` to `6` | - |
| **Orbit / Zoom Camera** | Mouse Drag / Scroll / Double-Click | - |

---

## Running & Building

### Requirements
* A browser with **WebGPU** enabled (Chrome, Edge, Safari Technology Preview / modern Safari on macOS).
* Tested and tuned on a **MacBook M5 Pro**.

### Running Locally
Because the project compiles into a single `index.html`, you can serve the repository root with any static HTTP server:

```bash
python3 -m http.server 8000
```

Then open `http://localhost:8000` in your browser.

### Building from Source
If you are modifying files in `source/`, rebuild `index.html` using either Python or Node.js (defaults to `--min`):

```bash
python3 build.py
# or
node build.mjs
```

---

## Credits & License

* Forked from and expanded upon [viktorkav/uno-com-escada](https://github.com/viktorkav/uno-com-escada) (Copyright (c) 2026 ViktorKav).
* Built and expanded with **Claude Code**.
* Licensed under the **PolyForm Noncommercial License 1.0.0**. See [LICENSE.md](LICENSE.md) for full details.