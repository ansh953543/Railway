import http from 'http';
import path from 'path';
import fs from 'fs';
import express from 'express';
import { WebSocketServer, WebSocket } from 'ws';
import { createServer as createViteServer } from 'vite';

interface RoomPlayer {
  id: string;
  name: string;
  role: string;
  stationId: string;
  trainId: string;
  lastSeen: number;
  ws: WebSocket;
}

interface RoomState {
  id: string;
  players: Map<string, RoomPlayer>;
  recentChat: Array<{
    id: string;
    senderName: string;
    senderRole: string;
    channel: string;
    text: string;
    timestampSimMin: number;
    timestampReal: number;
    isRemote: boolean;
  }>;
  signalOverrides: Record<string, 'auto' | 'hold_red' | 'force_green'>;
  weather: 'clear' | 'rain' | 'fog' | 'storm';
  globalHold: boolean;
}

const rooms = new Map<string, RoomState>();

function getOrCreateRoom(roomId: string): RoomState {
  const safeId = roomId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 24) || 'IR-MAIN';
  let room = rooms.get(safeId);
  if (!room) {
    room = {
      id: safeId,
      players: new Map(),
      recentChat: [],
      signalOverrides: {},
      weather: 'clear',
      globalHold: false,
    };
    rooms.set(safeId, room);
  }
  return room;
}

function publicPlayers(room: RoomState) {
  return Array.from(room.players.values()).map(({ ws: _ws, ...p }) => p);
}

function broadcast(room: RoomState, payload: unknown, exclude?: WebSocket) {
  const raw = JSON.stringify(payload);
  for (const p of room.players.values()) {
    if (p.ws !== exclude && p.ws.readyState === WebSocket.OPEN) {
      p.ws.send(raw);
    }
  }
}

