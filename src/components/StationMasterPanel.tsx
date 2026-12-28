import React, { useState } from 'react';
import { Megaphone, AlertTriangle, ChevronDown, ChevronUp } from 'lucide-react';
import { SimulationSnapshot } from '../types/railway';
import { formatSimTime } from '../simulation/RailwaySimulation';
import { STATIONS } from '../simulation/worldNetwork';
import { LiveCorridorMap } from './LiveCorridorMap';

interface StationMasterPanelProps {
  snapshot: SimulationSnapshot;
  stationId: string;
  onSelectStation: (stationId: string) => void;
  onSelectTrain: (trainId: string) => void;
  onCycleSignal: (signalId: string) => void;
  onAssignPlatform: (trainId: string, stationId: string, platformNumber: number) => void;
  onToggleHoldTrain: (trainId: string, hold: boolean) => void;
  onAnnounce: (stationId: string, text: string) => void;
}

export const StationMasterPanel: React.FC<StationMasterPanelProps> = ({
  snapshot,
  stationId,
  onSelectStation,
  onSelectTrain,
  onCycleSignal,
  onAssignPlatform,
  onToggleHoldTrain,
  onAnnounce,
}) => {
  const [collapsed, setCollapsed] = useState(() => window.matchMedia('(max-width: 768px)').matches);
  const [paText, setPaText] = useState('');
  const station = STATIONS.find((s) => s.id === stationId) ?? STATIONS[0];
  const crowd = snapshot.stations.find((s) => s.stationId === station.id);

  const sendPreset = (text: string) => {
    onAnnounce(station.id, text);
  };

  return (
    <div className="pointer-events-auto fixed bottom-2.5 left-1/2 z-20 w-[min(1140px,97vw)] -translate-x-1/2">
      <div className="flex items-center justify-between px-0.5">
        <div className="flex items-center gap-2 border border-b-0 border-[#2b3b4c] bg-[#0c1218]/96 px-3 py-1 font-mono-nums text-[10px] text-[#cbd5e1]">
          <span className="font-bold tracking-wider text-amber-400">
            {station.code} EI CONTROL
          </span>
          <span className="text-[#3e5266]">|</span>
          <span>WAIT {Math.round(crowd?.waitingPassengers ?? 0)}</span>
          <span className="text-[#3e5266]">|</span>
          <span>{station.platforms.length} PF</span>
          <span className="hidden text-[#3e5266] sm:inline">|</span>
          <span className="hidden text-[#8496a9] sm:inline">{snapshot.trains.length} ACTIVE</span>
        </div>

        <button
          onClick={() => setCollapsed((c) => !c)}
          className="flex items-center gap-1 border border-b-0 border-[#2b3b4c] bg-[#0c1218]/96 px-2.5 py-1 font-mono-nums text-[10px] text-[#9fb0c2] hover:text-white"
        >
          {collapsed ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
          {collapsed ? 'OPEN CONTROL ROOM' : 'MINIMIZE'}
        </button>
      </div>

      {!collapsed && (
        <div className="max-h-[48vh] overflow-y-auto rail-scroll rounded-[2px] border border-[#2b3b4c] bg-[#0d131a]/96 p-2.5 shadow-2xl">
          {/* Station tabs + conflict banner */}
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1">
              {STATIONS.map((s) => (
                <button
                  key={s.id}
                  onClick={() => onSelectStation(s.id)}
                  className={`rounded-[2px] border px-2.5 py-1 font-mono-nums text-[10px] font-semibold transition-colors ${
                    s.id === station.id
                      ? 'border-amber-500 bg-amber-600 text-[#080c11]'
                      : 'border-[#253240] bg-[#080c11] text-[#9fb0c2] hover:border-[#3d5268] hover:text-white'
                  }`}
                >
                  {s.code} · {s.name}
                </button>
              ))}
            </div>

            {snapshot.conflictWarnings.length > 0 && (
              <div className="flex items-center gap-1.5 rounded-[2px] border border-red-600/70 bg-[#241012] px-2.5 py-1 font-mono-nums text-[10px] font-medium text-red-200">
                <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-red-400" />
                {snapshot.conflictWarnings[0]}
              </div>
            )}
          </div>

          {/* Live EI Track Occupancy Diagram */}
          <div className="mb-2.5">
            <div className="mb-1 flex items-center justify-between font-mono-nums text-[9px] uppercase tracking-wider text-[#7e91a5]">
              <span>Track Occupancy & Aspects — Click Signal Mast to Cycle Auto / Red / Green</span>
              <span className="text-[#9fb0c2]">{snapshot.trains.length} Active Services</span>
            </div>
            <LiveCorridorMap
              trains={snapshot.trains}
              signals={snapshot.signals}
              activeStationId={station.id}
              activeTrainId={snapshot.activeTrainId}
              onSelectStation={onSelectStation}
              onSelectTrain={onSelectTrain}
              onCycleSignal={onCycleSignal}
              height={162}
            />
          </div>

          <div className="grid grid-cols-1 gap-2.5 lg:grid-cols-[1fr_290px]">
            {/* Tabular Arrival/Departure Board */}
            <div className="overflow-x-auto rail-scroll rounded-[2px] border border-[#22303e] bg-[#080c11]">
              <table className="w-full min-w-[540px] text-left font-mono-nums text-[10px]">
                <thead className="border-b border-[#22303e] bg-[#0c1218] text-[9px] uppercase tracking-wider text-[#7e91a5]">
                  <tr>
                    <th className="px-2.5 py-1.5">Train</th>
                    <th className="px-2 py-1.5">Route</th>
                    <th className="px-2 py-1.5">Sched</th>
                    <th className="px-2 py-1.5">Platform</th>
                    <th className="px-2 py-1.5">Speed</th>
                    <th className="px-2 py-1.5">Delay</th>
                    <th className="px-2 py-1.5">Status</th>
                    <th className="px-2 py-1.5 text-right">Route</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#17212c]">
                  {snapshot.trains.map((t) => {
                    const stop = t.timetable.find((st) => st.stationId === station.id);
                    const kmh = Math.round(Math.abs(t.speedMps) * 3.6);
                    return (
                      <tr key={t.id} className="hover:bg-[#111923]">
                        <td className="px-2.5 py-1.5 font-sans text-[11px] font-medium text-[#e5ebf2]">
                          <button
                            onClick={() => onSelectTrain(t.id)}
                            className="text-left hover:text-amber-400"
                          >
                            <span className="font-mono-nums font-bold text-amber-400">{t.number}</span>{' '}
                            {t.name}
                          </button>
                        </td>
                        <td className="px-2 py-1.5 text-[#8496a9]">
                          {t.origin}→{t.destination}
                        </td>
                        <td className="px-2 py-1.5 text-[#cbd5e1]">
                          {stop ? formatSimTime(stop.scheduledArrivalMin) : '--:--'}
                        </td>
                        <td className="px-2 py-1.5">
                          <select
                            value={stop?.platformNumber ?? t.assignedPlatform}
                            onChange={(e) => onAssignPlatform(t.id, station.id, Number(e.target.value))}
                            className="rounded-[2px] border border-[#2a3949] bg-[#0e141b] px-1.5 py-0.5 text-[10px] text-[#e5ebf2] focus:border-amber-500 focus:outline-none"
                          >
                            {station.platforms.map((p) => (
                              <option key={p.id} value={p.number}>
                                PF {p.number} ({p.trackLine.startsWith('UP') ? 'UP' : 'DN'})
                              </option>
                            ))}
                          </select>
                        </td>
                        <td className="px-2 py-1.5 text-[#e5ebf2]">{kmh} km/h</td>
                        <td className={`px-2 py-1.5 font-semibold ${t.delayMinutes >= 3 ? 'text-red-400' : 'text-emerald-400'}`}>
                          {t.delayMinutes >= 1 ? `+${Math.round(t.delayMinutes)}m` : 'RT'}
                        </td>
                        <td className="px-2 py-1.5 text-[9px] text-[#9fb0c2]">
                          {t.status.replace(/_/g, ' ')}
                        </td>
                        <td className="px-2 py-1.5 text-right">
                          <button
                            onClick={() => onToggleHoldTrain(t.id, !t.heldByControl)}
                            className={`rounded-[2px] border px-2 py-0.5 text-[9px] font-bold uppercase tracking-wider ${
                              t.heldByControl
                                ? 'border-emerald-500 bg-emerald-700 text-white hover:bg-emerald-600'
                                : 'border-red-700/70 bg-[#231012] text-red-300 hover:bg-red-900'
                            }`}
                          >
                            {t.heldByControl ? 'Clear' : 'Hold'}
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Station PA Announcement Desk */}
            <div className="flex flex-col justify-between gap-2 rounded-[2px] border border-[#22303e] bg-[#080c11] p-2.5">
              <div>
                <div className="mb-1.5 flex items-center gap-1.5 font-mono-nums text-[10px] font-bold uppercase tracking-wider text-amber-400">
                  <Megaphone className="h-3.5 w-3.5" />
                  Station PA Broadcast
                </div>
                <div className="mb-2 flex flex-wrap gap-1">
                  <button
                    onClick={() =>
                      sendPreset(
                        `May I have your attention please. Train 12951 Mumbai Rajdhani Express is ready for departure from Platform 2.`
                      )
                    }
                    className="rounded-[2px] border border-[#2a3949] bg-[#0e141b] px-2 py-1 font-mono-nums text-[9px] text-[#cbd5e1] hover:border-amber-500"
                  >
                    12951 DEPT
                  </button>
                  <button
                    onClick={() =>
                      sendPreset(
                        `Attention passengers at ${station.name}. Please stay behind the yellow safety line while express trains pass.`
                      )
                    }
                    className="rounded-[2px] border border-[#2a3949] bg-[#0e141b] px-2 py-1 font-mono-nums text-[9px] text-[#cbd5e1] hover:border-amber-500"
                  >
                    SAFETY LINE
                  </button>
                </div>
                <div className="flex gap-1.5">
                  <input
                    value={paText}
                    onChange={(e) => setPaText(e.target.value)}
                    placeholder="Enter PA message..."
                    className="flex-1 rounded-[2px] border border-[#2a3949] bg-[#0e141b] px-2 py-1.5 text-[11px] text-white placeholder-[#5a6d80] focus:border-amber-500 focus:outline-none"
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && paText.trim()) {
                        sendPreset(paText.trim());
                        setPaText('');
                      }
                    }}
                  />
                  <button
                    onClick={() => {
                      if (!paText.trim()) return;
                      sendPreset(paText.trim());
                      setPaText('');
                    }}
                    className="rounded-[2px] border border-amber-500 bg-amber-600 px-2.5 py-1.5 font-mono-nums text-[10px] font-bold uppercase text-[#080c11] hover:bg-amber-500"
                  >
                    Send
                  </button>
                </div>
              </div>
              <div className="border-t border-[#1a2531] pt-1.5 text-[10px] text-[#7e91a5]">
                LAST PA: <span className="text-[#d6e0ea]">{crowd?.lastAnnouncement}</span>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
