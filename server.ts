import express from 'express';
import http from 'http';
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { WebSocketServer, WebSocket } from 'ws';
import { createServer as createViteServer } from 'vite';

type TrackId = 'solaris' | 'shinjuku' | 'nordic' | 'arena';
type WeatherId = 'clear' | 'dusk' | 'rain' | 'snow';
type CarId = 'valkyrie' | 'monza' | 'kuroha' | 'apexx';
type PlatformKind = 'PC' | 'Mobile';
type RoomMode = 'race' | 'battle' | 'team_battle';
type TeamId = 'red' | 'blue' | 'ffa';
type WeaponKind = 'gun' | 'rocket' | 'ram';

interface StoredLeaderboardEntry {
  id: string;
  driverName: string;
  carId: CarId;
  trackId: TrackId;
  weatherId: WeatherId;
  bestLapMs: number;
  totalTimeMs: number;
  platform: PlatformKind;
  tournamentId?: string;
  recordedAt: number;
}

interface StoreData {
  profiles: Record<string, Record<string, unknown>>;
  leaderboards: StoredLeaderboardEntry[];
}

interface RoomPlayer {
  id: string;
  ws: WebSocket;
  name: string;
  carId: CarId;
  color: string;
  platform: PlatformKind;
  ready: boolean;
  pingMs: number;
  team: TeamId;
  hp: number;
  kills: number;
  deaths: number;
  lastState?: Record<string, unknown>;
}

interface RaceRoom {
  id: string;
  teamCode: string;
  name: string;
  trackId: TrackId;
  weatherId: WeatherId;
  laps: number;
  mode: RoomMode;
  hostId: string;
  status: 'waiting' | 'racing';
  maxPlayers: number;
  redScore: number;
  blueScore: number;
  createdAt: number;
  players: Map<string, RoomPlayer>;
}

const VALID_TRACKS: TrackId[] = ['solaris', 'shinjuku', 'nordic', 'arena'];
const VALID_WEATHERS: WeatherId[] = ['clear', 'dusk', 'rain', 'snow'];
const VALID_CARS: CarId[] = ['valkyrie', 'monza', 'kuroha', 'apexx'];
const VALID_MODES: RoomMode[] = ['race', 'battle', 'team_battle'];
const VALID_WEAPONS: WeaponKind[] = ['gun', 'rocket', 'ram'];
const WEAPON_DAMAGE: Record<WeaponKind, number> = { gun: 14, rocket: 46, ram: 34 };

function normalizeTeamCode(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  return raw.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8);
}

