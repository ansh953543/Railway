import React, { useEffect, useRef, useState } from 'react';
import {
  Camera,
  Radio,
  Volume2,
  VolumeX,
  Users,
  Briefcase,
  CloudRain,
  Sun,
  CloudFog,
  CloudLightning,
} from 'lucide-react';
import {
  CameraMode,
  CareerRole,
  LocomotiveModel,
  NetworkServerMessage,
  PlayerPresence,
  SimulationSnapshot,
  TrainEntity,
  WeatherMode,
} from './types/railway';
import { formatSimTime, RailwaySimulation } from './simulation/RailwaySimulation';
import { LOCO_SPECS } from './simulation/worldNetwork';
import { RailwayAudio } from './audio/RailwayAudio';
import { RailwaySceneEngine } from './three/RailwaySceneEngine';
import { ConnectionState, MultiplayerClient } from './network/multiplayerClient';
import { CareerSelector } from './components/CareerSelector';
import { LocoPilotDock } from './components/LocoPilotDock';
import { StationMasterPanel } from './components/StationMasterPanel';
import { GuardPanel } from './components/GuardPanel';
import { TtePanel } from './components/TtePanel';
import { OpsManagerPanel } from './components/OpsManagerPanel';
import { RadioAndEnvDrawer } from './components/RadioAndEnvDrawer';

const CAMERA_LABELS: Record<CameraMode, string> = {
  cab: 'Cab',
  chase: 'Chase',
  guard: 'Guard',
  platform: 'Platform',
  control_room: 'Tower',
  aerial: 'Aerial',
};

