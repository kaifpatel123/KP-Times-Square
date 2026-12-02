# Module and Runtime Contract

## Shared runtime context

The browser entry point is `src/main.js`. It creates one shared `G` context and passes it to every module.

Important fields:

- `G.THREE`: the Three.js namespace.
- `G.params`: URL query parameters.
- `G.level`: level data, including streets, lots, spawn points, cameras, and bounds.
- `G.rng`: deterministic seeded random-number generator.
- `G.events`: event bus.
- `G.time`: simulation time and frame counters.
- `G.quality`: active rendering quality tier.
- `G.assets`: texture, HDR, and GLTF loader cache.
- `G.collision`: static and dynamic collision service.
- `G.input`: keyboard, mouse, pad, and phone input service.
- `G.scene`, `G.camera`, `G.renderer`, `G.render`: scene and rendering state.
- `G.mods`: successfully initialized modules.
- `G.testMode`: fixed-step or screenshot mode.
- `G.onUpdate(fn, order, label)`: register a frame updater.
- `G.shots`: named camera shot registry.
- `G.lod`: cell-based static-world LOD and render-resource streaming controller.

## Module contract

A module is discovered at `src/<system>/index.js`, or under `src/world/<system>/index.js`, and exports:

```js
export async function create(G)
```

Initialization must be asynchronous only when asset or model loading requires it. A module may return:

- An API object with optional `update(dt)`.
- `null` when the module has no runtime API.

If `update(dt)` is provided, `G.onUpdate` should register it during `create(G)`. Lower update orders run earlier.

## Lifecycle

1. Load the level.
2. Discover modules.
3. Create the renderer and materials.
4. Initialize world modules in this order: street, buildings, props, backdrop, river, vehicles, characters, FX, audio, and game.
5. Register named updaters and run fixed simulation steps.
6. Render the scene.

Modules must tolerate a missing optional dependency and log a useful error. The boot process may continue with placeholders or a baseline renderer.

## Errors

Initialization, frame, asset, and event errors must be logged with the subsystem name. `window.__fatal` is reserved for boot-stopping failures. `window.__errors` collects harness-visible errors.

Do not silently catch an important initialization failure.

## Events

Use `G.events.on(name, fn)` for cross-module communication and `G.events.emit(name, payload)` for outgoing events. Event handlers must be defensive and must not throw across module boundaries.

Important existing events include `enter_vehicle`, `exit_vehicle`, `jump`, `land`, `footstep`, `vehicle_hit`, `tod`, `weather`, `player_down`, `player_hit`, and `player_shot`.

## Assets

Use `G.assets.texture`, `G.assets.hdr`, and `G.assets.gltf` for cached assets. Relative public asset URLs are resolved from `/assets/...`.

Asset manifests in `src/*/assets.json` describe local generated or discovered asset metadata. New commercial assets require licence attribution in `CREDITS.md`.

## Update loop

`dt` is the scaled simulation step. Real presentation time is also available as `G.time.realDt`. Modules that react to wall-clock input or the refresh rate must use `G.time.realDt`.

Physics modules should use fixed substeps where possible. Avoid allocating persistent Three.js objects inside hot loops.

## Input

Use `G.input.down(code)` or `G.input.pressed(code)` for keyboard input. Mouse deltas are in `G.input.mouse`.
Controller and phone input are exposed through `G.input.pad` and `G.input.padDown(name)`.

Phone input is merged in `src/core/input.js`; gameplay code must not read the Socket.IO socket directly.

The local Vite server provides the phone relay during development. Static production builds need `VITE_PHONE_RELAY_URL` set to a separately hosted Socket.IO relay; the phone page is copied to `/phone/` during the build. `tools/phone-relay.js` is the relay service entry point, with its Render Blueprint in `render.yaml`. The relay uses short-lived, per-game sessions so multiple game-and-phone pairs do not share controller state.

## Cleanup and disposal

Modules that create document elements or listeners must remove or detach them when possible. Shared resources from `G.assets` must not be disposed while another module may still use them.

Dynamic scene objects, geometry, and materials should be released through the owning module, not by global scene traversal unless it is a complete world teardown.

## City cells and streaming

Levels with `G.level.cells` may split static merged meshes and instanced props into cell chunks through `G.lod`. Detailed meshes and far-cell proxies stream at 300 m beyond the cell's detail range; ground streams at 700 m beyond it to keep roads and paths continuous. A 64 m stream hysteresis avoids rapid attach/detach cycles. Owned chunk geometry and per-instance GPU buffers are released when detached and uploaded again when the player returns. CPU geometry is retained to avoid rebuilding static world state.

Streaming affects static render objects only. Collision solids, mission state, vehicles, and NPC simulation remain owned by their gameplay systems and are not unloaded with a render cell. Shared materials and cached asset resources must not be disposed by the cell streamer. Use `G.lod.stats()` or `window.__stats().streaming` to inspect resident and streamed chunks.

## Testing hooks

- `window.__G`
- `window.__frames`
- `window.__ready`
- `window.__fatal`
- `window.__errors`
- `window.__advance(n, dt)`
- `window.__settle(frames)`
- `window.__stats()`
- `window.__benchmark(durationMs, warmupMs)`
- `window.__shot(name)`
- `window.__tod(name)`
