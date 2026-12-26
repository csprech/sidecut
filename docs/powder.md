# Powder tracks

Ride solo on any mountain, including one you built. Start in loose snow away from the groomed run. Niseko has deep powder near the top. Move the left stick a little forward or back to change how much the nose digs in before a full press starts. Try a slash, reset to the same start and follow the channel. Cross the edge of the track to feel the loose bank. Snowfall fills the line over time and each solo restart softens it.

## Running locally

Use Node.js and run `npm start` in the game folder. Open [Niseko](http://127.0.0.1:5178/?loc=niseko) on the default port. The game uses the checked-in measurements. Python and an NVIDIA card are needed only for reproducing the CUDA experiment.

## What the experiment measures

[tools/powder.py](../tools/powder.py) uses [Warp](https://github.com/NVIDIA/warp) and Newton's implicit Material Point Method solver. The rig tows a simplified rigid base with an angled shovel at a prescribed height. The test matrix covers two speeds (6 and 15 m/s), two layer thicknesses (15 and 35 cm), two densities (90 and 170 kg/m³), and three pitch settings. The base is 5 cm thick to give the collider enough resolution on a 5 cm grid. Trim approximates weight transfer.

For each case the script averages the board contact impulses over the middle of the tow, divides by the time step and reports lift and drag in newtons. It estimates the cut from the 95th percentile height of the remaining snow in a strip behind the board. Lateral displacement is the median absolute sideways movement of particles from the upper 10 cm. Airborne particles above the original surface are excluded from the height estimate.

These are synthetic experiments. The board follows a prescribed trajectory and the snow parameters are estimates. The measurements have not been validated against instrumented rides. The game interpolates within the sampled range and blends bounded ratios of lift and drag per unit lift into the existing riding model. The original model still supplies the baseline flotation, speed response and landing physics.

## Runtime limits

- Solo riding includes named lines and custom terrain. The response depends on local snow depth, softness, grooming and ice. Solid features, exposed rock, running water and moving slab plates leave no powder tracks. Online rooms and competitive tours bypass this layer so personal track history cannot change those runs.
- A sparse 10 cm grid records compression and displaced snow at the physics rate. The 2,048-tile cap limits grid storage to about 6 MiB plus map overhead. Oldest tiles get recycled. Reloading the mountain clears the grid.
- The previous pass affects sink, resistance, track marks, spray, snow sound and vibration. The renderer uses its existing track maps. The new layer does not rewrite the underlying terrain mesh, collision surface or avalanche solver.
- The player runs JavaScript and WebGL. The expensive particle solver runs offline.

## Reproduction

From the game folder in PowerShell, using a separate environment and a CUDA-capable machine, run the following commands. Initial compilation can take several minutes. Running the full sweep replaces [the reference data](../src/powderData.js). For one case without writing, add `--smoke`.

```powershell
python -m venv ..\.powder-env
..\.powder-env\Scripts\python.exe -m pip install newton==1.9.0 warp-lang==1.20.1 numpy==2.5.5
..\.powder-env\Scripts\python.exe tools/powder.py
```

For the automated checks, install the project's Node dependencies with `npm ci` if needed. Chrome is required for the browser and performance runs.

```powershell
npm run test:powder
node tools/perf.mjs niseko place low,medium,high,ultra
```

The terrain test samples loose snow on each mountain and a custom slope, then repeats a short line. The browser check drops twice at the same spot at 12 m/s, checks for a faster second pass with less spray, verifies the tour and room exclusions, and switches to a named run on Baldface to check for a fresh snow layer. The performance tool measures short, uncapped runs in headless Chrome at a 1920 × 1080 viewport. Lower presets render internally at reduced resolution.