const ROLE_LABELS: Record<CareerRole, string> = {
  loco_pilot: 'Loco Pilot',
  station_master: 'Station Master',
  guard: 'Train Guard',
  tte: 'TTE',
  ops_manager: 'Ops Manager',
};

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const simRef = useRef<RailwaySimulation | null>(null);
  const engineRef = useRef<RailwaySceneEngine | null>(null);
  const audioRef = useRef<RailwayAudio | null>(null);
  const netRef = useRef<MultiplayerClient | null>(null);
  const lastUiSyncRef = useRef(0);
  const toastTimerRef = useRef<number | null>(null);

  const [started, setStarted] = useState(false);
  const [role, setRole] = useState<CareerRole>('loco_pilot');
  const [cameraMode, setCameraMode] = useState<CameraMode>('chase');
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [hudVisible, setHudVisible] = useState(() => typeof window === 'undefined' || !window.matchMedia('(max-width: 768px)').matches);
  const [muted, setMuted] = useState(false);
  const [playerName, setPlayerName] = useState('Aarav Mehta');
  const [roomId, setRoomId] = useState('IR-MAIN');
  const [connState, setConnState] = useState<ConnectionState>('disconnected');
  const [onlinePlayers, setOnlinePlayers] = useState<PlayerPresence[]>([]);
  const [toast, setToast] = useState<string | null>(null);

  const showToast = (text: string) => {
    setToast(text);
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToast(null);
      toastTimerRef.current = null;
    }, 3600);
  };

  if (!simRef.current) {
    simRef.current = new RailwaySimulation({
      onAnnouncement: (ev) => {
        audioRef.current?.playStationAnnouncement(ev.text);
        showToast(`[PA ${ev.stationCode}] ${ev.text}`);
      },
      onHorn: (train) => {
        audioRef.current?.playHornBlast(train.locoModel, 520);
      },
    });
  }

  const [snapshot, setSnapshot] = useState<SimulationSnapshot>(() => simRef.current!.getSnapshot());
  const applyNetworkSnapshot = (incoming: SimulationSnapshot) => {
    const sim = simRef.current;
    if (!sim) return;
    const previousModels = new Map(sim.trains.map((train) => [train.id, train.locoModel]));
    sim.applySnapshot(incoming);
    for (const train of sim.trains) {
      if (previousModels.get(train.id) !== train.locoModel) {
        engineRef.current?.rebuildTrain(train);
      }
    }
    setSnapshot(sim.getSnapshot());
  };

  // Initialize Audio + Multiplayer + Three.js Engine once
  useEffect(() => {
    const audio = new RailwayAudio();
    audioRef.current = audio;

    const net = new MultiplayerClient(
      (state) => setConnState(state),
      (msg: NetworkServerMessage) => {
        const sim = simRef.current;
        if (!sim) return;
        switch (msg.type) {
          case 'welcome':
            setOnlinePlayers(msg.players);
            applyNetworkSnapshot(msg.snapshot);
            msg.recentChat.forEach((m) => {
              sim.addRadioMessage(m.senderName, m.senderRole, m.text, m.channel, true);
            });
            setSnapshot(sim.getSnapshot());
            break;
          case 'snapshot':
            applyNetworkSnapshot(msg.snapshot);
            break;
          case 'action_denied':
            showToast(msg.reason);
            break;
          case 'players':
            setOnlinePlayers(msg.players);
            break;
          case 'chat':
            sim.addRadioMessage(
              msg.message.senderName,
              msg.message.senderRole,
              msg.message.text,
              msg.message.channel,
              true
            );
            setSnapshot(sim.getSnapshot());
            break;
          case 'signal_override':
            sim.setSignalOverride(msg.signalId, msg.override);
            setSnapshot(sim.getSnapshot());
            showToast(`${msg.actor} set signal ${msg.signalId} → ${msg.override.toUpperCase()}`);
            break;
          case 'platform_assign':
            sim.assignPlatform(msg.trainId, msg.stationId, msg.platformNumber);
            setSnapshot(sim.getSnapshot());
            break;
          case 'announcement':
            sim.announceAtStation(msg.event.stationId, msg.event.text);
            setSnapshot(sim.getSnapshot());
            break;
          case 'train_control': {
            const tr = sim.trains.find((t) => t.id === msg.trainId);
            if (tr) {
              if (msg.patch.heldByControl !== undefined) tr.heldByControl = msg.patch.heldByControl;
              if (msg.patch.guardReady !== undefined) {
                tr.guardReady = msg.patch.guardReady;
                if (msg.patch.guardReady && Math.abs(tr.speedMps) < 0.2) tr.status = 'AT_PLATFORM';
              }
              if (msg.patch.throttleNotch !== undefined) tr.throttleNotch = msg.patch.throttleNotch;
              if (msg.patch.brakePercent !== undefined) tr.brakePercent = msg.patch.brakePercent;
              if (msg.patch.emergencyBrake !== undefined) tr.emergencyBrake = msg.patch.emergencyBrake;
              if (msg.patch.reverser !== undefined) tr.reverser = msg.patch.reverser;
              if (msg.patch.headlightOn !== undefined) tr.headlightOn = msg.patch.headlightOn;
              if (msg.patch.wipersOn !== undefined) tr.wipersOn = msg.patch.wipersOn;
              if (msg.patch.pantographUp !== undefined) tr.pantographUp = msg.patch.pantographUp;
              if (msg.patch.sanderOn !== undefined) tr.sanderOn = msg.patch.sanderOn;
              if (msg.patch.doorsOpen !== undefined) tr.doorsOpen = msg.patch.doorsOpen;
              setSnapshot(sim.getSnapshot());
            }
            break;
          }
          case 'train_sync': {
            sim.applyRemoteTrainSync(msg.trainId, msg.patch);
            setSnapshot(sim.getSnapshot());
            break;
          }
          case 'weather':
            sim.weather = msg.weather;
            setSnapshot(sim.getSnapshot());
            break;
          case 'global_hold':
            sim.globalHold = msg.hold;
            setSnapshot(sim.getSnapshot());
            showToast(msg.hold ? `${msg.actor} triggered Emergency ALL-RED Hold!` : `${msg.actor} restored Auto Signals.`);
            break;
        }
      }
    );
    netRef.current = net;

    const container = mountRef.current;
    if (!container) return;

    const engine = new RailwaySceneEngine(
      container,
      simRef.current!.getSnapshot(),
      (dt) => {
        const sim = simRef.current!;
        // Once connected, the room server owns train physics and publishes snapshots.
        // Keep local simulation only as an offline fallback.
        if (net.getState() !== 'connected') sim.step(dt);
        const snap = sim.getSnapshot();

        // Update continuous audio mapped to focused train
        const active = snap.trains.find((t) => t.id === snap.activeTrainId) ?? snap.trains[0];
        audio.updateContinuous(
          active.speedMps * 3.6,
          active.throttleNotch,
          active.brakePercent,
          active.locoModel,
          snap.weather
        );

        // Throttle React UI snapshot updates to ~8 Hz for zero frame drops on mobile/software WebGL
        const now = performance.now();
        if (now - lastUiSyncRef.current > 125) {
          lastUiSyncRef.current = now;
          setSnapshot(snap);
        }

        return snap;
      }
    );
    engineRef.current = engine;

    return () => {
      engine.dispose();
      audio.dispose();
      net.disconnect();
    };
  }, []);

  // Keyboard shortcuts for Loco Pilot & camera cycling
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (!started) return;
      const target = e.target as HTMLElement | null;
      if (target?.closest('input, select, textarea, [contenteditable="true"]')) return;
      const key = e.key.toLowerCase();
      const drivingKeys = ['w', 'arrowup', 's', 'arrowdown', ' ', 'b', 'e', 'h', 'l', 'v', 'p', 'd'];
      if (role !== 'loco_pilot' && drivingKeys.includes(key)) return;
      const sim = simRef.current;
      if (!sim) return;
      const tr = sim.trains.find((t) => t.id === sim.activeTrainId);
      if (!tr) return;

      switch (e.key.toLowerCase()) {
        case 'w':
        case 'arrowup':
          tr.throttleNotch = Math.min(8, tr.throttleNotch + 1);
          if (tr.brakePercent > 20) tr.brakePercent = 0;
          audioRef.current?.playClick();
          break;
        case 's':
        case 'arrowdown':
          tr.throttleNotch = Math.max(0, tr.throttleNotch - 1);
          audioRef.current?.playClick();
          break;
        case ' ':
        case 'b':
          e.preventDefault();
          tr.throttleNotch = 0;
          tr.brakePercent = Math.min(100, tr.brakePercent + 20);
          break;
        case 'e':
          if (e.repeat) return;
          tr.emergencyBrake = !tr.emergencyBrake;
          tr.throttleNotch = 0;
          tr.brakePercent = tr.emergencyBrake ? 100 : 20;
          break;
        case 'h':
          if (!e.repeat) audioRef.current?.startHorn(tr.locoModel);
          break;
        case 'l':
          if (e.repeat) return;
          tr.headlightOn = !tr.headlightOn;
          break;
        case 'v':
          if (e.repeat) return;
          tr.wipersOn = !tr.wipersOn;
          break;
        case 'p':
          if (e.repeat) return;
          tr.pantographUp = !tr.pantographUp;
          break;
        case 'd':
          if (e.repeat) return;
          if (!tr.doorsOpen && Math.abs(tr.speedMps) * 3.6 > 2) {
            showToast('Stop train below 2 km/h before opening coach doors.');
            break;
          }
          tr.doorsOpen = !tr.doorsOpen;
          break;
        case 'c': {
          if (e.repeat) return;
          const modes: CameraMode[] = ['cab', 'chase', 'guard', 'platform', 'control_room', 'aerial'];
          const next = modes[(modes.indexOf(cameraMode) + 1) % modes.length];
          setCameraMode(next);
          engineRef.current?.setCameraMode(next, sim.activeTrainId, sim.activeStationId);
          break;
        }
      }
      if (role === 'loco_pilot' && netRef.current?.getState() === 'connected') {
        netRef.current.send({
          type: 'train_control',
          trainId: tr.id,
          throttleNotch: tr.throttleNotch,
          brakePercent: tr.brakePercent,
          emergencyBrake: tr.emergencyBrake,
          reverser: tr.reverser,
          headlightOn: tr.headlightOn,
          wipersOn: tr.wipersOn,
          pantographUp: tr.pantographUp,
          sanderOn: tr.sanderOn,
          doorsOpen: tr.doorsOpen,
        });
      }
      setSnapshot(sim.getSnapshot());
    };

    const onKeyUp = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() === 'h') {
        audioRef.current?.stopHorn();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [started, cameraMode]);

  const handleStart = (chosenRole: CareerRole, name: string, room: string) => {
    audioRef.current?.unlock();
    setPlayerName(name);
    setRoomId(room);
    setRole(chosenRole);
    setStarted(true);

    const sim = simRef.current!;
    sim.setRoleMode(chosenRole === 'loco_pilot');

    const defaultCam: CameraMode =
      chosenRole === 'loco_pilot'
        ? 'cab'
        : chosenRole === 'station_master'
        ? 'control_room'
        : chosenRole === 'guard'
        ? 'guard'
        : chosenRole === 'tte'
        ? 'platform'
        : 'aerial';

    setCameraMode(defaultCam);
    engineRef.current?.setCameraMode(defaultCam, sim.activeTrainId, sim.activeStationId);

    // Connect real WebSocket multiplayer room
    netRef.current?.connect(room, {
      name,
      role: chosenRole,
      stationId: sim.activeStationId,
      trainId: sim.activeTrainId,
    });
    setSnapshot(sim.getSnapshot());
  };

  const switchCamera = (next: CameraMode) => {
    const sim = simRef.current!;
    setCameraMode(next);
    engineRef.current?.setCameraMode(next, sim.activeTrainId, sim.activeStationId);
  };

  const toggleMute = () => {
    const next = !muted;
    setMuted(next);
    audioRef.current?.setMuted(next);
  };

  const updateActiveTrain = (patch: Partial<TrainEntity>) => {
    const sim = simRef.current!;
    const tr = sim.trains.find((t) => t.id === sim.activeTrainId);
    if (!tr) return;
    if (patch.doorsOpen === true && Math.abs(tr.speedMps) * 3.6 > 2) {
      showToast('Stop train below 2 km/h before opening coach doors.');
      return;
    }
    Object.assign(tr, patch);
    audioRef.current?.playClick();
    netRef.current?.send({
      type: 'train_control',
      trainId: tr.id,
      throttleNotch: tr.throttleNotch,
      brakePercent: tr.brakePercent,
      emergencyBrake: tr.emergencyBrake,
      reverser: tr.reverser,
      headlightOn: tr.headlightOn,
      wipersOn: tr.wipersOn,
      pantographUp: tr.pantographUp,
      sanderOn: tr.sanderOn,
      doorsOpen: tr.doorsOpen,
    });
    setSnapshot(sim.getSnapshot());
  };

  const handleSelectTrain = (trainId: string) => {
    const sim = simRef.current!;
    sim.activeTrainId = trainId;
    sim.setRoleMode(role === 'loco_pilot');
    engineRef.current?.setCameraMode(cameraMode, trainId, sim.activeStationId);
    netRef.current?.updatePresence({ trainId });
    setSnapshot(sim.getSnapshot());
  };

  const handleSelectStation = (stationId: string) => {
    const sim = simRef.current!;
    sim.activeStationId = stationId;
    engineRef.current?.setCameraMode(cameraMode, sim.activeTrainId, stationId);
    netRef.current?.updatePresence({ stationId });
    setSnapshot(sim.getSnapshot());
  };

  const handleCycleSignal = (signalId: string) => {
    const sim = simRef.current!;
    const sig = sim.signals.find((s) => s.id === signalId);
    if (!sig) return;
    const next: 'auto' | 'hold_red' | 'force_green' =
      sig.manualOverride === 'auto'
        ? 'hold_red'
        : sig.manualOverride === 'hold_red'
        ? 'force_green'
        : 'auto';
    const accepted = sim.setSignalOverride(signalId, next);
    if (!accepted) {
      setSnapshot(sim.getSnapshot());
      showToast(`Signal ${sig.name} cannot be cleared: the protected block or approach is occupied.`);
      return;
    }
    audioRef.current?.playClick();
    netRef.current?.send({ type: 'signal_override', signalId, override: next });
    setSnapshot(sim.getSnapshot());
    showToast(`Signal ${sig.name} set to ${next.toUpperCase().replace('_', ' ')}`);
  };

  const handleAssignPlatform = (trainId: string, stationId: string, platformNumber: number) => {
    const sim = simRef.current!;
    sim.assignPlatform(trainId, stationId, platformNumber);
    netRef.current?.send({ type: 'platform_assign', trainId, stationId, platformNumber });
    setSnapshot(sim.getSnapshot());
  };

  const handleToggleHoldTrain = (trainId: string, hold: boolean) => {
    const sim = simRef.current!;
    const tr = sim.trains.find((t) => t.id === trainId);
    if (!tr) return;
    tr.heldByControl = hold;
    sim.addRadioMessage(
      `${playerName}`,
      role,
      hold ? `Holding Train ${tr.number} ${tr.name} at Control command.` : `Cleared Train ${tr.number} ${tr.name} to proceed.`
    );
    netRef.current?.send({ type: 'train_control', trainId, heldByControl: hold });
    setSnapshot(sim.getSnapshot());
  };

  const handleAnnounce = (stationId: string, text: string) => {
    const sim = simRef.current!;
    sim.announceAtStation(stationId, text);
    netRef.current?.send({ type: 'announcement', stationId, text });
    setSnapshot(sim.getSnapshot());
  };

  const handleSetWeather = (w: WeatherMode) => {
    const sim = simRef.current!;
    sim.weather = w;
    netRef.current?.send({ type: 'weather', weather: w });
    setSnapshot(sim.getSnapshot());
  };

  const handleToggleGlobalHold = (hold: boolean) => {
    const sim = simRef.current!;
    sim.globalHold = hold;
    netRef.current?.send({ type: 'global_hold', hold });
    setSnapshot(sim.getSnapshot());
    showToast(hold ? 'EMERGENCY: All signals forced RED!' : 'Automatic block signalling restored.');
  };

  const handleChangeLocoModel = (model: LocomotiveModel) => {
    const sim = simRef.current!;
    const tr = sim.trains.find((t) => t.id === sim.activeTrainId);
    if (!tr) return;
    tr.locoModel = model;
    tr.maxSpeedKmh = LOCO_SPECS[model].maxSpeedKmh;
    if (model === 'VB-200') {
      tr.coachStyle = 'VANDE_BHARAT';
      tr.isFreight = false;
    } else if (model === 'WAG-9') {
      tr.coachStyle = 'FREIGHT';
      tr.isFreight = true;
      tr.doorsOpen = false;
      tr.passengersOnboard = 0;
    } else if (model === 'WDP-4D') {
      tr.coachStyle = 'ICF_BLUE';
      tr.isFreight = false;
    } else {
      tr.coachStyle = 'LHB_RAJDHANI';
      tr.isFreight = false;
    }
    tr.pantographUp = LOCO_SPECS[model].type !== 'Diesel';
    netRef.current?.send({ type: 'loco_model', trainId: tr.id, model });
    engineRef.current?.rebuildTrain(tr);
    setSnapshot(sim.getSnapshot());
    showToast(`Switched ${tr.number} locomotive to ${LOCO_SPECS[model].label}`);
  };

  const handleSendRadio = (text: string) => {
    const sim = simRef.current!;
    sim.addRadioMessage(playerName, role, text);
    netRef.current?.send({
      type: 'chat',
      text,
      channel: 'CORRIDOR',
      timestampSimMin: sim.simTimeMinutes,
    });
    setSnapshot(sim.getSnapshot());
  };

  const activeTrain =
    snapshot.trains.find((t) => t.id === snapshot.activeTrainId) ?? snapshot.trains[0];

  const weatherIcon =
    snapshot.weather === 'rain' ? (
      <CloudRain className="h-3.5 w-3.5 text-sky-300" />
    ) : snapshot.weather === 'fog' ? (
      <CloudFog className="h-3.5 w-3.5 text-slate-300" />
    ) : snapshot.weather === 'storm' ? (
      <CloudLightning className="h-3.5 w-3.5 text-amber-300" />
    ) : (
      <Sun className="h-3.5 w-3.5 text-amber-300" />
    );

  return (
    <div className="relative h-[100dvh] w-screen overflow-hidden bg-[#0b1118]">
      {/* Dedicated WebGL Mount Container (never re-created on React state updates) */}
      <div ref={mountRef} className="absolute inset-0 h-full w-full" />

      {/* Career Launch Screen */}
      {!started && (
        <CareerSelector
          playerName={playerName}
          roomId={roomId}
          onStart={handleStart}
        />
      )}

      {/* Minimal Top Navigation / Status Strip */}
      {started && (
        <header className="pointer-events-auto fixed left-0 right-0 top-0 z-20 flex h-11 items-center justify-between gap-2 border-b border-[#253240] bg-[#0a0f14]/95 px-2.5">
          <div className="flex items-center gap-2 overflow-hidden">
            <span className="font-display whitespace-nowrap text-base font-bold tracking-wider text-amber-400">
              BHARAT RAIL 3D
            </span>
            <span className="hidden text-[#344658] sm:inline">|</span>
            <span className="hidden whitespace-nowrap font-mono-nums text-[10px] font-semibold uppercase tracking-wider text-[#cbd5e1] sm:inline">
              {ROLE_LABELS[role]}
            </span>
            <span className="hidden text-[#344658] md:inline">|</span>
            <span className="flex items-center gap-1 whitespace-nowrap font-mono-nums text-[10px] text-[#e5ebf2]">
              {weatherIcon}
              {formatSimTime(snapshot.simTimeMinutes)}
            </span>
          </div>

          {/* Camera mode segmented control */}
          <div className="hidden items-center gap-0.5 rounded-[2px] border border-[#253240] bg-[#070b10] p-0.5 lg:flex">
            <Camera className="mx-1 h-3 w-3 text-[#7e91a5]" />
            {(Object.keys(CAMERA_LABELS) as CameraMode[]).map((cm) => (
              <button
                key={cm}
                onClick={() => switchCamera(cm)}
                className={`whitespace-nowrap px-2 py-0.5 font-mono-nums text-[10px] font-semibold uppercase transition-colors ${
                  cameraMode === cm
                    ? 'bg-amber-600 text-[#080c11]'
                    : 'text-[#8fa1b4] hover:text-white'
                }`}
              >
                {CAMERA_LABELS[cm]}
              </button>
            ))}
          </div>

          {/* Right compact actions */}
          <div className="flex shrink-0 items-center gap-1">
            <button
              onClick={() => {
                const modes: CameraMode[] = ['cab', 'chase', 'guard', 'platform', 'control_room', 'aerial'];
                switchCamera(modes[(modes.indexOf(cameraMode) + 1) % modes.length]);
              }}
              className="flex h-7 items-center gap-1 rounded-[2px] border border-[#2a3949] bg-[#0e141b] px-2 font-mono-nums text-[10px] uppercase text-[#cbd5e1] lg:hidden"
            >
              <Camera className="h-3 w-3" />
              {CAMERA_LABELS[cameraMode]}
            </button>

            <button
              onClick={() => setHudVisible((visible) => !visible)}
              title={hudVisible ? 'Hide controls for a clear 3D view' : 'Show game controls'}
              className="flex h-7 items-center gap-1 rounded-[2px] border border-[#2a3949] bg-[#0e141b] px-2 font-mono-nums text-[10px] uppercase text-[#cbd5e1] hover:border-amber-500"
            >
              {hudVisible ? 'VIEW' : 'CONTROLS'}
            </button>

            <button
              onClick={toggleMute}
              title={muted ? 'Unmute audio' : 'Mute audio'}
              className="flex h-7 w-7 items-center justify-center rounded-[2px] border border-[#2a3949] bg-[#0e141b] text-[#cbd5e1] hover:border-amber-500"
            >
              {muted ? <VolumeX className="h-3.5 w-3.5 text-red-400" /> : <Volume2 className="h-3.5 w-3.5" />}
            </button>

            <button
              onClick={() => setDrawerOpen((o) => !o)}
              className={`flex h-7 items-center gap-1 rounded-[2px] border px-2 font-mono-nums text-[10px] font-semibold uppercase ${
                drawerOpen
                  ? 'border-amber-500 bg-amber-600/20 text-amber-300'
                  : 'border-[#2a3949] bg-[#0e141b] text-[#cbd5e1] hover:border-amber-500'
              }`}
            >
              {connState === 'connected' ? (
                <Users className="h-3 w-3 text-emerald-400" />
              ) : (
                <Radio className="h-3 w-3" />
              )}
              <span className="hidden sm:inline">
                {connState === 'connected' ? `${onlinePlayers.length} LIVE` : 'RADIO'}
              </span>
            </button>

            <button
              onClick={() => setStarted(false)}
              className="flex h-7 items-center gap-1 rounded-[2px] border border-[#2a3949] bg-[#0e141b] px-2 font-mono-nums text-[10px] font-semibold uppercase text-[#cbd5e1] hover:border-amber-500"
            >
              <Briefcase className="h-3 w-3" />
              <span className="hidden sm:inline">CAREER</span>
            </button>
          </div>
        </header>
      )}

      {/* Toast Notifications (PA announcements, signal changes, multiplayer alerts) */}
      {started && toast && (
        <div className="pointer-events-none fixed left-1/2 top-12 z-30 -translate-x-1/2 rounded-[2px] border border-amber-500/70 bg-[#0b1117]/96 px-3 py-1 font-mono-nums text-[11px] font-medium text-amber-200 shadow-lg">
          {toast}
        </div>
      )}

      {/* Radio / Weather / Multiplayer Slide-over Drawer */}
      {started && (
        <RadioAndEnvDrawer
          open={drawerOpen}
          onClose={() => setDrawerOpen(false)}
          radioLog={snapshot.radioLog}
          onSendChat={handleSendRadio}
          weather={snapshot.weather}
          onSetWeather={handleSetWeather}
          simTimeMinutes={snapshot.simTimeMinutes}
          onSetSimTime={(m) => {
            if (simRef.current) {
              simRef.current.simTimeMinutes = m;
              netRef.current?.send({ type: 'set_sim_time', simTimeMinutes: m });
              setSnapshot(simRef.current.getSnapshot());
            }
          }}
          timeScale={snapshot.timeScale}
          onSetTimeScale={(s) => {
            if (simRef.current) {
              simRef.current.timeScale = s;
              netRef.current?.send({ type: 'time_scale', timeScale: s });
              setSnapshot(simRef.current.getSnapshot());
            }
          }}
          connectionState={connState}
          roomId={roomId}
          onJoinRoom={(r) => {
            setRoomId(r);
            netRef.current?.connect(r, {
              name: playerName,
              role,
              stationId: snapshot.activeStationId,
              trainId: snapshot.activeTrainId,
            });
          }}
          onlinePlayers={onlinePlayers}
        />
      )}

      {/* Active Career Workspace Panel */}
      {started && hudVisible && role === 'loco_pilot' && (
        <LocoPilotDock
          train={activeTrain}
          allTrains={snapshot.trains}
          onControl={updateActiveTrain}
          onHornStart={() => audioRef.current?.startHorn(activeTrain.locoModel)}
          onHornStop={() => audioRef.current?.stopHorn()}
          onSelectTrain={handleSelectTrain}
          onChangeLocoModel={handleChangeLocoModel}
          onRequestGuardDispatch={() => {
            const request = `Loco Pilot ${playerName} requests Guard All-Right for train ${activeTrain.number}. Please complete the departure checklist.`;
            simRef.current?.addRadioMessage(playerName, role, request);
            netRef.current?.send({
              type: 'chat',
              text: request,
              channel: 'CORRIDOR',
              timestampSimMin: simRef.current?.simTimeMinutes,
            });
            setSnapshot(simRef.current!.getSnapshot());
            showToast('Guard requested. The Guard must complete the readiness checklist before departure.');
          }}
        />
      )}

      {started && hudVisible && role === 'station_master' && (
        <StationMasterPanel
          snapshot={snapshot}
          stationId={snapshot.activeStationId}
          onSelectStation={handleSelectStation}
          onSelectTrain={handleSelectTrain}
          onCycleSignal={handleCycleSignal}
          onAssignPlatform={handleAssignPlatform}
          onToggleHoldTrain={handleToggleHoldTrain}
          onAnnounce={handleAnnounce}
        />
      )}

      {started && hudVisible && role === 'guard' && (
        <GuardPanel
          train={activeTrain}
          allTrains={snapshot.trains}
          onSelectTrain={handleSelectTrain}
          onUpdateChecklist={(patch) => {
            simRef.current?.updateGuardChecklist(activeTrain.id, patch);
            netRef.current?.send({ type: 'guard_checklist', trainId: activeTrain.id, patch });
            setSnapshot(simRef.current!.getSnapshot());
          }}
          onDispatch={() => {
            const dispatched = simRef.current?.dispatchFromGuard(activeTrain.id) ?? false;
            if (!dispatched) {
              showToast('Dispatch refused: complete all checks, close the doors and stop at a station.');
              return;
            }
            audioRef.current?.playGuardWhistle();
            netRef.current?.send({
              type: 'train_control',
              trainId: activeTrain.id,
              guardReady: true,
            });
            setSnapshot(simRef.current!.getSnapshot());
            showToast(`Guard All-Right confirmed for ${activeTrain.number}.`);
          }}
          onSendRadio={handleSendRadio}
        />
      )}

      {started && hudVisible && role === 'tte' && (
        <TtePanel
          records={snapshot.tteRecords}
          revenueInr={snapshot.tteRevenueInr}
          inspectedCount={snapshot.tteInspectedCount}
          trainNumber={activeTrain.number}
          allTrains={snapshot.trains}
          activeTrainId={activeTrain.id}
          onSelectTrain={handleSelectTrain}
          onInspect={(id, action) => {
            simRef.current?.inspectPassenger(id, action);
            netRef.current?.send({ type: 'tte_action', passengerId: id, action });
            audioRef.current?.playClick();
            setSnapshot(simRef.current!.getSnapshot());
          }}
          onAnswerEnquiry={(id) => {
            simRef.current?.answerPassengerEnquiry(id);
            netRef.current?.send({ type: 'tte_enquiry', passengerId: id });
            audioRef.current?.playClick();
            setSnapshot(simRef.current!.getSnapshot());
          }}
        />
      )}

      {started && hudVisible && role === 'ops_manager' && (
        <OpsManagerPanel
          snapshot={snapshot}
          onSelectStation={handleSelectStation}
          onSelectTrain={handleSelectTrain}
          onCycleSignal={handleCycleSignal}
          onToggleGlobalHold={handleToggleGlobalHold}
          onSetWeather={handleSetWeather}
          onSetTimeScale={(s) => {
            if (simRef.current) {
              simRef.current.timeScale = s;
              netRef.current?.send({ type: 'time_scale', timeScale: s });
              setSnapshot(simRef.current.getSnapshot());
            }
          }}
          onToggleHoldTrain={handleToggleHoldTrain}
        />
      )}
    </div>
  );
}
