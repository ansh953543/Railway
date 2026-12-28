import React from 'react';
import { SignalState, TrainEntity } from '../types/railway';
import { CORRIDOR_LENGTH, STATIONS } from '../simulation/worldNetwork';

interface LiveCorridorMapProps {
  trains: TrainEntity[];
  signals: SignalState[];
  activeStationId?: string;
  activeTrainId?: string;
  focusRange?: [number, number];
  onSelectTrain?: (trainId: string) => void;
  onSelectStation?: (stationId: string) => void;
  onCycleSignal?: (signalId: string) => void;
  height?: number;
}

export const LiveCorridorMap: React.FC<LiveCorridorMapProps> = ({
  trains,
  signals,
  activeStationId,
  activeTrainId,
  focusRange,
  onSelectTrain,
  onSelectStation,
  onCycleSignal,
  height = 172,
}) => {
  const zMin = focusRange ? focusRange[0] : 0;
  const zMax = focusRange ? focusRange[1] : CORRIDOR_LENGTH;
  const span = Math.max(100, zMax - zMin);
  const w = 960;
  const padX = 42;
  const toX = (z: number) => padX + ((z - zMin) / span) * (w - padX * 2);

  const upMainY = 66;
  const dnMainY = 104;
  const upLoopY = 40;
  const dnLoopY = 130;

  const trackY = (line: TrainEntity['trackLine']) => {
    if (line === 'UP_MAIN') return upMainY;
    if (line === 'DN_MAIN') return dnMainY;
    if (line === 'UP_LOOP') return upLoopY;
    return dnLoopY;
  };

  const sigColor = (aspect: SignalState['aspect']) => {
    if (aspect === 'green') return '#16a34a';
    if (aspect === 'yellow' || aspect === 'double_yellow') return '#d97706';
    return '#dc2626';
  };

  const kmTicks = [0, 1000, 2000, 3000, 4000, 4800].filter((z) => z >= zMin && z <= zMax);

  return (
    <div className="w-full overflow-x-auto rail-scroll rounded-[2px] border border-[#253240] bg-[#060a0e] p-1.5">
      <svg
        viewBox={`0 0 ${w} ${height}`}
        className="w-full min-w-[640px] select-none"
        style={{ height }}
      >
        {/* Subtle interlocking vertical km grid */}
        {kmTicks.map((z) => (
          <g key={z}>
            <line x1={toX(z)} y1={24} x2={toX(z)} y2={146} stroke="#111a23" strokeWidth="1" />
            <text
              x={toX(z)}
              y={162}
              fill="#4d6073"
              fontSize="8"
              textAnchor="middle"
              fontFamily="IBM Plex Mono"
            >
              KM {(z / 1000).toFixed(1)}
            </text>
          </g>
        ))}

        {/* Ganga Bridge & Vindhya Tunnel section markers */}
        <rect
          x={toX(2120)}
          y={26}
          width={Math.max(4, toX(2440) - toX(2120))}
          height={118}
          fill="rgba(30, 64, 92, 0.22)"
          stroke="#214661"
          strokeWidth="0.8"
          strokeDasharray="3 2"
        />
        <text x={toX(2280)} y={154} fill="#6ea4cc" fontSize="8" textAnchor="middle" fontFamily="IBM Plex Mono">
          GANGA BRIDGE
        </text>
        <rect
          x={toX(3620)}
          y={26}
          width={Math.max(4, toX(3880) - toX(3620))}
          height={118}
          fill="rgba(87, 83, 78, 0.2)"
          stroke="#57534e"
          strokeWidth="0.8"
          strokeDasharray="3 2"
        />
        <text x={toX(3750)} y={154} fill="#9ca3af" fontSize="8" textAnchor="middle" fontFamily="IBM Plex Mono">
          VINDHYA TUNNEL
        </text>

        {/* Main lines — crisp EI schematic busbars */}
        <line x1={padX} y1={upMainY} x2={w - padX} y2={upMainY} stroke="#506275" strokeWidth="3.5" />
        <line x1={padX} y1={dnMainY} x2={w - padX} y2={dnMainY} stroke="#506275" strokeWidth="3.5" />
        <text x={14} y={upMainY + 3} fill="#8496a9" fontSize="8.5" fontWeight="600" fontFamily="IBM Plex Mono">
          UP
        </text>
        <text x={14} y={dnMainY + 3} fill="#8496a9" fontSize="8.5" fontWeight="600" fontFamily="IBM Plex Mono">
          DN
        </text>
        <text x={w - 30} y={upMainY + 3} fill="#5c6f82" fontSize="8" fontFamily="IBM Plex Mono">
          PRYJ
        </text>
        <text x={w - 30} y={dnMainY + 3} fill="#5c6f82" fontSize="8" fontFamily="IBM Plex Mono">
          NDLS
        </text>

        {/* Stations, platform berths & loop turnouts */}
        {STATIONS.map((st) => {
          const sx = toX(st.zStart);
          const sw = Math.max(24, toX(st.zEnd) - sx);
          const cx = toX(st.zCenter);
          const isSelected = activeStationId === st.id;
          return (
            <g
              key={st.id}
              className={onSelectStation ? 'cursor-pointer' : ''}
              onClick={() => onSelectStation?.(st.id)}
            >
              {st.platforms.some((p) => p.trackLine === 'UP_LOOP') && (
                <path
                  d={`M ${sx - 12} ${upMainY} L ${sx} ${upLoopY} L ${sx + sw} ${upLoopY} L ${sx + sw + 12} ${upMainY}`}
                  fill="none"
                  stroke="#3b4c5e"
                  strokeWidth="2.5"
                />
              )}
              {st.platforms.some((p) => p.trackLine === 'DN_LOOP') && (
                <path
                  d={`M ${sx - 12} ${dnMainY} L ${sx} ${dnLoopY} L ${sx + sw} ${dnLoopY} L ${sx + sw + 12} ${dnMainY}`}
                  fill="none"
                  stroke="#3b4c5e"
                  strokeWidth="2.5"
                />
              )}
              {/* Station yard limits bracket */}
              <rect
                x={sx}
                y={upLoopY - 12}
                width={sw}
                height={102}
                fill={isSelected ? 'rgba(217, 119, 6, 0.08)' : 'rgba(148, 163, 184, 0.03)'}
                stroke={isSelected ? '#d97706' : '#1f2d3b'}
                strokeWidth="1"
              />
              {/* Top station tab label */}
              <rect
                x={cx - 22}
                y={8}
                width={44}
                height={15}
                fill={isSelected ? '#d97706' : '#16202b'}
                stroke={isSelected ? '#f59e0b' : '#2d3d4e'}
                strokeWidth="0.8"
              />
              <text
                x={cx}
                y={18.5}
                fill={isSelected ? '#090e14' : '#cbd5e1'}
                fontSize="9.5"
                fontWeight="700"
                textAnchor="middle"
                fontFamily="IBM Plex Mono"
              >
                {st.code}
              </text>
            </g>
          );
        })}

        {/* Clickable EI Signal Aspect Housings */}
        {signals.map((sig) => {
          if (sig.z < zMin || sig.z > zMax) return null;
          const x = toX(sig.z);
          const isUp = sig.trackLine === 'UP_MAIN';
          const y = isUp ? upMainY - 12 : dnMainY + 12;
          const hasOverride = sig.manualOverride !== 'auto';
          return (
            <g
              key={sig.id}
              className="cursor-pointer"
              onClick={() => onCycleSignal?.(sig.id)}
            >
              <title>
                {sig.name} ({sig.aspect.toUpperCase()}) · Override: {sig.manualOverride} (Click to toggle)
              </title>
              {/* Mast stem */}
              <line
                x1={x}
                y1={isUp ? upMainY - 2 : dnMainY + 2}
                x2={x}
                y2={y}
                stroke="#4d5f72"
                strokeWidth="1.2"
              />
              <rect
                x={x - 5.5}
                y={y - 5.5}
                width={11}
                height={11}
                fill="#0b1117"
                stroke={hasOverride ? '#f8fafc' : '#334456'}
                strokeWidth={hasOverride ? 1.4 : 0.9}
              />
              <circle cx={x} cy={y} r={3.4} fill={sigColor(sig.aspect)} />
            </g>
          );
        })}

        {/* Occupied Train Berth Tags */}
        {trains.map((t) => {
          if (t.z < zMin - 80 || t.z > zMax + 80) return null;
          const x = toX(t.z);
          const y = trackY(t.trackLine);
          const isFocus = t.id === activeTrainId;
          const kmh = Math.round(Math.abs(t.speedMps) * 3.6);
          const badgeFill =
            t.status === 'HELD_AT_SIGNAL'
              ? '#7f1d1d'
              : t.isFreight
              ? '#1e4630'
              : isFocus
              ? '#b45309'
              : '#163b5c';
          const badgeStroke =
            t.status === 'HELD_AT_SIGNAL'
              ? '#ef4444'
              : isFocus
              ? '#fbbf24'
              : t.isFreight
              ? '#22c55e'
              : '#3b82f6';
          return (
            <g
              key={t.id}
              className={onSelectTrain ? 'cursor-pointer' : ''}
              onClick={() => onSelectTrain?.(t.id)}
            >
              <rect
                x={x - 18}
                y={y - 8.5}
                width={36}
                height={17}
                fill={badgeFill}
                stroke={badgeStroke}
                strokeWidth={isFocus ? 1.6 : 1}
              />
              <text
                x={x}
                y={y + 2.8}
                fill="#f1f5f9"
                fontSize="8"
                fontWeight="700"
                textAnchor="middle"
                fontFamily="IBM Plex Mono"
              >
                {t.number}
              </text>
              <text
                x={x}
                y={y + (t.trackLine.startsWith('UP') ? -12 : 18)}
                fill="#b4c4d4"
                fontSize="7"
                textAnchor="middle"
                fontFamily="IBM Plex Mono"
              >
                {t.direction === 1 ? '▸' : '◂'} {kmh}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
};
