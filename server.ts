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
  rateWindowStart: number;
  rateCount: number;
  lastChatAt: number;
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

const CAREER_ROLES = new Set(['loco_pilot', 'station_master', 'guard', 'tte', 'ops_manager']);
const CONTROL_ROLES = new Set(['station_master', 'ops_manager']);

function denyAction(ws: WebSocket, action: string, reason: string) {
  if (ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify({ type: 'action_denied', action, reason }));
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
  const wss = new WebSocketServer({ server, path: '/ws', maxPayload: 16 * 1024 });

  app.use(express.json({ limit: '32kb' }));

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
            const previousRoom = activeRoom;
            const previousPlayer = previousRoom.players.get(playerId);
            previousRoom.players.delete(playerId);
            if (previousPlayer?.role === 'loco_pilot') releaseLocoControl(previousRoom, previousPlayer.trainId);
            broadcast(previousRoom, { type: 'players', players: publicPlayers(previousRoom) });
            if (previousRoom.players.size === 0) rooms.delete(previousRoom.id);
          }

          const safeRoomId = String(msg.roomId || 'IR-MAIN').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 24) || 'IR-MAIN';
          if (!rooms.has(safeRoomId) && rooms.size >= 100) {
            denyAction(ws, 'join', 'The server is currently at its room limit. Try again shortly.');
            ws.close(1013, 'Room limit reached');
            return;
          }
          activeRoom = getOrCreateRoom(safeRoomId);
          if (activeRoom.players.size >= 24) {
            denyAction(ws, 'join', 'This room is full. Join another room or try again later.');
            ws.close(1008, 'Room is full');
            return;
          }
          const player: RoomPlayer = {
            id: playerId,
            name: String(msg.player?.name || 'Rail Crew').slice(0, 28),
            role: CAREER_ROLES.has(String(msg.player?.role || 'loco_pilot')) ? String(msg.player?.role || 'loco_pilot') : 'loco_pilot',
            stationId: String(msg.player?.stationId || 'ndls'),
            trainId: String(msg.player?.trainId || 't-12951'),
            lastSeen: Date.now(),
            rateWindowStart: Date.now(),
            rateCount: 0,
            lastChatAt: 0,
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
        const now = Date.now();
        self.lastSeen = now;
        if (now - self.rateWindowStart >= 1000) {
          self.rateWindowStart = now;
          self.rateCount = 0;
        }
        self.rateCount += 1;
        if (self.rateCount > 80) {
          denyAction(ws, 'rate_limit', 'Too many commands in a short time. Please slow down.');
          return;
        }

        switch (msg.type) {
          case 'presence': {
            const previousRole = self.role;
            const previousTrainId = self.trainId;
            if (msg.player?.role && CAREER_ROLES.has(String(msg.player.role))) self.role = String(msg.player.role);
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
            if (now - self.lastChatAt < 350) {
              denyAction(ws, 'chat', 'Please wait a moment before sending another message.');
              break;
            }
            self.lastChatAt = now;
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
            if (!CONTROL_ROLES.has(self.role)) {
              denyAction(ws, 'signal_override', 'Only Station Masters and Operations Managers can change signals.');
              break;
            }
            const signalId = String(msg.signalId || '');
            const override = msg.override;
            if (!['auto', 'hold_red', 'force_green'].includes(override)) {
              denyAction(ws, 'signal_override', 'Unknown signal override command.');
              break;
            }
            if (!activeRoom.simulation.setSignalOverride(signalId, override)) {
              denyAction(ws, 'signal_override', 'Signal cannot be cleared while its protected block or approach is occupied.');
              break;
            }
            activeRoom.signalOverrides[signalId] = override;
            broadcast(
              activeRoom,
              { type: 'signal_override', signalId, override, actor: self.name },
              ws
            );
            break;
          }

          case 'platform_assign':
            if (!CONTROL_ROLES.has(self.role)) {
              denyAction(ws, 'platform_assign', 'Only Station Masters and Operations Managers can assign platforms.');
              break;
            }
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
            if (!CONTROL_ROLES.has(self.role)) {
              denyAction(ws, 'announcement', 'Only Station Masters and Operations Managers can make station announcements.');
              break;
            }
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

            const locoKeys = [
              'throttleNotch', 'brakePercent', 'emergencyBrake', 'reverser',
              'headlightOn', 'wipersOn', 'pantographUp', 'sanderOn', 'doorsOpen',
            ];
            const hasLocoControl = locoKeys.some((key) => msg[key] !== undefined);
            const hasGuardControl = msg.guardReady !== undefined;
            const hasStationControl = msg.heldByControl !== undefined;

            if (hasLocoControl && (self.role !== 'loco_pilot' || self.trainId !== trainId)) {
              denyAction(ws, 'train_control', 'Loco Pilot controls are limited to the train assigned to that Loco Pilot.');
              break;
            }
            if (hasGuardControl && (self.role !== 'guard' || self.trainId !== trainId)) {
              denyAction(ws, 'guard_dispatch', 'Only the assigned Guard can confirm departure readiness for this train.');
              break;
            }
            if (hasStationControl && !CONTROL_ROLES.has(self.role)) {
              denyAction(ws, 'train_hold', 'Only Station Masters and Operations Managers can hold or release trains.');
              break;
            }
            if (msg.reverser === 1 || msg.reverser === 0 || msg.reverser === -1) {
              if (Math.abs(train.speedMps) > 1 && msg.reverser !== train.reverser) {
                denyAction(ws, 'reverser', 'Bring the train to a stop before changing direction.');
                break;
              }
            }
            if (msg.doorsOpen === true && Math.abs(train.speedMps) > 0.55) {
              denyAction(ws, 'doors', 'The train must be stopped before its doors can be opened.');
              break;
            }
            if (msg.pantographUp === true && LOCO_SPECS[train.locoModel].type === 'Diesel') {
              denyAction(ws, 'pantograph', 'This diesel locomotive does not use an overhead electric pantograph.');
              break;
            }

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
              if (!activeRoom.simulation.dispatchFromGuard(trainId)) {
                denyAction(ws, 'guard_dispatch', 'Dispatch refused: complete the checklist, close the doors and stop at a station.');
                break;
              }
              patch.guardReady = true;
            } else if (msg.guardReady === false) {
              train.guardReady = false;
              patch.guardReady = false;
            }
            broadcast(activeRoom, { type: 'train_control', trainId, patch, actor: self.name }, ws);
            break;
          }
          case 'train_sync':
            // Client-authored positions are deliberately ignored. Train
            // movement is calculated by the room simulation on the server.
            break;

          case 'guard_checklist': {
            const trainId = String(msg.trainId || '');
            if (self.role !== 'guard' || self.trainId !== trainId) {
              denyAction(ws, 'guard_checklist', 'Only the assigned Guard can update this train readiness checklist.');
              break;
            }
            const source = msg.patch || {};
            const patch: {
              brakesTested?: boolean;
              doorsClosed?: boolean;
              tailLampLit?: boolean;
              lineClearConfirmed?: boolean;
              boardingComplete?: boolean;
            } = {};
            if (typeof source.brakesTested === 'boolean') patch.brakesTested = source.brakesTested;
            if (typeof source.doorsClosed === 'boolean') patch.doorsClosed = source.doorsClosed;
            if (typeof source.tailLampLit === 'boolean') patch.tailLampLit = source.tailLampLit;
            if (typeof source.lineClearConfirmed === 'boolean') patch.lineClearConfirmed = source.lineClearConfirmed;
            if (typeof source.boardingComplete === 'boolean') patch.boardingComplete = source.boardingComplete;
            activeRoom.simulation.updateGuardChecklist(trainId, patch);
            break;
          }

          case 'tte_action':
            if (self.role !== 'tte') {
              denyAction(ws, 'tte_action', 'Only the TTE career can inspect passenger tickets.');
              break;
            }
            if (!['verify', 'fine', 'upgrade'].includes(msg.action)) break;
            activeRoom.simulation.inspectPassenger(String(msg.passengerId), msg.action);
            break;

          case 'tte_enquiry':
            if (self.role !== 'tte') {
              denyAction(ws, 'tte_enquiry', 'Only the TTE career can answer passenger enquiries.');
              break;
            }
            activeRoom.simulation.answerPassengerEnquiry(String(msg.passengerId));
            break;

          case 'loco_model': {
            if (self.role !== 'loco_pilot') {
              denyAction(ws, 'loco_model', 'Only a Loco Pilot can change the locomotive assigned to their duty.');
              break;
            }
            const trainId = String(msg.trainId || '');
            if (self.trainId !== trainId) {
              denyAction(ws, 'loco_model', 'You can only change the locomotive assigned to your duty.');
              break;
            }
            const train = activeRoom.simulation.trains.find((item) => item.id === trainId);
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
            if (self.role !== 'ops_manager') {
              denyAction(ws, 'time_scale', 'Only the Operations Manager can change simulation time scale.');
              break;
            }
            if (typeof msg.timeScale === 'number') {
              activeRoom.simulation.timeScale = Math.max(0.25, Math.min(8, msg.timeScale));
            }
            break;

          case 'set_sim_time':
            if (self.role !== 'ops_manager') {
              denyAction(ws, 'set_sim_time', 'Only the Operations Manager can change the simulation clock.');
              break;
            }
            if (typeof msg.simTimeMinutes === 'number') {
              activeRoom.simulation.simTimeMinutes = Math.max(0, Math.min(1439.99, msg.simTimeMinutes));
            }
            break;

          case 'weather':
            if (self.role !== 'ops_manager') {
              denyAction(ws, 'weather', 'Only the Operations Manager can change corridor weather.');
              break;
            }
            if (!['clear', 'rain', 'fog', 'storm'].includes(msg.weather)) break;
            activeRoom.weather = msg.weather;
            activeRoom.simulation.weather = msg.weather;
            broadcast(activeRoom, { type: 'weather', weather: msg.weather, actor: self.name }, ws);
            break;

          case 'global_hold':
            if (self.role !== 'ops_manager') {
              denyAction(ws, 'global_hold', 'Only the Operations Manager can trigger or restore a corridor-wide hold.');
              break;
            }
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
