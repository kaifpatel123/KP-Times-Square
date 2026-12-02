import http from 'node:http';
import crypto from 'node:crypto';
import { Server } from 'socket.io';
import QRCode from 'qrcode';

const port = Number(process.env.PORT || 8787);
const gameUrl = process.env.PHONE_GAME_URL;
const relayUrl = (process.env.PHONE_RELAY_URL || process.env.RENDER_EXTERNAL_URL || '').replace(/\/+$/, '');
const allowedOrigins = new Set((process.env.PHONE_ALLOWED_ORIGINS || '').split(',').map((s) => s.trim().replace(/\/+$/, '')).filter(Boolean));
const ROOM_TTL = 2 * 60 * 60 * 1000;
const rooms = new Map();

if (!gameUrl || !relayUrl || !allowedOrigins.size) {
  throw new Error('Set PHONE_GAME_URL, PHONE_ALLOWED_ORIGINS, and PHONE_RELAY_URL (or use Render’s RENDER_EXTERNAL_URL).');
}
new URL(gameUrl);
new URL(relayUrl);

function isAllowed(req) {
  return allowedOrigins.has(req.headers.origin);
}

function sendJson(res, status, value) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(value));
}

function pruneRooms() {
  const now = Date.now();
  for (const [id, room] of rooms) {
    if (room.expiresAt < now && !room.games.size && !room.controller) rooms.delete(id);
  }
}

function getRoom(session) {
  let room = rooms.get(session);
  if (room && room.expiresAt < Date.now() && !room.games.size && !room.controller) {
    rooms.delete(session);
    room = null;
  }
  if (!room) {
    pruneRooms();
    if (rooms.size >= 1000) return null;
    room = { key: crypto.randomBytes(24).toString('base64url'), expiresAt: Date.now() + ROOM_TTL, games: new Set(), controller: null, sockets: new Set() };
    rooms.set(session, room);
  }
  room.expiresAt = Date.now() + ROOM_TTL;
  return room;
}

function presence(room) {
  const value = { game: room.games.size, controller: room.controller ? 1 : 0 };
  for (const socket of room.sockets) socket.emit('presence', value);
}

const app = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  if (url.pathname === '/healthz') return sendJson(res, 200, { ok: true });
  if (url.pathname !== '/pairing') { res.writeHead(404); return res.end('not found'); }
  if (!isAllowed(req)) return sendJson(res, 403, { ok: false, error: 'Origin is not allowed.' });
  res.setHeader('Access-Control-Allow-Origin', req.headers.origin);
  res.setHeader('Vary', 'Origin');
  if (req.method === 'OPTIONS') {
    res.writeHead(204, { 'Access-Control-Allow-Methods': 'GET, OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type', 'Access-Control-Max-Age': '600' });
    return res.end();
  }
  if (req.method !== 'GET') { res.writeHead(405, { Allow: 'GET, OPTIONS' }); return res.end(); }
  const session = url.searchParams.get('session') || '';
  if (!/^[a-f0-9-]{32,36}$/i.test(session)) return sendJson(res, 400, { ok: false, error: 'Invalid controller session.' });
  const room = getRoom(session);
  if (!room) return sendJson(res, 503, { ok: false, error: 'The controller relay is busy. Try again shortly.' });
  const phoneUrl = new URL('/phone/', gameUrl);
  phoneUrl.searchParams.set('r', relayUrl);
  phoneUrl.searchParams.set('session', session);
  phoneUrl.searchParams.set('k', room.key);
  try {
    const qr = await QRCode.toDataURL(phoneUrl.href, { margin: 1, width: 640, errorCorrectionLevel: 'M', color: { dark: '#0b0e14', light: '#ffffff' } });
    return sendJson(res, 200, { ok: true, session, key: room.key, url: phoneUrl.href, qr, secure: true, selfSigned: false });
  } catch (error) {
    return sendJson(res, 500, { ok: false, error: `Could not create the pairing code: ${error.message}` });
  }
});

const io = new Server(app, {
  path: '/io',
  serveClient: true,
  transports: ['websocket', 'polling'],
  cors: { origin: [...allowedOrigins], methods: ['GET', 'POST'] },
  allowRequest: (req, callback) => callback(null, isAllowed(req)),
});

io.on('connection', (socket) => {
  socket.on('register', (role, info = {}) => {
    if (!info || typeof info !== 'object') return;
    const session = typeof info.session === 'string' ? info.session : '';
    const room = rooms.get(session);
    if (!room || room.key !== info.key || room.expiresAt < Date.now()) {
      socket.emit('slot-denied', { reason: 'code' });
      return;
    }
    room.expiresAt = Date.now() + ROOM_TTL;
    if (role === 'game') {
      room.games.add(socket);
      socket.data.role = 'game';
    } else if (role === 'controller') {
      if (room.controller && room.controller !== socket) {
        room.controller.data.role = null;
        room.controller.emit('slot-denied', { reason: 'replaced' });
      }
      room.controller = socket;
      socket.data.role = 'controller';
      socket.emit('slot', { slot: 0 });
    } else return;
    socket.data.room = room;
    room.sockets.add(socket);
    presence(room);
  });

  const toGames = (event) => socket.on(event, (value) => {
    const room = socket.data.room;
    if (socket.data.role === 'controller' && room) for (const game of room.games) game.emit(event, value);
  });
  const toController = (event) => socket.on(event, (value) => {
    const room = socket.data.room;
    if (socket.data.role === 'game' && room?.controller) room.controller.emit(event, value);
  });
  toGames('pad'); toGames('command'); toGames('pong-probe');
  toController('feedback'); toController('ping-probe');

  socket.on('disconnect', () => {
    const room = socket.data.room;
    if (!room) return;
    room.sockets.delete(socket);
    room.games.delete(socket);
    if (room.controller === socket) room.controller = null;
    presence(room);
  });
});

app.listen(port, '0.0.0.0', () => console.log(`Phone relay listening on ${port}; game origin ${[...allowedOrigins].join(', ')}`));
