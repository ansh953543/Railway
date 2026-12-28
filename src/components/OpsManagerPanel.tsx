import React, { useState } from 'react';
import { ChevronDown, ChevronUp, ShieldAlert, CloudRain } from 'lucide-react';
import { SimulationSnapshot, WeatherMode } from '../types/railway';
import { STATIONS } from '../simulation/worldNetwork';
import { LiveCorridorMap } from './LiveCorridorMap';

interface OpsManagerPanelProps {
  snapshot: SimulationSnapshot;
  onSelectStation: (stationId: string) => void;
  onSelectTrain: (trainId: string) => void;
  onCycleSignal: (signalId: string) => void;
  onToggleGlobalHold: (hold: boolean) => void;
  onSetWeather: (weather: WeatherMode) => void;
  onSetTimeScale: (scale: number) => void;
  onToggleHoldTrain: (trainId: string, hold: boolean) => void;
}

export const OpsManagerPanel: React.FC<OpsManagerPanelProps> = ({
  snapshot,
  onSelectStation,
  onSelectTrain,
  onCycleSignal,
  onToggleGlobalHold,
  onSetWeather,
  onSetTimeScale,
  onToggleHoldTrain,
}) => {
  const [collapsed, setCollapsed] = useState(() => window.matchMedia('(max-width: 768px)').matches);

  const avgDelay =
    snapshot.trains.reduce((acc, t) => acc + t.delayMinutes, 0) /
    Math.max(1, snapshot.trains.length);
  const onTimeCount = snapshot.trains.filter((t) => t.delayMinutes < 2).length;
  const punctualityPct = Math.round((onTimeCount / Math.max(1, snapshot.trains.length)) * 100);
  const totalPax = snapshot.trains.reduce((acc, t) => acc + t.passengersOnboard, 0);
  const activeRedCount = snapshot.signals.filter((s) => s.aspect === 'red').length;

  return (
    <div className="pointer-events-auto fixed bottom-2.5 left-1/2 z-20 w-[min(1140px,97vw)] -translate-x-1/2">
      <div className="flex items-center justify-between px-0.5">
        <div className="flex items-center gap-2.5 border border-b-0 border-[#2b3b4c] bg-[#0c1218]/96 px-3 py-1 font-mono-nums text-[10px] text-[#cbd5e1]">
          <span className="font-bold tracking-wider text-amber-400">NETWORK OPS CENTER</span>
          <span className="text-[#3e5266]">|</span>
          <span className="text-emerald-400">PUNCT {punctualityPct}%</span>
          <span className="text-[#3e5266]">|</span>
          <span>AVG +{avgDelay.toFixed(1)}M</span>
          <span className="hidden text-[#3e5266] sm:inline">|</span>
          <span className="hidden text-sky-300 sm:inline">PAX {totalPax}</span>
          <span className="hidden text-[#3e5266] md:inline">|</span>
          <span className="hidden text-red-400 md:inline">RED {activeRedCount}</span>
        </div>

        <button
          onClick={() => setCollapsed((c) => !c)}
          className="flex items-center gap-1 border border-b-0 border-[#2b3b4c] bg-[#0c1218]/96 px-2.5 py-1 font-mono-nums text-[10px] text-[#9fb0c2] hover:text-white"
        >
          {collapsed ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
          {collapsed ? 'OPEN NOC' : 'MINIMIZE'}
        </button>
      </div>

      {!collapsed && (
        <div className="max-h-[48vh] overflow-y-auto rail-scroll rounded-[2px] border border-[#2b3b4c] bg-[#0d131a]/96 p-2.5 shadow-2xl">
          {/* Top Command Strip */}
          <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2 font-mono-nums text-[10px]">
              <div className="rounded-[2px] border border-[#253240] bg-[#080c11] px-2.5 py-1">
                <span className="text-[#7e91a5]">RED ASPECTS </span>
                <span className="font-bold text-red-400">{activeRedCount}</span>
              </div>
              <div className="flex items-center gap-0.5 rounded-[2px] border border-[#253240] bg-[#080c11] p-0.5">
                <CloudRain className="mx-1 h-3.5 w-3.5 text-[#7e91a5]" />
                {(['clear', 'rain', 'fog', 'storm'] as WeatherMode[]).map((w) => (
                  <button
                    key={w}
                    onClick={() => onSetWeather(w)}
                    className={`px-2 py-0.5 text-[9px] font-semibold uppercase ${
                      snapshot.weather === w ? 'bg-amber-600 text-[#080c11]' : 'text-[#8496a9] hover:text-white'
                    }`}
                  >
                    {w}
                  </button>
                ))}
              </div>
              <div className="flex items-center gap-0.5 rounded-[2px] border border-[#253240] bg-[#080c11] p-0.5">
                {[1, 5, 15, 60].map((sp) => (
                  <button
                    key={sp}
                    onClick={() => onSetTimeScale(sp)}
                    className={`px-2 py-0.5 text-[9px] font-semibold ${
                      snapshot.timeScale === sp ? 'bg-sky-600 text-white' : 'text-[#8496a9] hover:text-white'
                    }`}
                  >
                    {sp}×
                  </button>
                ))}
              </div>
            </div>

            <button
              onClick={() => onToggleGlobalHold(!snapshot.globalHold)}
              className={`flex items-center gap-1.5 rounded-[2px] border px-3 py-1.5 font-mono-nums text-[10px] font-bold uppercase tracking-wider ${
                snapshot.globalHold
                  ? 'border-emerald-500 bg-emerald-700 text-white hover:bg-emerald-600'
                  : 'border-red-500 bg-red-800 text-white hover:bg-red-700'
              }`}
            >
              <ShieldAlert className="h-3.5 w-3.5" />
              {snapshot.globalHold ? 'Restore Auto Signals' : 'Emergency All-Red Hold'}
            </button>
          </div>

          <div className="mb-2.5">
            <LiveCorridorMap
              trains={snapshot.trains}
              signals={snapshot.signals}
              activeStationId={snapshot.activeStationId}
              activeTrainId={snapshot.activeTrainId}
              onSelectStation={onSelectStation}
              onSelectTrain={onSelectTrain}
              onCycleSignal={onCycleSignal}
              height={162}
            />
          </div>

          {/* Station Tiles */}
          <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2 lg:grid-cols-4">
            {STATIONS.map((st) => {
              const crowd = snapshot.stations.find((c) => c.stationId === st.id);
              const nearTrains = snapshot.trains.filter((t) => Math.abs(t.z - st.zCenter) < 420);
              return (
                <div
                  key={st.id}
                  onClick={() => onSelectStation(st.id)}
                  className="cursor-pointer rounded-[2px] border border-[#22303e] bg-[#080c11] p-2 transition-colors hover:border-amber-500/70"
                >
                  <div className="flex items-center justify-between font-mono-nums">
                    <span className="text-xs font-bold text-amber-400">{st.code}</span>
                    <span className="text-[9px] text-[#7e91a5]">{st.platforms.length} PF</span>
                  </div>
                  <div className="text-[11px] font-medium text-[#e5ebf2]">{st.name}</div>
                  <div className="mt-1 flex items-center justify-between font-mono-nums text-[9px] text-[#8496a9]">
                    <span>WAIT {Math.round(crowd?.waitingPassengers ?? 0)}</span>
                    <span>NEAR {nearTrains.length}</span>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="mt-2 flex flex-wrap gap-1">
            {snapshot.trains.map((t) => (
              <button
                key={t.id}
                onClick={() => onToggleHoldTrain(t.id, !t.heldByControl)}
                className={`rounded-[2px] border px-2 py-1 font-mono-nums text-[10px] font-medium ${
                  t.heldByControl
                    ? 'border-red-600/70 bg-[#231012] text-red-200'
                    : 'border-[#253240] bg-[#080c11] text-[#cbd5e1] hover:border-amber-500'
                }`}
              >
                <span className="font-bold text-amber-400">{t.number}</span>{' '}
                {t.heldByControl ? 'HELD (CLEAR)' : `${Math.round(Math.abs(t.speedMps) * 3.6)} KM/H`}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
