# Performance Baseline

## Benchmark method

Benchmarks were run in the integrated Chromium browser against the live Vite build. Every preset used:

- URL: `?q=<preset>&shot=player&seed=271828&pr=1&tod=night`
- Viewport: 876 × 411 CSS pixels; device pixel ratio 1.
- Seed: 271828; player reset to `[-250.2, 0.15, 193.7]`.
- Camera locked at `[-247.30663, 1.21299, 190.96739]`.
- Time: night; rain: 0; 543 living pedestrians; traffic: 23–24 vehicles.
- 2-second warm-up, followed by a 10-second RAF sample, repeated three times per preset.
- RAF intervals over 500 ms were retained. Average FPS and frame time use all intervals; 1% low is calculated from the slowest 1% of intervals.
- The page was brought to the foreground and `document.visibilityState` was checked before each run. Input was disabled only during these fixed-scene performance samples.
- `window.__prof` accumulated each registered updater's CPU time. Renderer CPU is the renderer's own smoothed timer; it is not the same measure. GPU time is the available `EXT_disjoint_timer_query_webgl2` smoothed timer, sampled approximately once per second.
- Draw calls and triangles are renderer snapshots taken at the end of each run, not averages of every frame.

The internal render size follows each preset: Low 613 × 287, Medium 744 × 349, and High/Ultra/Cinematic 876 × 411. The viewport and scene were unchanged. Hardware identity is not exposed by this browser harness.

## Preset matrix

Each cell is the mean of three runs. Calls and triangles are means of the three end-of-run snapshots.

### Before the optimization

| Preset | Avg FPS | 1% low FPS | Frame ms | Profiled CPU ms/frame | Renderer CPU ms | GPU timer ms | Draw calls | Triangles |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| Low | 27.50 | 14.98 | 36.44 | 30.72 | 24.80 | 40.37 | 881 | 6,097,636 |
| Medium | 20.16 | 12.11 | 49.82 | 37.14 | 30.86 | 63.49 | 975 | 6,427,166 |
| High | 11.74 | 5.34 | 85.79 | 74.40 | 69.36 | 111.94 | 985 | 6,418,060 |
| Ultra | 11.92 | 6.08 | 84.55 | 72.66 | 66.05 | 108.44 | 1,045 | 6,687,814 |
| Cinematic | 12.08 | 6.06 | 82.96 | 72.35 | 66.44 | 109.98 | 990 | 6,494,607 |

### After the optimization

| Preset | Avg FPS | 1% low FPS | Frame ms | Profiled CPU ms/frame | Renderer CPU ms | GPU timer ms | Draw calls | Triangles |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| Low | 29.22 | 17.41 | 34.33 | 28.22 | 24.45 | 37.66 | 920 | 6,171,562 |
| Medium | 21.51 | 12.02 | 46.55 | 35.51 | 31.00 | 48.24 | 981 | 6,434,818 |
| High | 13.24 | 6.63 | 75.76 | 67.87 | 80.66 | 71.14 | 1,090 | 6,852,215 |
| Ultra | 12.12 | 4.17 | 82.52 | 72.27 | 73.60 | 75.14 | 1,070 | 6,734,368 |
| Cinematic | 12.09 | 6.26 | 83.07 | 71.54 | 71.23 | 75.35 | 1,032 | 6,554,983 |

### Comparison caveat

The before/after runs were collected at different times, not interleaved. The unchanged Low and Medium presets also became faster in the later session, while draw-call/triangle snapshots varied and the GPU timer shifted substantially. Therefore the full-matrix deltas are recorded results, but they do **not** establish that the preset change caused the observed FPS/GPU differences. The paired render-target A/B below is the evidence for the optimization; the matrix is its same-method follow-up, not a causal estimate.

## Pedestrian and animation observations

Across both matrices, all 543 living pedestrians remained in the simulation. The view/frustum estimate found 64–84 visible pedestrian characters; this is not pixel-level occlusion visibility. Of those, 1–5 were near/full-detail visible characters and 63–79 were on the baked far-crowd path. No pedestrians were removed to improve the results.

The existing distance tiers classify roughly 1–5 pedestrians as tier 1, 39–50 as tier 2, and 488–503 as tier 4. Tier 1 AI updates every frame, tier 2 every second frame, and tier 4 every fourth frame. The tier classification is refreshed per pedestrian every 16 frames. The population loop still visits every living pedestrian each game update.

Character rendering/animation is already simplified by distance: beyond 46 m, pedestrians switch to baked crowd poses; far-pose placement is stepped every 1, 2, 3, or 8 frames depending on distance and view. Near skinned animation is also stepped at distance-based cadences. The measured `characters` updater was about 0.52–0.82 ms in the post-optimization runs.

## Bottleneck findings

### CPU

The largest measured updater costs in the five-preset runs were:

1. **Renderer frame work:** `render` updater about 22.7–67.3 ms/frame; the separate renderer CPU estimator ranged broadly and should not be added to it as an independent cost.
2. **Vehicle subsystem:** about 1.4–7.6 ms per update, with spikes. The game route had 23–24 active traffic vehicles.
3. **Game update:** about 0.9–1.3 ms. This updater contains player, pedestrian, traffic AI, police AI, collision queries, wanted logic, and HUD work, so it does not isolate those sub-systems.

