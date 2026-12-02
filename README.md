# KP: Times Square

KP: Times Square is an open-world driving and shooting game set in Times Square, New York, that runs in the browser. It is built with [three.js](https://threejs.org/).

![Driving down 42nd Street](screenshots/driving.jpg)
![Times Square at night](screenshots/times-square-night.jpg)
![42nd Street at sunset](screenshots/42nd-street-sunset.jpg)

## Run it

You need [Node.js](https://nodejs.org/) 22.12 or later and [pnpm](https://pnpm.io/).

```bash
git clone https://github.com/pattssun/GTA-Times-Square.git
cd GTA-Times-Square
pnpm install
pnpm dev
```

For environments without pnpm:

```bash
npm install
npm run dev
```

Production build and repository self-check:

```bash
npm run build
npm test
```

Browser benchmark hook, used after the page is ready:

```js
await window.__benchmark(5000, 2000)
```

The benchmark returns average FPS, 1% low FPS, frame time, draw calls, triangles, CPU/GPU cost, resolution, lights, halos, active entities, and harness errors.

Open the address that `pnpm dev` prints, usually http://localhost:5173, and click **Enter Times Square**. The first load takes a few seconds.

## Controls

| Key | On foot | In a car |
|---|---|---|
| W A S D | Walk | Accelerate, brake and reverse, steer |
| Shift | Sprint (hold) | |
| Space | Jump | Handbrake |
| F | Get in a car | Get out |
| Mouse | Look, left click to fire, right click to aim | Look around |
| R | Reload | |
| Q (hold) | Weapon wheel | |
| 1–8 | Fists, knife, pistol, rocket launcher, shotgun, rifle, sniper, grenades | |
| V | First or third person | |
| T / Y | Next time of day / rain on or off | |
| Esc | Pause menu, with the map, settings and full controls list | |

## Play with your phone

You can use your phone as the controller: tilt it to steer.

1. Connect your phone to the same Wi-Fi network as your computer.
2. In the game, press **K** to show a QR code.
3. Scan the code with your phone's camera.
4. Your phone warns that the connection is not private, because the game makes its own certificate. Accept the warning to continue.

### Phone controller on the hosted Vercel game

The local Vite server includes its own phone relay. A static Vercel deployment needs a separate realtime relay service:

1. In Render, create a **Blueprint** from this repository and deploy `render.yaml`.
2. Copy the relay service's public URL, such as `https://kp-times-square-phone-relay.onrender.com`.
3. In Vercel, open the project's **Settings → Environment Variables** and add `VITE_PHONE_RELAY_URL` with that URL for **Production**.
4. Redeploy the Vercel project. Press **K** in the hosted game and scan the QR code. Both devices need internet access, but not the same Wi-Fi.

The Render service allows the production game origin configured in `render.yaml`. If the Vercel production domain changes, update `PHONE_ALLOWED_ORIGINS` there and redeploy the relay. The free Render service may sleep when idle, so the first connection can take a little longer.
