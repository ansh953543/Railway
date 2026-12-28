import http from 'http';
import path from 'path';
import fs from 'fs';
import express from 'express';
import { WebSocketServer, WebSocket } from 'ws';
import { createServer as createViteServer } from 'vite';
import { RailwaySimulation } from './src/simulation/RailwaySimulation';
import { LOCO_SPECS } from './src/simulation/worldNetwork';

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
  simulation: RailwaySimulation;
  lastTick: number;
  lastSnapshot: number;
}

const rooms = new Map<string, RoomState>();

function getOrCreateRoom(roomId: string): RoomState {
  const safeId = roomId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 24) || 'IR-MAIN';
  let room = rooms.get(safeId);
  if (!room) {
    const simulation = new RailwaySimulation();
    // The server owns AI movement. A train becomes player-driven only when a
    // connected Loco Pilot is assigned to it.
    simulation.trains.forEach((train) => {
      train.isPlayerControlled = false;
    });
    room = {
      id: safeId,
      players: new Map(),
      recentChat: [],
      signalOverrides: {},
      weather: 'clear',
      globalHold: false,
      simulation,
      lastTick: Date.now(),
      lastSnapshot: 0,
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

function releaseLocoControl(room: RoomState, trainId: string, exceptPlayerId?: string) {
  const stillAssigned = Array.from(room.players.values()).some(
    (player) => player.id !== exceptPlayerId && player.role === 'loco_pilot' && player.trainId === trainId
  );
  if (!stillAssigned) {
    const train = room.simulation.trains.find((item) => item.id === trainId);
    if (train) train.isPlayerControlled = false;
  }
}

function assignLocoControl(room: RoomState, player: RoomPlayer) {
  if (player.role !== 'loco_pilot') return;
  const train = room.simulation.trains.find((item) => item.id === player.trainId);
  if (train) train.isPlayerControlled = true;
}

const simulationTicker = setInterval(() => {
  const now = Date.now();
  for (const room of rooms.values()) {
    const dt = Math.min(Math.max((now - room.lastTick) / 1000, 0), 0.08);
    room.lastTick = now;
    if (dt > 0) room.simulation.step(dt);

    // A single authoritative snapshot stream keeps all players in the room on
    // the same train positions, signal states, timetable and career records.
    if (room.players.size > 0 && now - room.lastSnapshot >= 100) {
      room.lastSnapshot = now;
      broadcast(room, {
        type: 'snapshot',
        snapshot: room.simulation.getSnapshot(),
        serverTime: now,
      });
    }
  }
}, 50);
simulationTicker.unref?.();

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
          assignLocoControl(activeRoom, player);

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
              snapshot: activeRoom.simulation.getSnapshot(),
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
          case 'presence': {
            const previousRole = self.role;
            const previousTrainId = self.trainId;
            if (msg.player?.role) self.role = String(msg.player.role);
            if (msg.player?.stationId) self.stationId = String(msg.player.stationId);
            if (msg.player?.trainId) self.trainId = String(msg.player.trainId);

            if (previousRole === 'loco_pilot' && (self.role !== 'loco_pilot' || previousTrainId !== self.trainId)) {
              releaseLocoControl(activeRoom, previousTrainId, self.id);
            }
            if (self.role === 'loco_pilot') assignLocoControl(activeRoom, self);
            broadcast(activeRoom, { type: 'players', players: publicPlayers(activeRoom) });
            break;
          }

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

          case 'signal_override': {
            const signalId = String(msg.signalId || '');
            const override = msg.override;
            if (!['auto', 'hold_red', 'force_green'].includes(override)) break;
            if (!activeRoom.simulation.setSignalOverride(signalId, override)) break;
            activeRoom.signalOverrides[signalId] = override;
            broadcast(
              activeRoom,
              { type: 'signal_override', signalId, override, actor: self.name },
              ws
            );
            break;
          }

          case 'platform_assign':
            activeRoom.simulation.assignPlatform(String(msg.trainId), String(msg.stationId), Number(msg.platformNumber));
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

          case 'announcement': {
            const stationId = String(msg.stationId || '');
            const text = String(msg.text || '').trim().slice(0, 200);
            if (!text) break;
            activeRoom.simulation.announceAtStation(stationId, text);
            const event = {
              id: `ann-net-${Date.now()}`,
              stationId,
              stationCode: stationId.toUpperCase(),
              text,
              timestampReal: Date.now(),
            };
            broadcast(activeRoom, { type: 'announcement', event, actor: self.name }, ws);
            break;
          }

          case 'train_control': {
            const trainId = String(msg.trainId || '');
            const train = activeRoom.simulation.trains.find((item) => item.id === trainId);
            if (!train) break;
            const patch: Record<string, unknown> = {};
            if (typeof msg.throttleNotch === 'number') {
              train.throttleNotch = Math.max(0, Math.min(8, Math.round(msg.throttleNotch)));
              patch.throttleNotch = train.throttleNotch;
              train.isPlayerControlled = true;
            }
            if (typeof msg.brakePercent === 'number') {
              train.brakePercent = Math.max(0, Math.min(100, msg.brakePercent));
              patch.brakePercent = train.brakePercent;
              train.isPlayerControlled = true;
            }
            if (typeof msg.emergencyBrake === 'boolean') {
              train.emergencyBrake = msg.emergencyBrake;
              patch.emergencyBrake = train.emergencyBrake;
              train.isPlayerControlled = true;
            }
            if (msg.reverser === 1 || msg.reverser === 0 || msg.reverser === -1) {
              train.reverser = msg.reverser;
              patch.reverser = train.reverser;
              train.isPlayerControlled = true;
            }
            for (const key of ['headlightOn', 'wipersOn', 'pantographUp', 'sanderOn', 'doorsOpen'] as const) {
              if (typeof msg[key] === 'boolean') {
                train[key] = msg[key];
                patch[key] = msg[key];
                if (key !== 'doorsOpen') train.isPlayerControlled = true;
              }
            }
            if (typeof msg.heldByControl === 'boolean') {
              train.heldByControl = msg.heldByControl;
              patch.heldByControl = train.heldByControl;
            }
            if (msg.guardReady === true) {
              if (!activeRoom.simulation.dispatchFromGuard(trainId)) break;
              patch.guardReady = true;
            }
            broadcast(activeRoom, { type: 'train_control', trainId, patch, actor: self.name }, ws);
            break;
          }

          case 'train_sync':
            // Client-authored positions are deliberately ignored. Train
            // movement is calculated by the room simulation on the server.
            break;

          case 'guard_checklist':
            activeRoom.simulation.updateGuardChecklist(String(msg.trainId), msg.patch || {});
            break;

          case 'tte_action':
            activeRoom.simulation.inspectPassenger(String(msg.passengerId), msg.action);
            break;

          case 'tte_enquiry':
            activeRoom.simulation.answerPassengerEnquiry(String(msg.passengerId));
            break;

          case 'loco_model': {
            const train = activeRoom.simulation.trains.find((item) => item.id === String(msg.trainId));
            const model = msg.model as keyof typeof LOCO_SPECS;
            if (train && Object.prototype.hasOwnProperty.call(LOCO_SPECS, model)) {
              train.locoModel = model;
              train.maxSpeedKmh = LOCO_SPECS[model].maxSpeedKmh;
              train.pantographUp = LOCO_SPECS[model].type !== 'Diesel';
              if (model === 'VB-200') {
                train.coachStyle = 'VANDE_BHARAT';
                train.isFreight = false;
              } else if (model === 'WAG-9') {
                train.coachStyle = 'FREIGHT';
                train.isFreight = true;
                train.doorsOpen = false;
                train.passengersOnboard = 0;
              } else if (model === 'WDP-4D') {
                train.coachStyle = 'ICF_BLUE';
                train.isFreight = false;
              } else {
                train.coachStyle = 'LHB_RAJDHANI';
                train.isFreight = false;
              }
            }
            break;
          }

          case 'time_scale':
            if (typeof msg.timeScale === 'number') {
              activeRoom.simulation.timeScale = Math.max(0.25, Math.min(8, msg.timeScale));
            }
            break;

          case 'set_sim_time':
            if (typeof msg.simTimeMinutes === 'number') {
              activeRoom.simulation.simTimeMinutes = Math.max(0, Math.min(1439.99, msg.simTimeMinutes));
            }
            break;

          case 'weather':
            if (!['clear', 'rain', 'fog', 'storm'].includes(msg.weather)) break;
            activeRoom.weather = msg.weather;
            activeRoom.simulation.weather = msg.weather;
            broadcast(activeRoom, { type: 'weather', weather: msg.weather, actor: self.name }, ws);
            break;

          case 'global_hold':
            activeRoom.globalHold = Boolean(msg.hold);
            activeRoom.simulation.globalHold = activeRoom.globalHold;
            broadcast(
              activeRoom,
              { type: 'global_hold', hold: activeRoom.globalHold, actor: self.name },
              ws
            );
            break;
        }
      } catch (error) {
        // Keep malformed packets isolated while preserving diagnostics for CI.
        console.error('WebSocket message rejected:', error);
      }
    });

    ws.on('close', () => {
      if (activeRoom) {
        const departing = activeRoom.players.get(playerId);
        activeRoom.players.delete(playerId);
        if (departing?.role === 'loco_pilot') {
          releaseLocoControl(activeRoom, departing.trainId);
        }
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
