import React, { useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Lightbulb,
  OctagonAlert,
  Volume2,
  Wind,
  Zap,
  DoorOpen,
} from 'lucide-react';
import { LocomotiveModel, TrainEntity } from '../types/railway';
import { LOCO_SPECS } from '../simulation/worldNetwork';

interface LocoPilotDockProps {
  train: TrainEntity;
  allTrains: TrainEntity[];
  onControl: (patch: Partial<TrainEntity>) => void;
  onHornStart: () => void;
  onHornStop: () => void;
  onSelectTrain: (trainId: string) => void;
  onChangeLocoModel: (model: LocomotiveModel) => void;
  onRequestGuardDispatch: () => void;
}

const AnalogSpeedometer: React.FC<{ speedKmh: number; limitKmh: number }> = ({
  speedKmh,
  limitKmh,
}) => {
  const maxSpeed = 180;
  const clamped = Math.min(maxSpeed, Math.max(0, speedKmh));
  const clampedLimit = Math.min(maxSpeed, Math.max(0, limitKmh));
  const startDeg = -130;
  const sweepDeg = 260;
  const angleFor = (v: number) => startDeg + (v / maxSpeed) * sweepDeg;
  const toRad = (deg: number) => ((deg - 90) * Math.PI) / 180;

  const cx = 54;
  const cy = 54;
  const r = 44;

  const ticks = [0, 30, 60, 90, 120, 150, 180];
  const needleRad = toRad(angleFor(clamped));
  const nx = cx + Math.cos(needleRad) * 33;
  const ny = cy + Math.sin(needleRad) * 33;

  const limitRad = toRad(angleFor(clampedLimit));
  const lx1 = cx + Math.cos(limitRad) * 36;
  const ly1 = cy + Math.sin(limitRad) * 36;
  const lx2 = cx + Math.cos(limitRad) * 46;
  const ly2 = cy + Math.sin(limitRad) * 46;

  const isOver = speedKmh > limitKmh;

  return (
    <svg viewBox="0 0 108 98" className="h-[92px] w-[102px] shrink-0 select-none">
      <circle cx={cx} cy={cy} r={r} fill="#070b10" stroke="#2f4052" strokeWidth="1.5" />
      <circle cx={cx} cy={cy} r={r - 4} fill="none" stroke="#18232e" strokeWidth="1" />

      {/* Minor ticks */}
      {Array.from({ length: 19 }).map((_, idx) => {
        const val = idx * 10;
        const rad = toRad(angleFor(val));
        const inner = val % 30 === 0 ? 35 : 39;
        return (
          <line
            key={val}
            x1={cx + Math.cos(rad) * inner}
            y1={cy + Math.sin(rad) * inner}
            x2={cx + Math.cos(rad) * 42}
            y2={cy + Math.sin(rad) * 42}
            stroke={val > limitKmh ? '#7f1d1d' : '#64798e'}
            strokeWidth={val % 30 === 0 ? 1.5 : 0.8}
          />
        );
      })}

      {/* Numeric dial labels */}
      {ticks.map((val) => {
        const rad = toRad(angleFor(val));
        return (
          <text
            key={val}
            x={cx + Math.cos(rad) * 26.5}
            y={cy + Math.sin(rad) * 26.5 + 2.5}
            textAnchor="middle"
            fontSize="6.5"
            fill="#8ba0b5"
            fontFamily="IBM Plex Mono"
          >
            {val}
          </text>
        );
      })}

      {/* Speed limit red marker */}
      <line x1={lx1} y1={ly1} x2={lx2} y2={ly2} stroke="#ef4444" strokeWidth="2.5" />

      {/* Analog needle */}
      <line
        x1={cx}
        y1={cy}
        x2={nx}
        y2={ny}
        stroke={isOver ? '#ef4444' : '#f59e0b'}
        strokeWidth="2"
        strokeLinecap="square"
      />
      <circle cx={cx} cy={cy} r={3.5} fill="#cbd5e1" />

      {/* Digital readout */}
      <rect x={30} y={68} width={48} height={19} fill="#05080c" stroke="#253240" strokeWidth="0.9" />
      <text
        x={cx}
        y={81}
        textAnchor="middle"
        fontSize="12"
        fontWeight="700"
        fill={isOver ? '#ef4444' : '#f59e0b'}
        fontFamily="IBM Plex Mono"
      >
        {String(Math.round(speedKmh)).padStart(3, '0')}
      </text>
      <text
        x={cx}
        y={94}
        textAnchor="middle"
        fontSize="6"
        fill="#6e8296"
        fontFamily="IBM Plex Mono"
      >
        KM/H · LIM {limitKmh}
      </text>
    </svg>
  );
};