async function startServer() {
  const app = express();
  const server = http.createServer(app);
  const wss = new WebSocketServer({ server, path: '/ws' });

  app.use(express.json());

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      rooms: Array.from(rooms.values()).map((r) => ({
        id: r.id,
        players: r.players.size,
      })),
    });
  });

  wss.on('connection', (ws) => {
    let activeRoom: RoomState | null = null;
    let playerId = `pl-${Math.random().toString(36).slice(2, 9)}`;

    ws.on('message', (data) => {
      try {
        const msg = JSON.parse(String(data));
        if (msg.type === 'join') {
          if (activeRoom) {
            activeRoom.players.delete(playerId);
            broadcast(activeRoom, { type: 'players', players: publicPlayers(activeRoom) });
          }
          activeRoom = getOrCreateRoom(String(msg.roomId || 'IR-MAIN'));
          const player: RoomPlayer = {
            id: playerId,
            name: String(msg.player?.name || 'Rail Crew').slice(0, 28),
            role: String(msg.player?.role || 'loco_pilot'),
            stationId: String(msg.player?.stationId || 'ndls'),
            trainId: String(msg.player?.trainId || 't-12951'),
            lastSeen: Date.now(),
            ws,
          };
          activeRoom.players.set(playerId, player);

          ws.send(
            JSON.stringify({
              type: 'welcome',
              selfId: playerId,
              roomId: activeRoom.id,
              players: publicPlayers(activeRoom),
              recentChat: activeRoom.recentChat.slice(-20),
              signalOverrides: activeRoom.signalOverrides,
              weather: activeRoom.weather,
              globalHold: activeRoom.globalHold,
            })
          );
          broadcast(activeRoom, { type: 'players', players: publicPlayers(activeRoom) }, ws);
          return;
        }

        if (!activeRoom) return;
        const self = activeRoom.players.get(playerId);
        if (!self) return;
        self.lastSeen = Date.now();

        switch (msg.type) {
          case 'presence':
            if (msg.player?.role) self.role = String(msg.player.role);
            if (msg.player?.stationId) self.stationId = String(msg.player.stationId);
            if (msg.player?.trainId) self.trainId = String(msg.player.trainId);
            broadcast(activeRoom, { type: 'players', players: publicPlayers(activeRoom) });
            break;

          case 'chat': {
            const text = String(msg.text || '').trim().slice(0, 240);
            if (!text) break;
            const chatMsg = {
              id: `rm-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
              senderName: self.name,
              senderRole: self.role,
              channel: String(msg.channel || 'CORRIDOR'),
              text,
              timestampSimMin: typeof msg.timestampSimMin === 'number' ? msg.timestampSimMin : 510,
              timestampReal: Date.now(),
              isRemote: true,
            };
            activeRoom.recentChat.push(chatMsg);
            if (activeRoom.recentChat.length > 40) activeRoom.recentChat.shift();
            broadcast(activeRoom, { type: 'chat', message: chatMsg }, ws);
            break;
          }

          case 'signal_override':
            activeRoom.signalOverrides[String(msg.signalId)] = msg.override;
            broadcast(
              activeRoom,
              {
                type: 'signal_override',
                signalId: msg.signalId,
                override: msg.override,
                actor: self.name,
              },
              ws
            );
            break;

          case 'platform_assign':
            broadcast(
              activeRoom,
              {
                type: 'platform_assign',
                trainId: msg.trainId,
                stationId: msg.stationId,
                platformNumber: msg.platformNumber,
                actor: self.name,
              },
              ws
            );
            break;

          case 'announcement':
            broadcast(
              activeRoom,
              {
                type: 'announcement',
                event: {
                  id: `ann-net-${Date.now()}`,
                  stationId: msg.stationId,
                  stationCode: String(msg.stationId || 'NDLS').toUpperCase(),
                  text: String(msg.text || '').slice(0, 200),
                  timestampReal: Date.now(),
                },
                actor: self.name,
              },
              ws
            );
            break;

          case 'train_control':
            broadcast(
              activeRoom,
              {
                type: 'train_control',
                trainId: msg.trainId,
                patch: {
                  throttleNotch: msg.throttleNotch,
                  brakePercent: msg.brakePercent,
                  emergencyBrake: msg.emergencyBrake,
                  guardReady: msg.guardReady,
                  heldByControl: msg.heldByControl,
                },
                actor: self.name,
              },
              ws
            );
            break;

          case 'train_sync':
            broadcast(
              activeRoom,
              {
                type: 'train_sync',
                trainId: msg.trainId,
                patch: {
                  z: msg.z,
                  speedMps: msg.speedMps,
                  throttleNotch: msg.throttleNotch,
                  brakePercent: msg.brakePercent,
                  doorsOpen: msg.doorsOpen,
                  pantographUp: msg.pantographUp,
                  trackLine: msg.trackLine,
                },
                actor: self.name,
              },
              ws
            );
            break;

          case 'weather':
            activeRoom.weather = msg.weather;
            broadcast(activeRoom, { type: 'weather', weather: msg.weather, actor: self.name }, ws);
            break;

          case 'global_hold':
            activeRoom.globalHold = Boolean(msg.hold);
            broadcast(
              activeRoom,
              { type: 'global_hold', hold: activeRoom.globalHold, actor: self.name },
              ws
            );
            break;
        }
      } catch {
        // Ignore malformed packets safely
      }
    });

    ws.on('close', () => {
      if (activeRoom) {
        activeRoom.players.delete(playerId);
        broadcast(activeRoom, { type: 'players', players: publicPlayers(activeRoom) });
        if (activeRoom.players.size === 0) {
          rooms.delete(activeRoom.id);
        }
      }
    });
  });

  const isProd = process.env.NODE_ENV === 'production' && fs.existsSync(path.resolve('dist/index.html'));
  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(path.resolve('dist')));
    app.get('*', (_req, res) => {
      res.sendFile(path.resolve('dist/index.html'));
    });
  }

  const port = Number(process.env.PORT || 3000);
  server.listen(port, '0.0.0.0', () => {
    console.log(`Bharat Rail 3D server listening on http://localhost:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
