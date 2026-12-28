import React, { useState } from 'react';
import {
  TrainFront,
  Building2,
  Flag,
  TicketCheck,
  Network,
  ArrowRight,
} from 'lucide-react';
import { CareerRole } from '../types/railway';

interface CareerSelectorProps {
  playerName: string;
  roomId: string;
  onStart: (role: CareerRole, name: string, room: string) => void;
}

const CAREERS: Array<{
  role: CareerRole;
  code: string;
  title: string;
  subtitle: string;
  detail: string;
  icon: React.ReactNode;
}> = [
  {
    role: 'loco_pilot',
    code: 'LP-01',
    title: 'Loco Pilot',
    subtitle: 'WAP-7 · WDP-4D · WAG-9 · VB-200',
    detail: 'Operate the 3D driving desk, traction notches, A9 air brakes, horn, headlamps, wipers, pantograph, and aspect signals.',
    icon: <TrainFront className="h-4 w-4" />,
  },
  {
    role: 'station_master',
    code: 'SM-02',
    title: 'Station Master',
    subtitle: 'NDLS · GZB · CNB · PRYJ Interlocking',
    detail: 'Manage track occupancy, platform routing, manual signal overrides, delay recovery, and bilingual station PA broadcasts.',
    icon: <Building2 className="h-4 w-4" />,
  },
  {
    role: 'guard',
    code: 'TM-03',
    title: 'Train Guard',
    subtitle: 'Rear SLR Brake Van & Dispatch',
    detail: 'Inspect brake continuity and rear LV lamp from the trailing cab, clear readiness checks, and authorise departure.',
    icon: <Flag className="h-4 w-4" />,
  },
  {
    role: 'tte',
    code: 'TTE-04',
    title: 'Ticket Examiner',
    subtitle: 'Coaches A1 · B1 · B2 · SLR',
    detail: 'Verify passenger PNRs, upgrade RAC/WL berths, collect EFT penalties, and respond to live timetable enquiries.',
    icon: <TicketCheck className="h-4 w-4" />,
  },
  {
    role: 'ops_manager',
    code: 'COM-05',
    title: 'Operations Manager',
    subtitle: 'Northern Zone Control Center',
    detail: 'Monitor corridor punctuality, control weather and clock speed, hold sections, and execute emergency all-red stops.',
    icon: <Network className="h-4 w-4" />,
  },
];