Character animation/update followed at about 0.5–0.8 ms. `buildings` visibility/update was about 0.10–0.17 ms; LOD updater labels were around 0–0.02 ms. Collision detection and raycasting are called from gameplay systems but have no separate timing labels. Lighting, shadow, mirror, and post-processing work is inside the render updater.

These are updater measurements from the fixed scene. They do not measure worst-case combat, pursuit, or high-speed driving behavior.

### GPU and draw workload

The normal GPU timer measures the whole rendered frame, not individual stages. The scene remained at roughly 6.1–7.2 million triangles and 892–1,155 draw calls in the run-end snapshots. The principal identifiable workload is the main city scene's geometry and draw submission volume. The wet-road planar reflection renders a second scene view; a diagnostic toggle reduced one sample from 1,064 to 741 calls and from 6.70 million to 4.37 million triangles, but that single toggle is not used as a precise GPU-time claim.

The planar target was tested at full 876 × 411 and half 438 × 206 resolution in six paired samples. The half-resolution target returned a lower GPU timer in all six pairs; the mean reduction was 3.4 ms in one three-pair session and 1.5 ms in the other (individual-pair reductions ranged from 1.0 to 5.3 ms). Renderer CPU showed the same direction overall, with more run-to-run noise. Ambient occlusion is another substantial candidate (half-resolution depth sampling plus two blur passes), but its on/off A/B was inconsistent. Disabling shadow-map refresh changed the fixed-scene timer by less than 1 ms in the repeated A/B; this static-camera test does not characterize moving-scene shadow refresh cost.

Accordingly, the best-supported GPU targets are:

1. Main city scene geometry/draw submissions (largest known workload; exact stage time unavailable).
2. Planar reflection's duplicate scene rendering (direct draw/triangle evidence and repeatable benefit from reducing its resolution).
3. Screen-space ambient occlusion and its blur passes (expensive shader structure, but not reliably ranked against cascaded/local shadows with the safe instrumentation available).

No exact GPU ranking among individual rendering stages is claimed. The existing `?prof=1` stage profiler was not used because it caused WebGL context loss in prior attempts. `G.render.stats().gpuMs` is a whole-frame timer and the safe A/B results are noisy.

## First optimization

High's planar quality factor was reduced from 0.75 to 0.5; Ultra and Cinematic were reduced from 1.0 to 0.5. Low and Medium remain at 0.5. This halves the High/Ultra/Cinematic mirror target relative to output size while retaining the wet-road reflection effect. The change is in `src/core/util.js`.

The post-change matrix confirms all five presets load and render with the expected targets. Because before/after system load and timer readings drifted, no larger FPS or GPU-time gain is attributed to the change than the controlled A/B supports.

## Browser and instrumentation notes

- The page must be foregrounded for representative RAF timings. Hidden/background tabs were throttled and produced materially different results.
- Playwright readiness waits must pass `null` as the argument before the options object: `waitForFunction(predicate, null, { timeout })`. Passing options as the second argument caused an earlier wait to use the default timeout; reading the page afterward showed the application had become ready.
- Browser logs report `net::ERR_ABORTED` for Vite module-discovery `HEAD` probes during navigation. In the completed runs all 11 runtime modules loaded, `window.__ready` became true, and `window.__errors` remained empty. The harness's exact cancellation timing is not proven to be an application boot failure.
- WebGL sampler/texture-format `GL_INVALID_OPERATION` warnings recur during rendering. They did not cause harness errors or context loss in these runs, but remain an unresolved rendering issue that can affect measurement reliability.
- The context remained alive throughout. No `?prof=1` configuration was used.

## City cell streaming smoke check

The static render-cell streamer was verified in the live browser at the fixed 876 × 411 viewport and player position `[-250.2, 0.15, 193.7]`. The city has 14 logical cells and 1,513 tracked static render chunks. At that location, 840 chunks were attached and 673 were streamed out; after moving the camera to `[-1500, 3, -300]`, 306 remained attached and 1,207 were streamed out. Returning to the original camera position kept the player state unchanged and produced 732 attached / 781 streamed chunks due to the configured hysteresis. The application became ready, `window.__errors` stayed empty, and the WebGL context remained active.

These are residency counts, **not** a controlled FPS or frame-time benchmark. The city is still procedurally generated at startup and CPU-side chunk geometry is retained for re-entry; this pass streams render resources, not district generation or gameplay collision/state.

## Gameplay smoke checks

With the normal game update loop active, keyboard movement changed the player position; phone-compatible remote stick input moved the player and remote look input changed camera yaw; the first-person camera toggle worked; KeyF entered a nearby car; KeyW accelerated it; a pistol shot consumed one round; and raising wanted level spawned a responding police unit. These checks reported zero harness errors. Phone input was exercised through the existing remote-input adapter, not a separate physical phone connection.
