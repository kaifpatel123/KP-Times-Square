# Development Roadmap

## Current architecture

The game is a Vite-hosted ES-module Three.js application. `src/main.js` discovers and initializes modules through a shared `G` context. The city is assembled from Times Square, west-side, and riverfront level data. Gameplay is coordinated by `src/game/index.js`, with specialized vehicle, character, world, render, audio, FX, and phone subsystems.

## Existing working systems

- Module discovery and boot sequencing
- Times Square and Midtown West level composition
- Full and baseline Three.js render paths
- Static and moving collision, line of sight, and raycasting
- Third/first-person player controls
- Vehicle driving, collision, parked vehicles, and doors
- Pedestrians, traffic, police, wanted levels, and downed/busted states
- Time of day and weather hooks
- Named camera shots and showcases
- Socket.IO phone controller with QR pairing
- Adaptive resolution and FPS measurement
- Runtime test harness globals

## Broken or incomplete systems

- The automated self-check is not a full gameplay or visual regression suite; no lint/type-check pipeline is configured.
- Several comments refer to external or removed `tools/*.mjs` validation utilities.
- Static render content in the city now streams by cell; procedural geometry generation and gameplay collision/state remain resident and are not yet streamed asynchronously.
- Interior, economy, ownership, dealership, full campaign, and save systems are not present.
- The project does not contain an asset-management pipeline for licensed downloaded assets beyond manifests and credits.

## Phase B — Performance baseline and first optimization

The controlled five-preset, three-repetition benchmark matrix is documented in [PERFORMANCE_BASELINE.md](./PERFORMANCE_BASELINE.md). It fixes seed, player, camera, weather, time of day, and viewport and records the warm-up/sample windows, frame statistics, CPU timings, available GPU timer, and renderer workload. The before/after measurements are reported separately; environment drift prevents treating the matrix deltas as causal.

Completed:

- Completed three 2-second warm-up + 10-second sample runs for Low, Medium, High, Ultra, and Cinematic, before and after the first optimization.
- Measured updater costs with the safe `window.__prof` hook; identified renderer work as dominant, vehicle updates next, and the broad game updater after that. Collision, raycasting, and render stages are not separately timed by the safe hooks.
- Counted 543 living/simulated pedestrians without reducing the population; recorded view/frustum estimates, simulation tiers, and baked far-crowd behavior.
- Paired six full-versus-half planar reflection target samples. Lowering the reflection target resolution is the single implemented performance optimization: High, Ultra, and Cinematic now use a 0.5 planar scale; Low and Medium remain unchanged.
- Smoke-tested keyboard/remote input, camera toggle, vehicle entry and driving, shooting, and police response.
- Avoided the `?prof=1` profiler because it caused WebGL context loss in prior testing.

Findings and limitations:

- The renderer update is the largest measured CPU updater. Vehicle work is the next identifiable subsystem; AI, collision, and raycasting are combined within a broad game update and cannot be ranked independently from current timings.
- Main-scene geometry and submission dominate known GPU workload (about 900–1,155 draw calls and 6.1–7.2 million triangles). The reflection pass is the clearest separately observable GPU cost. AO is a candidate but its toggle measurements were inconsistent; the whole-frame GPU timer cannot reliably rank individual shader/shadow/post stages.
- Browser navigation intermittently logs aborted Vite module-probe requests, while successful benchmark runs loaded all modules and had zero harness errors. Repeated sampler/texture-format warnings remain unresolved.
- Detailed method, exact per-preset results, and measurement caveats are in the baseline report; no before/after gains beyond the paired reflection test are attributed to the change.

## Phase 1 — Foundation and Performance

Completed foundation items:

- Add repository contracts and a phase roadmap.
- Add a build/test self-check script.
- Add automatic quality selection and a cinematic preset.
- Reduce phone swipe presentation latency.
- Add faster phone state feedback.
- Preserve existing vehicle-door animation and add a directly testable baseline route.
- Add repeatable `window.__benchmark(durationMs, warmupMs)` sampling.
- Fix free-roam `window.__stats()` state collection.
- Add persisted graphics-quality selection in the pause menu.
- Reduce LOD state updates from every frame to 10 Hz.

Remaining follow-up:

- Add safe per-stage instrumentation for collision/raycast and render sub-stages without triggering WebGL context loss.
- Resolve and validate the recurring texture/sampler warnings.
- Expand automated boot, interaction, and visual regression coverage.
- Continue optimizations only with repeatable subsystem measurements; defer major graphics asset expansion until remaining performance bottlenecks are isolated.

## Phase 2 — Visual Transformation

- Rendering presets and color pipeline
- ACES tone mapping and exposure controls
- Cascaded shadows, contact shadows, reflections, fog
- Wet roads and puddles
- Animated billboards and three dedicated GIF integrations
- Times Square signage, storefront, crossing, lighting, and street-furniture polish
- Character and vehicle material improvements

## Phase 3 — Core Gameplay

- Interaction framework
- NPC conversation and trust
- Interior transitions
- Apartment and ownership
- Economy and banking
- Vehicle occupancy and ownership

## Phase 4 — Story Campaign

- Mission framework and save checkpoints
- Six connected missions
- Dialogue and mission introductions
- Cinematics and rewards
- Optional decision branching

## Phase 5 — City and Vehicle Expansion

- Additional districts
- Extend cell streaming to incremental district generation and asynchronous asset loading; current first pass streams static GPU render chunks while retaining CPU geometry and gameplay state.
- Dealerships and garages
- Expanded vehicle selection
- Properties and world events

## Phase 6 — Police and AI

- Roadblocks and search patterns
- Pursuit states
- Helicopters
- Improved NPC schedules and combat

## Phase 7 — Polish and Validation

- Automated gameplay and visual regression tests
- Accessibility and graphics settings
- Save validation
- Audio and voice integration
- Final production build
