# Production phone controller deployment

The `K` shortcut and QR panel use the existing phone controller UI. The hosted Vite app is static, so production phone input needs a separate always-reachable Socket.IO relay. `render.yaml` defines that relay as a Render web service.

## Configuration and request flow

- The Vite build reads **`VITE_PHONE_RELAY_URL`** in `tools/phone-server.js` and embeds its value as `__RUNOFF_PHONE_RELAY__` in the browser bundle. Set it to the relay's public HTTPS origin, with no path suffix. It is a public service URL, not a credential.
- `PHONE_GAME_URL` is the public game origin used to construct the `/phone/` QR link. `PHONE_ALLOWED_ORIGINS` is the comma-separated allowlist for pairing requests and Socket.IO connections.
- Render supplies `PORT`; the relay binds to `0.0.0.0` and reports readiness at `/healthz`. `PHONE_RELAY_URL` can override the relay's public origin; otherwise the service uses Render's `RENDER_EXTERNAL_URL`.
- Pressing **K** requests `/pairing` from the relay. The relay creates a random session key server-side and returns a QR code pointing to the deployed game's `/phone/` page. The phone and game then connect to the HTTPS relay on Socket.IO path `/io`.
- Socket.IO tries WebSocket first and falls back to HTTP long-polling if WebSocket cannot be established. Both clients automatically reconnect, refresh the session pairing key, and register again. On disconnect, held phone input is released.
- Pairing keys are short-lived session credentials intentionally provided to the game page and encoded in its QR link. They are not Render service credentials. Do not put private service tokens or other secrets in `VITE_*` variables: Vite embeds those values in public browser assets.
- Relay sessions live in the relay process's memory and expire after inactivity. If the relay process restarts, the game and phone clients refresh the key when reconnecting. This is a single-process relay; do not enable multiple independent instances without shared session storage.

## Deploy the Render relay

1. Push the repository, including `render.yaml` and `tools/phone-relay.js`, to the GitHub production branch.
2. In Render, choose **New → Blueprint**, connect `kaifpatel123/KP-Times-Square`, and deploy the Blueprint from the repository root.
3. Confirm the service `kp-times-square-phone-relay` is a Node web service with:
   - Build command: `corepack pnpm install --frozen-lockfile`
   - Start command: `npm run phone:relay`
   - Health check path: `/healthz`
   - `PHONE_GAME_URL=https://kp-times-square.vercel.app`
   - `PHONE_ALLOWED_ORIGINS=https://kp-times-square.vercel.app`
   - `PORT` supplied by Render. `PHONE_RELAY_URL` is optional when Render supplies `RENDER_EXTERNAL_URL`.
4. Wait for the service to become healthy. Copy its actual public HTTPS service URL from Render; do not substitute a guessed hostname.

The Blueprint defaults to Render's free plan, which may sleep while idle. The first request can take longer while the service wakes.

## Configure Vercel

1. Open the Vercel project `kp-times-square` and go to **Settings → Environment Variables**.
2. Add **`VITE_PHONE_RELAY_URL`** with the actual public HTTPS URL copied from Render. Select the **Production** environment. Do not append `/pairing` or `/io`.
3. Redeploy production, or push a new commit to the connected `main` branch so Vercel rebuilds with the variable. It is a build-time setting; changing it does not update an already-built deployment.
4. Open the production game, press **K**, and scan the QR code. Both devices need internet access but do not need to be on the same Wi-Fi.

## Verification and troubleshooting

- Open `<actual Render service URL>/healthz`; a healthy service returns HTTP 200 with `{"ok":true}`.
- Confirm the QR link starts with `https://kp-times-square.vercel.app/phone/` and includes `r`, `session`, and `k` query parameters. The `r` value should be the actual HTTPS relay URL.
- In the Vercel build output, confirm the phone URL is configured at build time. If the panel says **“Online phone control is not configured for this deployment,”** `VITE_PHONE_RELAY_URL` was missing from that deployment's build environment.
- A pairing HTTP 403 usually means the browser origin is missing from `PHONE_ALLOWED_ORIGINS`. If using a Vercel preview or custom domain, add its exact origin (scheme and hostname, no path) to that comma-separated Render variable and redeploy the relay. Set `PHONE_GAME_URL` to the origin that should appear in the QR code.
- If the phone remains on **Connecting**, check the Render service logs and ensure `/io/socket.io.js`, polling, and WebSocket requests reach the relay. The relay allowlist must exactly match the game page's origin.
- Touch joystick, buttons, and swipe-look work in the phone browser. Tilt steering requires a secure HTTPS phone page and browser motion permission; sliding steering remains available if sensors are unavailable or denied.

## Local development

The existing Vite plugin in `tools/phone-server.js` still hosts a local relay and controller page for `pnpm dev` / `npm run dev`. No hosted relay URL is needed for local play; press **K** and scan while both devices are on the same Wi-Fi.