const SignalAspectHousing: React.FC<{
  aspect: TrainEntity['nextSignalAspect'];
  distanceM: number;
}> = ({ aspect, distanceM }) => {
  const topOn = aspect === 'green';
  const y2On = aspect === 'double_yellow';
  const y1On = aspect === 'yellow' || aspect === 'double_yellow';
  const redOn = aspect === 'red';

  const label =
    aspect === 'double_yellow' ? 'ATTN' : aspect === 'yellow' ? 'CAUT' : aspect === 'green' ? 'CLR' : 'DGR';

  return (
    <div className="flex flex-col items-center gap-1 rounded-[2px] border border-[#253240] bg-[#070b10] px-2 py-1.5">
      <div className="flex flex-col gap-1 rounded-[1px] border border-[#2d3d4e] bg-[#05070a] p-1">
        <span
          className={`h-2.5 w-2.5 rounded-full ${topOn ? 'bg-green-500' : 'bg-[#16221b]'}`}
        />
        <span
          className={`h-2.5 w-2.5 rounded-full ${y2On ? 'bg-amber-400' : 'bg-[#211d13]'}`}
        />
        <span
          className={`h-2.5 w-2.5 rounded-full ${y1On ? 'bg-amber-400' : 'bg-[#211d13]'}`}
        />
        <span
          className={`h-2.5 w-2.5 rounded-full ${redOn ? 'bg-red-500' : 'bg-[#241416]'}`}
        />
      </div>
      <div className="text-center font-mono-nums leading-none">
        <div
          className={`text-[9px] font-bold ${
            redOn ? 'text-red-400' : aspect === 'green' ? 'text-green-400' : 'text-amber-400'
          }`}
        >
          {label}
        </div>
        <div className="mt-0.5 text-[8px] text-[#7c90a4]">{distanceM}m</div>
      </div>
    </div>
  );
};

