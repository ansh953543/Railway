import React, { useState } from 'react';
import { CheckSquare, Square, Flag, ChevronDown, ChevronUp } from 'lucide-react';
import { TrainEntity } from '../types/railway';
import { formatSimTime } from '../simulation/RailwaySimulation';

interface GuardPanelProps {
  train: TrainEntity;
  allTrains: TrainEntity[];
  onSelectTrain: (trainId: string) => void;
  onUpdateChecklist: (patch: Partial<TrainEntity['guardChecklist']>) => void;
  onDispatch: () => void;
  onSendRadio: (text: string) => void;
}

export const GuardPanel: React.FC<GuardPanelProps> = ({
  train,
  allTrains,
  onSelectTrain,
  onUpdateChecklist,
  onDispatch,
  onSendRadio,
}) => {
  const [collapsed, setCollapsed] = useState(() => window.matchMedia('(max-width: 768px)').matches);
  const kmh = Math.round(Math.abs(train.speedMps) * 3.6);
  const cl = train.guardChecklist;
  const allChecked =
    cl.brakesTested &&
    cl.doorsClosed &&
    cl.tailLampLit &&
    cl.lineClearConfirmed &&
    cl.boardingComplete;

  const items: Array<{ key: keyof TrainEntity['guardChecklist']; label: string }> = [
    { key: 'brakesTested', label: 'Brake Pipe Pressure Tested' },
    { key: 'boardingComplete', label: 'Passenger Boarding Complete' },
    { key: 'doorsClosed', label: 'All Coach Doors Closed' },
    { key: 'tailLampLit', label: 'Rear LV Board & Tail Lamp Lit' },
    { key: 'lineClearConfirmed', label: 'Starter Signal Clear Confirmed' },
  ];

  return (
    <div className="pointer-events-auto fixed bottom-2.5 left-1/2 z-20 w-[min(940px,97vw)] -translate-x-1/2">
      <div className="flex items-center justify-between px-0.5">
        <div className="flex items-center gap-2 border border-b-0 border-[#2b3b4c] bg-[#0c1218]/96 px-3 py-1 font-mono-nums text-[10px] text-[#cbd5e1]">
          <span className="font-bold text-amber-400">SLR GUARD CABIN</span>
          <span className="text-[#3e5266]">|</span>
          <span>{train.number}</span>
          <span className="text-[#3e5266]">|</span>
          <span>{kmh} KM/H</span>
        </div>
        <button
          onClick={() => setCollapsed((c) => !c)}
          className="flex items-center gap-1 border border-b-0 border-[#2b3b4c] bg-[#0c1218]/96 px-2.5 py-1 font-mono-nums text-[10px] text-[#9fb0c2] hover:text-white"
        >
          {collapsed ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
          {collapsed ? 'SHOW DESK' : 'HIDE'}
        </button>
      </div>

      {!collapsed && (
        <div className="grid grid-cols-1 gap-2.5 rounded-[2px] border border-[#2b3b4c] bg-[#0d131a]/96 p-2.5 shadow-2xl md:grid-cols-[1fr_280px]">
          <div>
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <div className="font-mono-nums text-[10px] font-bold uppercase tracking-wider text-amber-400">
                Readiness Checklist — {train.name}
              </div>
              <select
                value={train.id}
                onChange={(e) => onSelectTrain(e.target.value)}
                className="rounded-[2px] border border-[#2a3949] bg-[#080c11] px-2 py-0.5 font-mono-nums text-[10px] text-[#e5ebf2] focus:border-amber-500 focus:outline-none"
              >
                {allTrains.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.number} · {t.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
              {items.map((item) => {
                const checked = cl[item.key];
                return (
                  <button
                    key={item.key}
                    onClick={() => onUpdateChecklist({ [item.key]: !checked })}
                    className={`flex min-h-[38px] items-center gap-2 rounded-[2px] border px-2.5 py-1.5 text-left text-[11px] font-medium transition-colors ${
                      checked
                        ? 'border-emerald-600/60 bg-[#0d1f17] text-emerald-200'
                        : 'border-[#253240] bg-[#080c11] text-[#b4c4d4] hover:border-amber-500/50'
                    }`}
                  >
                    {checked ? (
                      <CheckSquare className="h-4 w-4 shrink-0 text-emerald-400" />
                    ) : (
                      <Square className="h-4 w-4 shrink-0 text-[#596c80]" />
                    )}
                    {item.label}
                  </button>
                );
              })}
            </div>

            <div className="mt-2.5 flex flex-wrap items-center gap-2">
              <button
                onClick={onDispatch}
                disabled={!allChecked || kmh > 1 || train.doorsOpen || !train.currentStationId}
                title={!allChecked ? 'Complete every readiness check first.' : kmh > 1 || train.doorsOpen ? 'Stop the train and close all doors before dispatch.' : 'Confirm Guard All-Right.'}
                className={`flex min-h-[40px] items-center gap-2 rounded-[2px] border px-4 py-2 font-mono-nums text-[10px] font-bold uppercase tracking-wider transition-colors disabled:cursor-not-allowed disabled:opacity-40 ${
                  allChecked
                    ? 'border-emerald-500 bg-emerald-700 text-white hover:bg-emerald-600'
                    : 'border-amber-500 bg-amber-600 text-[#080c11] hover:bg-amber-500'
                }`}
              >
                <Flag className="h-3.5 w-3.5" />
                Blow Whistle & Give All-Right Flag
              </button>
              <button
                onClick={() => onSendRadio(`Guard ${train.number}: Signal check OK, rear clear of points.`)}
                className="min-h-[40px] rounded-[2px] border border-[#2a3949] bg-[#080c11] px-3 py-2 font-mono-nums text-[10px] text-[#cbd5e1] hover:border-amber-500"
              >
                Radio Loco Pilot: Rear Clear
              </button>
            </div>
          </div>

          <div className="rounded-[2px] border border-[#22303e] bg-[#080c11] p-2.5">
            <div className="mb-1.5 flex items-center justify-between font-mono-nums text-[10px]">
              <span className="font-bold uppercase tracking-wider text-[#9fb0c2]">Scheduled Stops</span>
              <span className="text-sky-400">
                {train.passengersOnboard}/{train.passengerCapacity} PAX
              </span>
            </div>
            <div className="space-y-1 font-mono-nums text-[10px]">
              {train.timetable.map((stop) => (
                <div
                  key={stop.stationId}
                  className="flex items-center justify-between border border-[#1a2531] bg-[#0e141b] px-2 py-1"
                >
                  <div>
                    <span className="font-bold text-amber-400">{stop.stationCode}</span>
                    <span className="ml-1.5 text-[#7e91a5]">PF {stop.platformNumber}</span>
                  </div>
                  <div className="text-[#cbd5e1]">
                    {formatSimTime(stop.scheduledArrivalMin)}
                    <span className="ml-1.5 text-[9px] text-[#6d8094]">
                      {stop.departed ? 'DEPT' : 'SCHD'}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