export const CareerSelector: React.FC<CareerSelectorProps> = ({
  playerName,
  roomId,
  onStart,
}) => {
  const [name, setName] = useState(playerName);
  const [room, setRoom] = useState(roomId);
  const [selected, setSelected] = useState<CareerRole>('loco_pilot');

  return (
    <div className="pointer-events-auto fixed inset-0 z-40 flex items-center justify-center bg-[#060a0f]/78 p-3 sm:p-5">
      <div className="max-h-[94vh] w-full max-w-[980px] overflow-y-auto rail-scroll rounded-[2px] border border-[#2d3d4e] bg-[#0d131a]/96 shadow-2xl">
        {/* Top classification bar */}
        <div className="flex items-center justify-between border-b border-[#23303d] bg-[#080c11] px-5 py-2 text-[10px] font-mono-nums tracking-[0.16em] text-[#8496a9]">
          <span>INDIAN RAILWAYS · NORTHERN / NCR CORRIDOR</span>
          <span className="hidden sm:inline">25 kV AC · BROAD GAUGE 1676 MM</span>
        </div>

        <div className="p-5 sm:p-6">
          <div className="mb-5 flex flex-col justify-between gap-4 border-b border-[#23303d] pb-5 sm:flex-row sm:items-end">
            <div>
              <div className="font-mono-nums text-[11px] font-medium tracking-[0.14em] text-amber-500">
                NDLS — GZB — CNB — PRYJ
              </div>
              <h1 className="font-display mt-1 text-4xl font-bold leading-none tracking-tight text-[#edf2f7] sm:text-5xl">
                BHARAT RAIL 3D
              </h1>
              <p className="mt-2 max-w-xl text-[13px] leading-relaxed text-[#9fb0c2]">
                Realistic railway operations simulator with six independent AI services, four-aspect block signalling, station interlocking, dynamic weather, and live multiplayer control rooms.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 sm:flex-col sm:items-end">
              <label className="flex flex-col gap-0.5 text-[10px] font-mono-nums uppercase tracking-wider text-[#7e91a5]">
                Crew Name
                <input
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Crew Name"
                  className="w-48 rounded-[2px] border border-[#2b3b4c] bg-[#080c11] px-2.5 py-1.5 text-xs text-[#edf2f7] placeholder-[#526578] focus:border-amber-500 focus:outline-none"
                />
              </label>
              <label className="flex flex-col gap-0.5 text-[10px] font-mono-nums uppercase tracking-wider text-[#7e91a5]">
                Control Room ID
                <input
                  value={room}
                  onChange={(e) => setRoom(e.target.value)}
                  placeholder="IR-MAIN"
                  className="w-48 rounded-[2px] border border-[#2b3b4c] bg-[#080c11] px-2.5 py-1.5 font-mono-nums text-xs text-amber-400 placeholder-[#526578] focus:border-amber-500 focus:outline-none"
                />
              </label>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {CAREERS.map((c) => {
              const active = selected === c.role;
              return (
                <button
                  key={c.role}
                  onClick={() => setSelected(c.role)}
                  className={`flex flex-col rounded-[2px] border p-3.5 text-left transition-colors ${
                    active
                      ? 'border-amber-500 bg-[#171f29] text-white'
                      : 'border-[#23303d] bg-[#090e14] text-[#cbd5e1] hover:border-[#3d5268] hover:bg-[#0f161f]'
                  }`}
                >
                  <div className="flex items-center justify-between border-b border-[#1d2834] pb-2">
                    <span className={`inline-flex items-center gap-2 ${active ? 'text-amber-400' : 'text-[#7c90a4]'}`}>
                      {c.icon}
                      <span className="font-mono-nums text-[10px] tracking-widest">{c.code}</span>
                    </span>
                    <span
                      className={`font-mono-nums text-[9px] tracking-wider px-1.5 py-0.5 border ${
                        active
                          ? 'border-amber-500/70 bg-amber-500/15 text-amber-400'
                          : 'border-[#253240] text-[#6d8094]'
                      }`}
                    >
                      {active ? 'ACTIVE' : 'ASSIGN'}
                    </span>
                  </div>
                  <div className="font-display mt-2.5 text-xl font-bold leading-tight tracking-wide text-[#edf2f7]">
                    {c.title}
                  </div>
                  <div className="mt-0.5 font-mono-nums text-[10px] text-amber-400/85">
                    {c.subtitle}
                  </div>
                  <p className="mt-2 text-[11px] leading-relaxed text-[#8fa1b4]">{c.detail}</p>
                </button>
              );
            })}
          </div>

          <div className="mt-5 flex flex-col items-center justify-between gap-3 border-t border-[#23303d] pt-4 sm:flex-row">
            <div className="font-mono-nums text-[10px] tracking-wide text-[#8496a9]">
              <span className="text-[#dce5ef]">W/S</span> NOTCH ·{' '}
              <span className="text-[#dce5ef]">SPACE</span> BRAKE ·{' '}
              <span className="text-[#dce5ef]">H</span> HORN ·{' '}
              <span className="text-[#dce5ef]">E</span> E-STOP ·{' '}
              <span className="text-[#dce5ef]">C</span> CAMERA
            </div>
            <button
              onClick={() => onStart(selected, name.trim() || 'Crew Member', room.trim() || 'IR-MAIN')}
              className="flex min-h-[42px] w-full items-center justify-center gap-2 rounded-[2px] border border-amber-500 bg-amber-600 px-6 py-2 text-xs font-bold uppercase tracking-[0.12em] text-[#090e14] transition-colors hover:bg-amber-500 sm:w-auto"
            >
              Report On Duty
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