export const LocoPilotDock: React.FC<LocoPilotDockProps> = ({
  train,
  allTrains,
  onControl,
  onHornStart,
  onHornStop,
  onSelectTrain,
  onChangeLocoModel,
  onRequestGuardDispatch,
}) => {
  const [collapsed, setCollapsed] = useState(() => window.matchMedia('(max-width: 768px)').matches);
  const speedKmh = Math.round(Math.abs(train.speedMps) * 3.6);
  const isOverSpeed = speedKmh > train.currentSpeedLimitKmh;
  const spec = LOCO_SPECS[train.locoModel];

  // Realistic Indian Railways pneumatic brake pipe / brake cylinder readouts
  const brakePct = train.emergencyBrake ? 100 : train.brakePercent;
  const bpBar = Math.max(0, 5.0 - (brakePct / 100) * 1.8);
  const bcBar = Math.min(3.8, (brakePct / 100) * 3.8);

  return (
    <div className="pointer-events-auto fixed bottom-2.5 left-1/2 z-20 w-[min(1000px,97vw)] -translate-x-1/2">
      {/* Slim desk header rail */}
      <div className="flex items-center justify-between px-0.5">
        <div className="flex items-center gap-2 border border-b-0 border-[#2b3b4c] bg-[#0c1218]/96 px-3 py-1 font-mono-nums text-[10px] text-[#cbd5e1]">
          <span className="font-bold text-amber-400">{train.number}</span>
          <span className="hidden text-[#94a3b8] sm:inline">{train.name}</span>
          <span className="text-[#3e5266]">|</span>
          <span className={isOverSpeed ? 'font-bold text-red-400' : 'text-[#e2e8f0]'}>
            {speedKmh} / {train.currentSpeedLimitKmh} KM/H
          </span>
          <span className="hidden text-[#3e5266] md:inline">|</span>
          <span className="hidden text-[#7e91a5] md:inline">
            {spec.type === 'Diesel' ? 'DIESEL' : '25 kV OHE'} · {spec.powerHp} HP
          </span>
          <span className="hidden text-[#3e5266] md:inline">|</span>
          <span className="hidden text-emerald-400 md:inline">PTS {Math.round(train.score)}</span>
        </div>

        <button
          onClick={() => setCollapsed((c) => !c)}
          className="flex items-center gap-1 border border-b-0 border-[#2b3b4c] bg-[#0c1218]/96 px-2.5 py-1 font-mono-nums text-[10px] text-[#9fb0c2] hover:text-white"
        >
          {collapsed ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
          {collapsed ? 'SHOW DESK' : 'HIDE DESK'}
        </button>
      </div>

      {!collapsed && (
        <div className="rounded-[2px] border border-[#2b3b4c] bg-[#0d131a]/96 p-2.5 shadow-2xl">
          <div className="grid grid-cols-1 gap-2.5 md:grid-cols-[235px_1fr_228px]">
            {/* Left Instrument Cluster: Analog Dial + Air Gauges + 4-Aspect Repeater */}
            <div className="flex items-center justify-between gap-2 rounded-[2px] border border-[#22303e] bg-[#080c11] px-2 py-1.5">
              <AnalogSpeedometer speedKmh={speedKmh} limitKmh={train.currentSpeedLimitKmh} />

              <div className="flex flex-1 flex-col gap-1.5 font-mono-nums text-[9px]">
                <div>
                  <div className="flex justify-between text-[#8ba0b5]">
                    <span>BP</span>
                    <span className="text-sky-300">{bpBar.toFixed(1)}</span>
                  </div>
                  <div className="mt-0.5 h-1.5 w-full bg-[#15202b]">
                    <div
                      className="h-full bg-sky-500 transition-all"
                      style={{ width: `${(bpBar / 5) * 100}%` }}
                    />
                  </div>
                </div>
                <div>
                  <div className="flex justify-between text-[#8ba0b5]">
                    <span>BC</span>
                    <span className={bcBar > 0.2 ? 'text-red-400' : 'text-[#8ba0b5]'}>
                      {bcBar.toFixed(1)}
                    </span>
                  </div>
                  <div className="mt-0.5 h-1.5 w-full bg-[#15202b]">
                    <div
                      className="h-full bg-red-500 transition-all"
                      style={{ width: `${(bcBar / 3.8) * 100}%` }}
                    />
                  </div>
                </div>
                <div className="border-t border-[#1c2834] pt-1 text-[8px] text-[#6d8094]">
                  KG/CM² AIR
                </div>
              </div>

              <SignalAspectHousing
                aspect={train.nextSignalAspect}
                distanceM={train.nextSignalDistanceM}
              />
            </div>

            {/* Center Control Quadrant: Train/Loco Selectors, Reverser, Notched Throttle, A9 Brake */}
            <div className="flex flex-col justify-between gap-2">
              <div className="flex flex-wrap items-center justify-between gap-1.5">
                <div className="flex flex-wrap items-center gap-1.5">
                  <select
                    value={train.id}
                    onChange={(e) => onSelectTrain(e.target.value)}
                    className="rounded-[2px] border border-[#2a3949] bg-[#080c11] px-2 py-1 font-mono-nums text-[10px] text-[#e5ebf2] focus:border-amber-500 focus:outline-none"
                  >
                    {allTrains.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.number} · {t.name}
                      </option>
                    ))}
                  </select>
                  <select
                    value={train.locoModel}
                    onChange={(e) => onChangeLocoModel(e.target.value as LocomotiveModel)}
                    className="rounded-[2px] border border-[#2a3949] bg-[#080c11] px-2 py-1 font-mono-nums text-[10px] text-amber-400 focus:border-amber-500 focus:outline-none"
                  >
                    {Object.keys(LOCO_SPECS).map((m) => (
                      <option key={m} value={m}>
                        {m}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Reverser F / N / R */}
                <div className="flex items-center border border-[#2a3949] bg-[#080c11] p-0.5 font-mono-nums text-[10px] font-semibold">
                  {([1, 0, -1] as const).map((rev) => (
                    <button
                      key={rev}
                      onClick={() => onControl({ reverser: rev })}
                      className={`px-2.5 py-0.5 transition-colors ${
                        train.reverser === rev
                          ? 'bg-amber-600 text-[#080c11]'
                          : 'text-[#8496a9] hover:text-white'
                      }`}
                    >
                      {rev === 1 ? 'FWD' : rev === 0 ? 'NEU' : 'REV'}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {/* Throttle Quadrant */}
                <div className="rounded-[2px] border border-[#22303e] bg-[#080c11] px-2.5 py-1.5">
                  <div className="mb-1 flex items-center justify-between font-mono-nums text-[10px]">
                    <span className="text-[#8ba0b5]">MP THROTTLE</span>
                    <span className="font-bold text-amber-400">N{train.throttleNotch} / 8</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      onClick={() => onControl({ throttleNotch: Math.max(0, train.throttleNotch - 1) })}
                      className="h-9 w-9 rounded-[2px] border border-[#2d3d4e] bg-[#131b24] text-sm font-bold text-white active:bg-amber-600 active:text-[#080c11]"
                    >
                      -
                    </button>
                    <input
                      type="range"
                      min={0}
                      max={8}
                      step={1}
                      value={train.throttleNotch}
                      onChange={(e) =>
                        onControl({
                          throttleNotch: Number(e.target.value),
                          brakePercent:
                            Number(e.target.value) > 0 && train.brakePercent > 20 ? 0 : train.brakePercent,
                        })
                      }
                      className="rail-slider flex-1"
                    />
                    <button
                      onClick={() =>
                        onControl({ throttleNotch: Math.min(8, train.throttleNotch + 1), brakePercent: 0 })
                      }
                      className="h-9 w-9 rounded-[2px] border border-[#2d3d4e] bg-[#131b24] text-sm font-bold text-white active:bg-amber-600 active:text-[#080c11]"
                    >
                      +
                    </button>
                  </div>
                </div>

                {/* A9 / SA9 Brake Quadrant */}
                <div className="rounded-[2px] border border-[#22303e] bg-[#080c11] px-2.5 py-1.5">
                  <div className="mb-1 flex items-center justify-between font-mono-nums text-[10px]">
                    <span className="text-[#8ba0b5]">A9 AIR BRAKE</span>
                    <span className="font-bold text-red-400">{Math.round(train.brakePercent)}%</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      onClick={() =>
                        onControl({
                          brakePercent: Math.max(0, Math.round(train.brakePercent - 15)),
                          emergencyBrake: false,
                        })
                      }
                      className="h-9 w-9 rounded-[2px] border border-[#2d3d4e] bg-[#131b24] text-sm font-bold text-white active:bg-emerald-700"
                    >
                      -
                    </button>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      step={5}
                      value={Math.round(train.brakePercent)}
                      onChange={(e) =>
                        onControl({
                          brakePercent: Number(e.target.value),
                          throttleNotch: Number(e.target.value) > 35 ? 0 : train.throttleNotch,
                        })
                      }
                      className="rail-slider brake-slider flex-1"
                    />
                    <button
                      onClick={() =>
                        onControl({
                          brakePercent: Math.min(100, Math.round(train.brakePercent + 15)),
                          throttleNotch: 0,
                        })
                      }
                      className="h-9 w-9 rounded-[2px] border border-[#2d3d4e] bg-[#131b24] text-sm font-bold text-white active:bg-red-700"
                    >
                      +
                    </button>
                  </div>
                </div>
              </div>
            </div>

            {/* Right Switch Bank */}
            <div className="grid grid-cols-3 gap-1">
              <button
                onPointerDown={onHornStart}
                onPointerUp={onHornStop}
                onPointerLeave={onHornStop}
                className="flex min-h-[42px] flex-col items-center justify-center rounded-[2px] border border-amber-600/60 bg-[#1f170c] font-mono-nums text-[9px] font-semibold tracking-wider text-amber-300 active:bg-amber-600 active:text-[#080c11]"
              >
                <Volume2 className="mb-0.5 h-3.5 w-3.5" />
                HORN
              </button>
              <button
                onClick={() => onControl({ headlightOn: !train.headlightOn })}
                className={`flex min-h-[42px] flex-col items-center justify-center rounded-[2px] border font-mono-nums text-[9px] font-semibold tracking-wider ${
                  train.headlightOn
                    ? 'border-amber-500/70 bg-[#211d0f] text-amber-200'
                    : 'border-[#263544] bg-[#0a0f15] text-[#7c90a4]'
                }`}
              >
                <Lightbulb className="mb-0.5 h-3.5 w-3.5" />
                BEAM
              </button>
              <button
                onClick={() => onControl({ wipersOn: !train.wipersOn })}
                className={`flex min-h-[42px] flex-col items-center justify-center rounded-[2px] border font-mono-nums text-[9px] font-semibold tracking-wider ${
                  train.wipersOn
                    ? 'border-sky-500/70 bg-[#0e1d2a] text-sky-200'
                    : 'border-[#263544] bg-[#0a0f15] text-[#7c90a4]'
                }`}
              >
                <Wind className="mb-0.5 h-3.5 w-3.5" />
                WIPER
              </button>

              <button
                onClick={() => onControl({ pantographUp: !train.pantographUp })}
                className={`flex min-h-[42px] flex-col items-center justify-center rounded-[2px] border font-mono-nums text-[9px] font-semibold tracking-wider ${
                  train.pantographUp
                    ? 'border-sky-500/70 bg-[#0e1d2a] text-sky-200'
                    : 'border-[#263544] bg-[#0a0f15] text-[#7c90a4]'
                }`}
              >
                <Zap className="mb-0.5 h-3.5 w-3.5" />
                PANTO
              </button>
              <button
                onClick={() => onControl({ doorsOpen: !train.doorsOpen })}
                className={`flex min-h-[42px] flex-col items-center justify-center rounded-[2px] border font-mono-nums text-[9px] font-semibold tracking-wider ${
                  train.doorsOpen
                    ? 'border-amber-500/70 bg-[#21180d] text-amber-200'
                    : 'border-[#263544] bg-[#0a0f15] text-[#7c90a4]'
                }`}
              >
                <DoorOpen className="mb-0.5 h-3.5 w-3.5" />
                DOORS
              </button>
              <button
                onClick={() =>
                  onControl({
                    emergencyBrake: !train.emergencyBrake,
                    throttleNotch: 0,
                    brakePercent: !train.emergencyBrake ? 100 : 25,
                  })
                }
                className={`flex min-h-[42px] flex-col items-center justify-center rounded-[2px] border font-mono-nums text-[9px] font-bold tracking-wider ${
                  train.emergencyBrake
                    ? 'border-red-400 bg-red-600 text-white'
                    : 'border-red-700/70 bg-[#1f0e10] text-red-300'
                }`}
              >
                <OctagonAlert className="mb-0.5 h-3.5 w-3.5" />
                {train.emergencyBrake ? 'RELEASE' : 'E-STOP'}
              </button>
            </div>
          </div>

          {/* Lower auxiliary strip */}
          <div className="mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-[#1e2a36] pt-2">
            <div className="flex flex-wrap items-center gap-2">
              <button
                onClick={() => onControl({ sanderOn: !train.sanderOn })}
                className={`rounded-[2px] border px-2.5 py-1 font-mono-nums text-[10px] font-semibold ${
                  train.sanderOn
                    ? 'border-amber-500 bg-amber-950/60 text-amber-200'
                    : 'border-[#263544] bg-[#080c11] text-[#8ba0b5] hover:text-white'
                }`}
              >
                SANDER: {train.sanderOn ? 'ON' : 'OFF'}
              </button>
              {!train.guardReady && Math.abs(train.speedMps) < 0.2 && (
                <button
                  onClick={onRequestGuardDispatch}
                  className="rounded-[2px] border border-emerald-600/70 bg-emerald-950/50 px-2.5 py-1 font-mono-nums text-[10px] font-semibold text-emerald-300 hover:bg-emerald-900/60"
                >
                  REQUEST GUARD ALL-RIGHT FLAG
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2 font-mono-nums text-[10px]">
              {train.doorsOpen && (
                <span className="border border-amber-600/50 bg-[#1f170b] px-2 py-0.5 text-amber-300">
                  DOORS OPEN — TRACTION INTERLOCK
                </span>
              )}
              {!train.pantographUp && spec.type !== 'Diesel' && (
                <span className="border border-sky-600/50 bg-[#0d1c29] px-2 py-0.5 text-sky-300">
                  PANTO DOWN — NO 25 kV OHE
                </span>
              )}
              {(train.heldByControl || train.nextSignalAspect === 'red') && (
                <span className="border border-red-600/60 bg-[#210f11] px-2 py-0.5 text-red-300">
                  DANGER ASPECT · {train.nextSignalDistanceM}M
                </span>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
