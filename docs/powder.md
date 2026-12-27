# Powder tracks

Ride solo on any mountain, including one you built. Start in loose snow away from the groomed run. Niseko has deep powder near the top. Move the left stick a little forward or back to change how much the nose digs in before a full press starts. Try a slash, reset to the same start and follow the channel. Cross the edge of the track to feel the loose bank. Snowfall fills the line over time and each solo restart softens it.

## Running locally

Use Node.js and run `npm start` in the game folder. Open [Niseko](http://127.0.0.1:5178/?loc=niseko) on the default port. The game uses the checked-in measurements. Python and an NVIDIA card are needed only for reproducing the CUDA experiment.

## What the experiment measures

[tools/powder.py](../tools/powder.py) uses [Warp](https://github.com/NVIDIA/warp) and Newton's implicit Material Point Method solver (`SolverImplicitMPM`) to bake five tables into [src/powderData.js](../src/powderData.js):

- **`TOW`** (24 cases): straight flat tow across two speeds (6 and 15 m/s), two layer thicknesses (15 and 35 cm), two densities (90 and 170 kg/m³), and three pitch/trim settings. Reports drag, lift, 95th-percentile rut depth, and median lateral snow displacement.
- **`CARVE`** (24 cases): edged carving and yawed slashing at 11 m/s across edge angle (15°–45°), yaw/slip angle (0°–60°), depth, and density. Calibrates lateral wedge resistance, asymmetric outer banks, and slash drag in [src/powder.js](../src/powder.js).
- **`PLUNGE`** (32 cases): coupled 76 kg deep-snow landing impact across vertical speed (4–10 m/s), forward speed (5–13 m/s), depth (25–65 cm), density, and pitch (-8° tail-weighted to +8° nose-down). Calibrates plunge depth and nose-dive pitching torque in [src/cliff.js](../src/cliff.js) and [src/physics.js](../src/physics.js).
- **`TRACK`** (12 cases): two-pass furrow follow and oblique rim crossing (0°–60°, center vs bank offset). Calibrates repeat-pass glide, spray drop, and subtle lateral rim deflection in [src/powder.js](../src/powder.js).
- **`SLED`** (8 cases): snowmobile ski and lugged track-paddle sweep across depth, density, and slip ratio. Calibrates deep-snow ski sink/drag and track shear traction in [src/sled.js](../src/sled.js).

Companion offline Warp/Newton calibration scripts:

- [tools/wind_fem.py](../tools/wind_fem.py) → [src/windData.js](../src/windData.js): `warp.fem` 2D/3D potential-flow wind solver over ridges, notches, curvature exposure, and arbitrary baked DEMs (`--dem <id>`), calibrating [src/wind.js](../src/wind.js), [src/cliff.js](../src/cliff.js), [src/avalanche.js](../src/avalanche.js), and [tools/dem/snow.py](../tools/dem/snow.py).
- [tools/slab_mpm.py](../tools/slab_mpm.py) → [src/slabData.js](../src/slabData.js): two-layer MPM weak-layer slab collapse + `wp.Tape` autodiff Voellmy/friction fit calibrating [src/slab.js](../src/slab.js) and [src/avalanche.js](../src/avalanche.js).
- [tools/board_fem.py](../tools/board_fem.py) → [src/boardData.js](../src/boardData.js): `warp.fem` 3D Q2 Lagrange elasticity of the tapered snowboard sandwich plate, calibrating bending/tip stiffness in [src/physics.js](../src/physics.js) and modal frequencies in [src/audio/dsp.js](../src/audio/dsp.js).
- [tools/human/drape_warp.py](../tools/human/drape_warp.py): GPU Vertex Block Descent (`SolverVBD`) cloth draping alternative to Blender's CPU solver, with aerodynamic wind-deflection support.
- [tools/dem/fast_warp.py](../tools/dem/fast_warp.py): CUDA `@wp.kernel` backend for the heavy per-cell DEM loops in [tools/dem/fast.py](../tools/dem/fast.py) (auto-enabled when Warp CUDA is available; set `DEM_GPU=0` to force Numba).

These are synthetic experiments. The snow parameters are estimates and have not been validated against instrumented rides. The game interpolates within the sampled ranges and blends bounded ratios into the existing riding, wind, slab, sled, and modal models.

## Runtime limits

- Solo riding includes named lines and custom terrain. The response depends on local snow depth, softness, grooming and ice. Solid features, exposed rock, running water and moving slab plates leave no powder tracks. Online rooms and competitive tours bypass this layer so personal track history cannot change those runs.
- A sparse 10 cm grid records compression and displaced snow at the physics rate. The 2,048-tile cap limits grid storage to about 6 MiB plus map overhead. Oldest tiles get recycled. Reloading the mountain clears the grid.
- The previous pass affects sink, resistance, oblique rim deflection, track marks, spray, snow sound and vibration. The renderer uses its existing track maps. The new layer does not rewrite the underlying terrain mesh, collision surface or avalanche solver.
- The player runs JavaScript and WebGL. The expensive particle and finite-element solvers run offline.

## Reproduction

From the game folder in PowerShell, using a separate environment and a CUDA-capable machine, run the following commands. Initial compilation can take several minutes. Running the sweeps replaces [src/powderData.js](../src/powderData.js), [src/windData.js](../src/windData.js), [src/slabData.js](../src/slabData.js), and [src/boardData.js](../src/boardData.js). Add `--smoke` to test any script without writing.

```powershell
python -m venv ..\.powder-env
..\.powder-env\Scripts\python.exe -m pip install newton==1.9.0 warp-lang==1.20.1 numpy==2.5.5 scipy
..\.powder-env\Scripts\python.exe tools/powder.py
..\.powder-env\Scripts\python.exe tools/wind_fem.py
..\.powder-env\Scripts\python.exe tools/slab_mpm.py
..\.powder-env\Scripts\python.exe tools/board_fem.py
..\.powder-env\Scripts\python.exe tools/human/drape_warp.py --smoke
..\.powder-env\Scripts\python.exe tools/dem/fast_warp.py
```

For the automated checks, install the project's Node dependencies with `npm ci` if needed. Chrome is required for the browser and performance runs.

```powershell
npm run test:powder
node tools/perf.mjs niseko place low,medium,high,ultra
```

The terrain test samples loose snow on each mountain and a custom slope, then repeats a short line. The browser check drops twice at the same spot at 12 m/s, checks for a faster second pass with less spray, verifies the tour and room exclusions, and switches to a named run on Baldface to check for a fresh snow layer. The performance tool measures short, uncapped runs in headless Chrome at a 1920 × 1080 viewport. Lower presets render internally at reduced resolution.