function generateTeamCode(existing: Set<string>): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  for (let attempt = 0; attempt < 20; attempt++) {
    let code = 'DK';
    for (let i = 0; i < 4; i++) {
      code += chars[Math.floor(Math.random() * chars.length)];
    }
    if (!existing.has(code)) return code;
  }
  return `DK${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
}

function sanitizeRoomMode(raw: unknown): RoomMode {
  return VALID_MODES.includes(raw as RoomMode) ? (raw as RoomMode) : 'race';
}

function sanitizeTeam(raw: unknown): TeamId {
  if (raw === 'red' || raw === 'blue' || raw === 'ffa') return raw;
  return 'ffa';
}

function sanitizeWeapon(raw: unknown): WeaponKind {
  return VALID_WEAPONS.includes(raw as WeaponKind) ? (raw as WeaponKind) : 'gun';
}

const DATA_DIR = path.resolve(process.cwd(), 'data');
const DATA_FILE = path.join(DATA_DIR, 'apex_vortex_store.json');

function createSeedLeaderboards(): StoredLeaderboardEntry[] {
  const now = Date.now();
  return [
    { id: 'seed-1', driverName: 'K. Takahashi', carId: 'kuroha', trackId: 'solaris', weatherId: 'dusk', bestLapMs: 36840, totalTimeMs: 112140, platform: 'PC', tournamentId: 't-solaris-open', recordedAt: now - 3600000 * 5 },
    { id: 'seed-2', driverName: 'M. Bellini', carId: 'monza', trackId: 'solaris', weatherId: 'dusk', bestLapMs: 37410, totalTimeMs: 113880, platform: 'PC', tournamentId: 't-solaris-open', recordedAt: now - 3600000 * 9 },
    { id: 'seed-3', driverName: 'L. Moreau', carId: 'apexx', trackId: 'solaris', weatherId: 'clear', bestLapMs: 35620, totalTimeMs: 108910, platform: 'PC', recordedAt: now - 3600000 * 14 },
    { id: 'seed-4', driverName: 'H. Sato', carId: 'kuroha', trackId: 'solaris', weatherId: 'dusk', bestLapMs: 38290, totalTimeMs: 116420, platform: 'Mobile', tournamentId: 't-solaris-open', recordedAt: now - 3600000 * 3 },
    { id: 'seed-5', driverName: 'E. Lindqvist', carId: 'monza', trackId: 'shinjuku', weatherId: 'rain', bestLapMs: 44180, totalTimeMs: 134560, platform: 'PC', tournamentId: 't-shinjuku-wet', recordedAt: now - 3600000 * 4 },
    { id: 'seed-6', driverName: 'R. Alvarez', carId: 'apexx', trackId: 'shinjuku', weatherId: 'rain', bestLapMs: 43240, totalTimeMs: 131790, platform: 'PC', tournamentId: 't-shinjuku-wet', recordedAt: now - 3600000 * 8 },
    { id: 'seed-7', driverName: 'Y. Kim', carId: 'valkyrie', trackId: 'shinjuku', weatherId: 'rain', bestLapMs: 45910, totalTimeMs: 139650, platform: 'Mobile', tournamentId: 't-shinjuku-wet', recordedAt: now - 3600000 * 12 },
    { id: 'seed-8', driverName: 'N. Berg', carId: 'apexx', trackId: 'nordic', weatherId: 'snow', bestLapMs: 47220, totalTimeMs: 143580, platform: 'PC', tournamentId: 't-nordic-pro', recordedAt: now - 3600000 * 6 },
    { id: 'seed-9', driverName: 'A. Mercer', carId: 'monza', trackId: 'nordic', weatherId: 'snow', bestLapMs: 48650, totalTimeMs: 147920, platform: 'Mobile', tournamentId: 't-nordic-pro', recordedAt: now - 3600000 * 10 },
    { id: 'seed-10', driverName: 'D. Kowalski', carId: 'valkyrie', trackId: 'nordic', weatherId: 'dusk', bestLapMs: 42810, totalTimeMs: 130440, platform: 'PC', recordedAt: now - 3600000 * 16 },
  ];
}

function loadStore(): StoreData {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    if (fs.existsSync(DATA_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(DATA_FILE, 'utf-8')) as Partial<StoreData>;
      return {
        profiles: parsed.profiles && typeof parsed.profiles === 'object' ? parsed.profiles : {},
        leaderboards: Array.isArray(parsed.leaderboards) ? parsed.leaderboards : createSeedLeaderboards(),
      };
    }
  } catch (err) {
    console.warn('Could not load persisted store, initializing fresh:', err);
  }
  const fresh: StoreData = { profiles: {}, leaderboards: createSeedLeaderboards() };
  saveStore(fresh);
  return fresh;
}

function saveStore(store: StoreData) {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    fs.writeFileSync(DATA_FILE, JSON.stringify(store, null, 2), 'utf-8');
  } catch (err) {
    console.warn('Failed to persist store:', err);
  }
}

function sanitizeSaveCode(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const cleaned = raw.trim().toUpperCase();
  if (!/^APX-[A-Z0-9]{4}-[A-Z0-9]{4}$/.test(cleaned)) return null;
  return cleaned;
}

function sanitizeName(raw: unknown): string {
  if (typeof raw !== 'string') return 'Driver';
  const cleaned = raw.replace(/[^\w\s.\-]/g, '').trim().slice(0, 20);
  return cleaned || 'Driver';
}

function sanitizeTrack(raw: unknown): TrackId {
  return VALID_TRACKS.includes(raw as TrackId) ? (raw as TrackId) : 'solaris';
}

function sanitizeWeather(raw: unknown): WeatherId {
  return VALID_WEATHERS.includes(raw as WeatherId) ? (raw as WeatherId) : 'dusk';
}

function sanitizeCar(raw: unknown): CarId {
  return VALID_CARS.includes(raw as CarId) ? (raw as CarId) : 'valkyrie';
}

function sanitizePlatform(raw: unknown): PlatformKind {
  return raw === 'Mobile' ? 'Mobile' : 'PC';
}

function sanitizeColor(raw: unknown): string {
  if (typeof raw === 'string' && /^#[0-9a-fA-F]{6}$/.test(raw)) return raw;
  return '#d97706';
}

async function startServer() {
  const store = loadStore();
  const app = express();
  app.use((req, res, next) => {
    if (req.path.startsWith('/api')) {
      res.setHeader('Access-Control-Allow-Origin', '*');
      res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PUT,OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
      if (req.method === 'OPTIONS') {
        res.status(204).end();
        return;
      }
    }
    next();
  });
  app.use(express.json({ limit: '256kb' }));

  const server = http.createServer(app);
  const wss = new WebSocketServer({ noServer: true });
  server.on('upgrade', (req, socket, head) => {
    const pathname = (req.url || '').split('?')[0];
    if (pathname === '/ws') {
      wss.handleUpgrade(req, socket, head, (ws) => {
        wss.emit('connection', ws, req);
      });
    }
  });
  const rooms = new Map<string, RaceRoom>();
  const socketMeta = new Map<WebSocket, { clientId: string; roomId: string | null }>();

  function getRoomSummary(room: RaceRoom) {
    return {
      id: room.id,
      teamCode: room.teamCode,
      name: room.name,
      trackId: room.trackId,
      weatherId: room.weatherId,
      laps: room.laps,
      mode: room.mode,
      status: room.status,
      playerCount: room.players.size,
      maxPlayers: room.maxPlayers,
      redScore: room.redScore,
      blueScore: room.blueScore,
    };
  }

  function getRoomFullState(room: RaceRoom) {
    return {
      ...getRoomSummary(room),
      hostId: room.hostId,
      players: Array.from(room.players.values()).map((p) => ({
        id: p.id,
        name: p.name,
        carId: p.carId,
        color: p.color,
        platform: p.platform,
        ready: p.ready,
        pingMs: p.pingMs,
        isHost: p.id === room.hostId,
        team: p.team,
        hp: p.hp,
        kills: p.kills,
        deaths: p.deaths,
      })),
    };
  }

  function findRoomByIdOrCode(raw: unknown): RaceRoom | undefined {
    const queryRaw = String(raw || '').trim().toUpperCase();
    if (!queryRaw) return undefined;
    const direct = rooms.get(queryRaw);
    if (direct) return direct;
    const code = normalizeTeamCode(queryRaw);
    for (const r of rooms.values()) {
      if (r.teamCode === code || normalizeTeamCode(r.id) === code) return r;
    }
    return undefined;
  }

  function assignBalancedTeam(room: RaceRoom): TeamId {
    if (room.mode !== 'team_battle') return 'ffa';
    let redCount = 0;
    let blueCount = 0;
    for (const p of room.players.values()) {
      if (p.team === 'red') redCount++;
      else if (p.team === 'blue') blueCount++;
    }
    return redCount <= blueCount ? 'red' : 'blue';
  }

  function sendJson(ws: WebSocket, payload: Record<string, unknown>) {
    if (ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(payload));
    }
  }

  function broadcastRoom(room: RaceRoom, payload: Record<string, unknown>, excludeClientId?: string) {
    const raw = JSON.stringify(payload);
    for (const player of room.players.values()) {
      if (excludeClientId && player.id === excludeClientId) continue;
      if (player.ws.readyState === WebSocket.OPEN) {
        player.ws.send(raw);
      }
    }
  }

  function broadcastLobbyDirectory() {
    const list = Array.from(rooms.values()).map(getRoomSummary);
    const payload = JSON.stringify({
      type: 'lobby:update',
      onlineCount: wss.clients.size,
      rooms: list,
    });
    for (const client of wss.clients) {
      if (client.readyState === WebSocket.OPEN) {
        client.send(payload);
      }
    }
  }

  function leaveCurrentRoom(ws: WebSocket) {
    const meta = socketMeta.get(ws);
    if (!meta || !meta.roomId) return;
    const room = rooms.get(meta.roomId);
    meta.roomId = null;
    if (!room) return;
    room.players.delete(meta.clientId);
    if (room.players.size === 0) {
      rooms.delete(room.id);
    } else {
      if (room.hostId === meta.clientId) {
        const nextHost = room.players.values().next().value as RoomPlayer | undefined;
        if (nextHost) room.hostId = nextHost.id;
      }
      broadcastRoom(room, { type: 'room:state', room: getRoomFullState(room) });
      broadcastRoom(room, { type: 'player:left', id: meta.clientId });
    }
    broadcastLobbyDirectory();
  }

  function joinRoom(
    ws: WebSocket,
    room: RaceRoom,
    playerInfo: { name: string; carId: CarId; color: string; platform: PlatformKind }
  ) {
    leaveCurrentRoom(ws);
    const meta = socketMeta.get(ws);
    if (!meta) return;
    if (room.players.size >= room.maxPlayers) {
      sendJson(ws, { type: 'error', message: 'Room is full.' });
      return;
    }
    const player: RoomPlayer = {
      id: meta.clientId,
      ws,
      name: playerInfo.name,
      carId: playerInfo.carId,
      color: playerInfo.color,
      platform: playerInfo.platform,
      ready: room.players.size === 0,
      pingMs: 18,
      team: assignBalancedTeam(room),
      hp: 100,
      kills: 0,
      deaths: 0,
    };
    room.players.set(meta.clientId, player);
    meta.roomId = room.id;
    sendJson(ws, { type: 'room:joined', room: getRoomFullState(room), selfId: meta.clientId });
    broadcastRoom(room, { type: 'room:state', room: getRoomFullState(room) }, meta.clientId);
    broadcastLobbyDirectory();
  }

  wss.on('connection', (ws) => {
    const clientId = crypto.randomUUID().slice(0, 8);
    socketMeta.set(ws, { clientId, roomId: null });

    sendJson(ws, {
      type: 'connected',
      clientId,
      onlineCount: wss.clients.size,
      rooms: Array.from(rooms.values()).map(getRoomSummary),
    });
    broadcastLobbyDirectory();

    ws.on('message', (data) => {
      let msg: Record<string, unknown>;
      try {
        msg = JSON.parse(String(data)) as Record<string, unknown>;
      } catch {
        return;
      }
      const meta = socketMeta.get(ws);
      if (!meta) return;
      const type = String(msg.type || '');

      if (type === 'ping') {
        const room = meta.roomId ? rooms.get(meta.roomId) : undefined;
        const p = room?.players.get(meta.clientId);
        if (p && typeof msg.rtt === 'number') {
          p.pingMs = Math.max(4, Math.min(999, Math.round(msg.rtt)));
        }
        sendJson(ws, { type: 'pong', ts: msg.ts });
        return;
      }

      if (type === 'room:list') {
        sendJson(ws, {
          type: 'lobby:update',
          onlineCount: wss.clients.size,
          rooms: Array.from(rooms.values()).map(getRoomSummary),
        });
        return;
      }

      if (type === 'room:create') {
        const existingCodes = new Set(Array.from(rooms.values()).map((r) => r.teamCode));
        const teamCode = generateTeamCode(existingCodes);
        const id = `RM-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
        const mode = sanitizeRoomMode(msg.mode);
        const room: RaceRoom = {
          id,
          teamCode,
          name: sanitizeName(msg.roomName || `${sanitizeName(msg.name)}'s ${mode === 'race' ? 'Lobby' : 'Squad'}`),
          trackId: sanitizeTrack(msg.trackId),
          weatherId: sanitizeWeather(msg.weatherId),
          laps: Math.max(1, Math.min(5, Number(msg.laps) || 3)),
          mode,
          hostId: meta.clientId,
          status: 'waiting',
          maxPlayers: 6,
          redScore: 0,
          blueScore: 0,
          createdAt: Date.now(),
          players: new Map(),
        };
        rooms.set(id, room);
        joinRoom(ws, room, {
          name: sanitizeName(msg.name),
          carId: sanitizeCar(msg.carId),
          color: sanitizeColor(msg.color),
          platform: sanitizePlatform(msg.platform),
        });
        return;
      }

      if (type === 'room:join') {
        const room = findRoomByIdOrCode(msg.roomId || msg.teamCode);
        if (!room) {
          sendJson(ws, { type: 'error', message: 'Team code / room not found. Check the code and try again.' });
          return;
        }
        joinRoom(ws, room, {
          name: sanitizeName(msg.name),
          carId: sanitizeCar(msg.carId),
          color: sanitizeColor(msg.color),
          platform: sanitizePlatform(msg.platform),
        });
        return;
      }

      if (type === 'queue:quick') {
        const preferredTrack = msg.trackId ? sanitizeTrack(msg.trackId) : null;
        const preferredMode = msg.mode ? sanitizeRoomMode(msg.mode) : 'race';
        let match: RaceRoom | undefined;
        for (const r of rooms.values()) {
          if (r.status === 'waiting' && r.players.size < r.maxPlayers && r.mode === preferredMode) {
            if (!preferredTrack || r.trackId === preferredTrack) {
              match = r;
              break;
            }
          }
        }
        if (!match) {
          const existingCodes = new Set(Array.from(rooms.values()).map((r) => r.teamCode));
          const teamCode = generateTeamCode(existingCodes);
          const id = `QM-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
          match = {
            id,
            teamCode,
            name: preferredMode === 'race' ? 'Quick Match Grid' : 'Quick Battle Arena',
            trackId: preferredTrack || 'solaris',
            weatherId: sanitizeWeather(msg.weatherId || 'dusk'),
            laps: Math.max(1, Math.min(5, Number(msg.laps) || 3)),
            mode: preferredMode,
            hostId: meta.clientId,
            status: 'waiting',
            maxPlayers: 6,
            redScore: 0,
            blueScore: 0,
            createdAt: Date.now(),
            players: new Map(),
          };
          rooms.set(id, match);
        }
        joinRoom(ws, match, {
          name: sanitizeName(msg.name),
          carId: sanitizeCar(msg.carId),
          color: sanitizeColor(msg.color),
          platform: sanitizePlatform(msg.platform),
        });
        return;
      }

      if (type === 'room:leave') {
        leaveCurrentRoom(ws);
        return;
      }

      if (type === 'room:ready') {
        const room = meta.roomId ? rooms.get(meta.roomId) : undefined;
        if (!room) return;
        const player = room.players.get(meta.clientId);
        if (!player) return;
        player.ready = Boolean(msg.ready);
        broadcastRoom(room, { type: 'room:state', room: getRoomFullState(room) });
        return;
      }

      if (type === 'room:team') {
        const room = meta.roomId ? rooms.get(meta.roomId) : undefined;
        if (!room || room.mode !== 'team_battle') return;
        const player = room.players.get(meta.clientId);
        if (!player) return;
        const nextTeam = sanitizeTeam(msg.team);
        if (nextTeam === 'red' || nextTeam === 'blue') {
          player.team = nextTeam;
          broadcastRoom(room, { type: 'room:state', room: getRoomFullState(room) });
        }
        return;
      }

      if (type === 'room:update') {
        const room = meta.roomId ? rooms.get(meta.roomId) : undefined;
        if (!room || room.hostId !== meta.clientId || room.status !== 'waiting') return;
        if (msg.trackId) room.trackId = sanitizeTrack(msg.trackId);
        if (msg.weatherId) room.weatherId = sanitizeWeather(msg.weatherId);
        if (msg.laps) room.laps = Math.max(1, Math.min(5, Number(msg.laps) || 3));
        if (msg.mode) {
          room.mode = sanitizeRoomMode(msg.mode);
          for (const p of room.players.values()) {
            p.team = room.mode === 'team_battle' ? (p.team === 'red' || p.team === 'blue' ? p.team : assignBalancedTeam(room)) : 'ffa';
          }
        }
        broadcastRoom(room, { type: 'room:state', room: getRoomFullState(room) });
        broadcastLobbyDirectory();
        return;
      }

      if (type === 'room:start') {
        const room = meta.roomId ? rooms.get(meta.roomId) : undefined;
        if (!room || room.hostId !== meta.clientId) return;
        room.status = 'racing';
        room.redScore = 0;
        room.blueScore = 0;
        for (const p of room.players.values()) {
          p.hp = 100;
          p.kills = 0;
          p.deaths = 0;
        }
        broadcastRoom(room, {
          type: 'race:start',
          room: getRoomFullState(room),
          startedAt: Date.now(),
        });
        broadcastLobbyDirectory();
        return;
      }

      if (type === 'player:state') {
        const room = meta.roomId ? rooms.get(meta.roomId) : undefined;
        if (!room) return;
        const player = room.players.get(meta.clientId);
        if (!player) return;
        const packet = {
          id: meta.clientId,
          name: player.name,
          carId: player.carId,
          color: player.color,
          x: Number(msg.x) || 0,
          y: Number(msg.y) || 0,
          z: Number(msg.z) || 0,
          heading: Number(msg.heading) || 0,
          speed: Number(msg.speed) || 0,
          steer: Number(msg.steer) || 0,
          braking: Boolean(msg.braking),
          nitro: Boolean(msg.nitro),
          lap: Number(msg.lap) || 1,
          progress: Number(msg.progress) || 0,
          finished: Boolean(msg.finished),
          finishTimeMs: Number(msg.finishTimeMs) || 0,
          team: player.team,
          hp: player.hp,
          kills: player.kills,
          ts: Date.now(),
        };
        player.lastState = packet;
        broadcastRoom(room, { type: 'player:state', state: packet }, meta.clientId);
        return;
      }

      if (type === 'combat:fire') {
        const room = meta.roomId ? rooms.get(meta.roomId) : undefined;
        if (!room) return;
        const player = room.players.get(meta.clientId);
        if (!player) return;
        const weapon = sanitizeWeapon(msg.weapon);
        broadcastRoom(
          room,
          {
            type: 'combat:fire',
            packet: {
              senderId: meta.clientId,
              senderName: player.name,
              weapon,
              x: Number(msg.x) || 0,
              y: Number(msg.y) || 0,
              z: Number(msg.z) || 0,
              heading: Number(msg.heading) || 0,
              vx: Number(msg.vx) || 0,
              vz: Number(msg.vz) || 0,
              team: player.team,
            },
          },
          meta.clientId
        );
        return;
      }

      if (type === 'combat:hit') {
        const room = meta.roomId ? rooms.get(meta.roomId) : undefined;
        if (!room) return;
        const attacker = room.players.get(meta.clientId);
        const targetId = String(msg.targetId || '');
        const target = room.players.get(targetId);
        if (!attacker || !target || attacker.id === target.id) return;
        if (room.mode === 'team_battle' && attacker.team !== 'ffa' && attacker.team === target.team) {
          return;
        }
        const weapon = sanitizeWeapon(msg.weapon);
        const damage = WEAPON_DAMAGE[weapon];
        if (target.hp <= 0) return;
        target.hp = Math.max(0, target.hp - damage);
        const ko = target.hp === 0;
        if (ko) {
          attacker.kills += 1;
          target.deaths += 1;
          if (attacker.team === 'red') room.redScore += 1;
          else if (attacker.team === 'blue') room.blueScore += 1;
        }
        broadcastRoom(room, {
          type: 'combat:hit',
          result: {
            attackerId: attacker.id,
            attackerName: attacker.name,
            targetId: target.id,
            targetName: target.name,
            weapon,
            damage,
            targetHp: target.hp,
            ko,
            redScore: room.redScore,
            blueScore: room.blueScore,
            attackerTeam: attacker.team,
          },
        });
        if (ko) {
          setTimeout(() => {
            if (room.players.has(target.id)) {
              target.hp = 100;
              broadcastRoom(room, { type: 'combat:respawn', playerId: target.id });
            }
          }, 2600);
        }
        return;
      }

      if (type === 'room:reset') {
        const room = meta.roomId ? rooms.get(meta.roomId) : undefined;
        if (!room || room.hostId !== meta.clientId) return;
        room.status = 'waiting';
        room.redScore = 0;
        room.blueScore = 0;
        for (const p of room.players.values()) {
          p.ready = p.id === room.hostId;
          p.hp = 100;
          p.kills = 0;
          p.deaths = 0;
        }
        broadcastRoom(room, { type: 'room:state', room: getRoomFullState(room) });
        broadcastLobbyDirectory();
      }
    });

    ws.on('close', () => {
      leaveCurrentRoom(ws);
      socketMeta.delete(ws);
      broadcastLobbyDirectory();
    });
  });

  // REST API: Health
  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, online: wss.clients.size, rooms: rooms.size });
  });

  // REST API: Cloud Profile Save / Load
  app.get('/api/profile/:code', (req, res) => {
    const code = sanitizeSaveCode(req.params.code);
    if (!code) {
      res.status(400).json({ error: 'Invalid save code format (expected APX-XXXX-XXXX).' });
      return;
    }
    const profile = store.profiles[code];
    if (!profile) {
      res.status(404).json({ error: 'No cloud save found for that code.' });
      return;
    }
    res.json({ profile });
  });

  app.put('/api/profile/:code', (req, res) => {
    const code = sanitizeSaveCode(req.params.code);
    if (!code) {
      res.status(400).json({ error: 'Invalid save code format.' });
      return;
    }
    const body = req.body as Record<string, unknown>;
    if (!body || typeof body !== 'object') {
      res.status(400).json({ error: 'Invalid profile payload.' });
      return;
    }
    const safeProfile = {
      ...body,
      saveCode: code,
      driverName: sanitizeName(body.driverName),
      platform: sanitizePlatform(body.platform),
      credits: Math.max(0, Math.min(9999999, Math.round(Number(body.credits) || 0))),
      xp: Math.max(0, Math.min(9999999, Math.round(Number(body.xp) || 0))),
      level: Math.max(1, Math.min(100, Math.round(Number(body.level) || 1))),
      updatedAt: Date.now(),
    };
    store.profiles[code] = safeProfile;
    saveStore(store);
    res.json({ ok: true, profile: safeProfile });
  });

  // REST API: Leaderboards & Tournaments
  app.get('/api/leaderboards', (req, res) => {
    const trackId = req.query.trackId ? String(req.query.trackId) : '';
    const weatherId = req.query.weatherId ? String(req.query.weatherId) : '';
    const tournamentId = req.query.tournamentId ? String(req.query.tournamentId) : '';
    let entries = [...store.leaderboards];
    if (tournamentId) {
      entries = entries.filter((e) => e.tournamentId === tournamentId);
    } else {
      if (trackId && VALID_TRACKS.includes(trackId as TrackId)) {
        entries = entries.filter((e) => e.trackId === trackId);
      }
      if (weatherId && VALID_WEATHERS.includes(weatherId as WeatherId)) {
        entries = entries.filter((e) => e.weatherId === weatherId);
      }
    }
    entries.sort((a, b) => a.bestLapMs - b.bestLapMs);
    res.json({ entries: entries.slice(0, 25) });
  });

  app.post('/api/leaderboards', (req, res) => {
    const body = req.body as Record<string, unknown>;
    const bestLapMs = Math.round(Number(body.bestLapMs));
    const totalTimeMs = Math.round(Number(body.totalTimeMs));
    if (!Number.isFinite(bestLapMs) || bestLapMs < 12000 || bestLapMs > 600000) {
      res.status(400).json({ error: 'Lap time out of valid range.' });
      return;
    }
    const entry: StoredLeaderboardEntry = {
      id: crypto.randomUUID().slice(0, 12),
      driverName: sanitizeName(body.driverName),
      carId: sanitizeCar(body.carId),
      trackId: sanitizeTrack(body.trackId),
      weatherId: sanitizeWeather(body.weatherId),
      bestLapMs,
      totalTimeMs: Number.isFinite(totalTimeMs) && totalTimeMs >= bestLapMs ? totalTimeMs : bestLapMs,
      platform: sanitizePlatform(body.platform),
      tournamentId: typeof body.tournamentId === 'string' ? body.tournamentId.slice(0, 40) : undefined,
      recordedAt: Date.now(),
    };
    store.leaderboards.push(entry);
    if (store.leaderboards.length > 300) {
      store.leaderboards.sort((a, b) => a.bestLapMs - b.bestLapMs);
      store.leaderboards = store.leaderboards.slice(0, 300);
    }
    saveStore(store);
    res.status(201).json({ entry });
  });

  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
        ws: { server, path: '/vite-hmr' },
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const PORT = Number(process.env.PORT) || 3000;
  server.listen(PORT, '0.0.0.0', () => {
    console.log(`Apex Vortex server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Server failed to start:', err);
  process.exit(1);
});
