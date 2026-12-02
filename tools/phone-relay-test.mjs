import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import { spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { createServer } from 'node:net';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Server } from 'socket.io';
import { io as connect } from 'socket.io-client';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const origin = 'https://game.example.test';
const portServer = createServer();
await new Promise((resolve, reject) => portServer.listen(0, '127.0.0.1', resolve).once('error', reject));
const port = portServer.address().port;
await new Promise((resolve, reject) => portServer.close((error) => error ? reject(error) : resolve()));
const relayUrl = `http://127.0.0.1:${port}`;
const child = spawn(process.execPath, ['tools/phone-relay.js'], {
  cwd: root,
  env: { ...process.env, PORT: String(port), PHONE_GAME_URL: origin, PHONE_RELAY_URL: relayUrl, PHONE_ALLOWED_ORIGINS: origin },
  stdio: ['ignore', 'pipe', 'pipe'],
});
let output = '';
child.stdout.setEncoding('utf8').on('data', (text) => { output += text; });
child.stderr.setEncoding('utf8').on('data', (text) => { output += text; });
const sockets = [];

function waitFor(socket, event, timeout = 5000) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => { socket.off(event, onEvent); reject(new Error(`Timed out waiting for ${event}`)); }, timeout);
    const onEvent = (...args) => { clearTimeout(timer); resolve(args[0]); };
    socket.once(event, onEvent);
    if (event === 'connect') socket.once('connect_error', (error) => { clearTimeout(timer); reject(error); });
  });
}

function expectNoEvent(socket, event, duration = 150) {
  return new Promise((resolve) => {
    const timer = setTimeout(() => { socket.off(event, onEvent); resolve(true); }, duration);
    const onEvent = () => { clearTimeout(timer); socket.off(event, onEvent); resolve(false); };
    socket.on(event, onEvent);
  });
}

async function newSocket() {
  const socket = connect(relayUrl, { path: '/io', transports: ['websocket'], autoConnect: false, reconnection: false, extraHeaders: { Origin: origin } });
  sockets.push(socket);
  const connected = waitFor(socket, 'connect');
  socket.connect();
  await connected;
  return socket;
}

async function pairing() {
  const session = randomUUID();
  const response = await fetch(`${relayUrl}/pairing?session=${session}`, { headers: { Origin: origin } });
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('access-control-allow-origin'), origin);
  const data = await response.json();
  assert.equal(data.ok, true);
  assert.match(data.qr, /^data:image\/png;base64,/);
  const phoneUrl = new URL(data.url);
  assert.equal(phoneUrl.pathname, '/phone/');
  assert.equal(phoneUrl.searchParams.get('session'), session);
  assert.equal(phoneUrl.searchParams.get('r'), relayUrl);
  return data;
}

async function register(socket, role, data) {
  const presence = waitFor(socket, 'presence');
  const slot = role === 'controller' ? waitFor(socket, 'slot') : null;
  socket.emit('register', role, { session: data.session, key: data.key });
  if (slot) await slot;
  await presence;
}

async function testTransportFallback() {
  const server = http.createServer();
  const relay = new Server(server, {
    path: '/io',
    cors: { origin },
    allowRequest: (req, callback) => callback(null, req._query.transport !== 'websocket'),
  });
  await new Promise((resolve, reject) => server.listen(0, '127.0.0.1', resolve).once('error', reject));
  const socket = connect(`http://127.0.0.1:${server.address().port}`, {
    path: '/io',
    transports: ['websocket', 'polling'],
    tryAllTransports: true,
    reconnection: false,
    extraHeaders: { Origin: origin },
  });
  try {
    await waitFor(socket, 'connect');
    assert.equal(socket.io.engine.transport.name, 'polling');
  } finally {
    socket.disconnect();
    await new Promise((resolve) => relay.close(resolve));
  }
}

try {
  let ready = false;
  for (let attempt = 0; attempt < 50; attempt++) {
    if (child.exitCode !== null) throw new Error(`Relay exited early:\n${output}`);
    try { if ((await fetch(`${relayUrl}/healthz`)).ok) { ready = true; break; } } catch {}
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  assert.equal(ready, true, `Relay did not start:\n${output}`);

  const denied = await fetch(`${relayUrl}/pairing?session=${randomUUID()}`, { headers: { Origin: 'https://not-allowed.example' } });
  assert.equal(denied.status, 403);

  const a = await pairing(), b = await pairing();
  const gameA = await newSocket();
  await register(gameA, 'game', a);
  const phoneA = await newSocket();
  await register(phoneA, 'controller', a);
  const gameB = await newSocket();
  await register(gameB, 'game', b);
  const phoneB = await newSocket();
  await register(phoneB, 'controller', b);

  const receivedPad = waitFor(gameA, 'pad');
  const notShared = expectNoEvent(gameB, 'pad');
  phoneA.emit('pad', { l: [0.25, 0.5] });
  assert.deepEqual(await receivedPad, { l: [0.25, 0.5] });
  assert.equal(await notShared, true, 'Controller input leaked into another game session.');
  const receivedFeedback = waitFor(phoneB, 'feedback');
  gameB.emit('feedback', { type: 'state', mode: 'car' });
  assert.deepEqual(await receivedFeedback, { type: 'state', mode: 'car' });

  assert.match(fs.readFileSync(path.join(root, 'src/phone/link.js'), 'utf8'), /tryAllTransports:\s*true/);
  assert.match(fs.readFileSync(path.join(root, 'phone/phone.js'), 'utf8'), /tryAllTransports:\s*true/);
  await testTransportFallback();
  console.log('Phone relay test passed: pairing, origin checks, isolated sessions, and polling fallback.');
} finally {
  for (const socket of sockets) socket.disconnect();
  if (child.exitCode === null) {
    child.kill();
    await new Promise((resolve) => child.once('exit', resolve));
  }
}
