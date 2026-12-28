import React, { useState } from 'react';
import { TrainFront, Building2, Flag, TicketCheck, Network, ArrowRight, RadioTower, ShieldCheck } from 'lucide-react';
import { CareerRole } from '../types/railway';

interface CareerSelectorProps {
  playerName: string;
  roomId: string;
  onStart: (role: CareerRole, name: string, room: string) => void;
}

const CAREERS: Array<{ role: CareerRole; code: string; title: string; subtitle: string; detail: string; icon: React.ReactNode }> = [
  { role: 'loco_pilot', code: '01', title: 'Loco Pilot', subtitle: 'TRACTION & TRAIN HANDLING', detail: 'Drive the selected locomotive. Manage power, air brakes, vigilance, signals and train readiness.', icon: <TrainFront className="h-5 w-5" /> },
  { role: 'station_master', code: '02', title: 'Station Master', subtitle: 'STATION & ROUTE CONTROL', detail: 'Set routes, assign platforms, manage signals and coordinate arrivals and departures.', icon: <Building2 className="h-5 w-5" /> },
  { role: 'guard', code: '03', title: 'Train Guard', subtitle: 'TRAIN SAFETY & DISPATCH', detail: 'Complete departure checks, coordinate with the locomotive and give the All-Right indication.', icon: <Flag className="h-5 w-5" /> },
  { role: 'tte', code: '04', title: 'Ticket Examiner', subtitle: 'PASSENGER SERVICES', detail: 'Inspect passenger reservations, verify PNRs, manage berth upgrades and handle ticket enquiries.', icon: <TicketCheck className="h-5 w-5" /> },
  { role: 'ops_manager', code: '05', title: 'Operations Manager', subtitle: 'NETWORK OPERATIONS', detail: 'Monitor the corridor, manage disruption, review punctuality and coordinate traffic restrictions.', icon: <Network className="h-5 w-5" /> },
];

export const CareerSelector: React.FC<CareerSelectorProps> = ({ playerName, roomId, onStart }) => {
  const [name, setName] = useState(playerName);
  const [room, setRoom] = useState(roomId);
  const [selected, setSelected] = useState<CareerRole>('loco_pilot');
  const selectedCareer = CAREERS.find((career) => career.role === selected)!;

  return (
    <div className="pointer-events-auto fixed inset-0 z-40 flex items-center justify-center overflow-y-auto bg-[#080d10]/90 p-3 sm:p-6">
      <main className="my-auto w-full max-w-[1080px] overflow-hidden border border-[#34433d] bg-[#101713] shadow-[0_24px_90px_rgba(0,0,0,0.58)]">
        <header className="flex flex-wrap items-center justify-between gap-2 border-b border-[#34433d] bg-[#0b100d] px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center border border-[#65754a] bg-[#1b281b] text-[#d6b45b]"><RadioTower className="h-5 w-5" /></div>
            <div><div className="font-mono-nums text-[10px] tracking-[0.2em] text-[#b6c0a5]">INDIAN RAILWAYS</div><div className="text-[11px] tracking-[0.12em] text-[#738174]">SIMULATION & OPERATIONS DIVISION</div></div>
          </div>
          <div className="flex items-center gap-2 font-mono-nums text-[10px] tracking-[0.12em] text-[#a8b29e]"><span className="h-2 w-2 bg-[#7f9a5a]" />SIMULATION READY <span className="mx-1 text-[#455247]">/</span> 25 kV AC <span className="mx-1 text-[#455247]">/</span> 1676 mm BG</div>
        </header>

        <div className="grid gap-0 lg:grid-cols-[1fr_300px]">
          <section className="p-4 sm:p-6 lg:p-7">
            <div className="mb-6 border-b border-[#354238] pb-5">
              <div className="mb-2 font-mono-nums text-[10px] tracking-[0.22em] text-[#c4a65a]">NORTHERN & NORTH CENTRAL RAILWAY · CORRIDOR CONTROL</div>
              <h1 className="font-display text-4xl font-bold leading-none tracking-[0.035em] text-[#eef0e7] sm:text-5xl">BHARAT RAIL <span className="text-[#c4a65a]">3D</span></h1>
              <p className="mt-3 max-w-2xl text-sm leading-6 text-[#aab5a8]">Take charge of a working railway corridor. Select your duty, report to the control room and coordinate live train operations.</p>
              <div className="mt-5 flex flex-wrap items-center gap-x-4 gap-y-2 font-mono-nums text-[10px] tracking-[0.12em] text-[#879487]">
                <span>NEW DELHI <b className="text-[#c4a65a]">NDLS</b></span><span className="text-[#52604f]">━━━━</span>
                <span>GHAZIABAD <b className="text-[#c4a65a]">GZB</b></span><span className="text-[#52604f]">━━━━</span>
                <span>KANPUR <b className="text-[#c4a65a]">CNB</b></span><span className="text-[#52604f]">━━━━</span>
                <span>PRAYAGRAJ <b className="text-[#c4a65a]">PRYJ</b></span>
              </div>
            </div>

            <div className="mb-3 flex items-end justify-between gap-3">
              <div><div className="font-mono-nums text-[10px] tracking-[0.18em] text-[#c4a65a]">DUTY ALLOCATION</div><h2 className="mt-1 text-lg font-semibold text-[#e8ede4]">Select your operating role</h2></div>
              <div className="hidden font-mono-nums text-[10px] text-[#778477] sm:block">05 POSTS AVAILABLE</div>
            </div>

            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {CAREERS.map((career) => {
                const active = selected === career.role;
                return (
                  <button key={career.role} type="button" aria-pressed={active} onClick={() => setSelected(career.role)}
                    className={`group relative flex min-h-[132px] flex-col border p-4 text-left transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#d2b45f] ${active ? 'border-[#c4a65a] bg-[#202a20]' : 'border-[#354238] bg-[#141d17] hover:border-[#78845c] hover:bg-[#19231b]'}`}>
                    <span className="absolute right-3 top-3 font-mono-nums text-[10px] tracking-widest text-[#758273]">{career.code}</span>
                    <span className={`mb-3 flex h-9 w-9 items-center justify-center border ${active ? 'border-[#c4a65a] bg-[#303a25] text-[#e0c16e]' : 'border-[#455345] bg-[#1b261e] text-[#9daa91]'}`}>{career.icon}</span>
                    <span className="font-display text-xl font-semibold tracking-wide text-[#edf0e8]">{career.title}</span>
                    <span className={`mt-0.5 font-mono-nums text-[9px] tracking-[0.13em] ${active ? 'text-[#d5b85f]' : 'text-[#899783]'}`}>{career.subtitle}</span>
                    <span className="mt-2 text-[11px] leading-[1.55] text-[#a7b1a4]">{career.detail}</span>
                    {active && <span className="absolute bottom-0 left-0 h-[3px] w-full bg-[#c4a65a]" />}
                  </button>
                );
              })}
            </div>
          </section>

          <aside className="border-t border-[#354238] bg-[#0d140f] p-4 sm:p-6 lg:border-l lg:border-t-0">
            <div className="mb-5 flex items-center gap-2 border-b border-[#354238] pb-3"><ShieldCheck className="h-4 w-4 text-[#c4a65a]" /><span className="font-mono-nums text-[10px] tracking-[0.16em] text-[#c4a65a]">CREW REGISTRATION</span></div>
            <label className="mb-4 flex flex-col gap-2 text-[10px] font-mono-nums tracking-[0.12em] text-[#98a591]">CREW / PLAYER NAME
              <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Enter crew name" className="min-h-11 w-full border border-[#3a493c] bg-[#080e0a] px-3 text-sm text-[#edf0e8] placeholder-[#667365] outline-none focus:border-[#c4a65a]" />
            </label>
            <label className="mb-5 flex flex-col gap-2 text-[10px] font-mono-nums tracking-[0.12em] text-[#98a591]">MULTIPLAYER CONTROL ROOM
              <input value={room} onChange={(e) => setRoom(e.target.value)} placeholder="IR-MAIN" className="min-h-11 w-full border border-[#3a493c] bg-[#080e0a] px-3 font-mono-nums text-sm text-[#d6b45b] placeholder-[#667365] outline-none focus:border-[#c4a65a]" />
              <span className="text-[10px] leading-4 tracking-normal text-[#718071]">Players using the same room ID can meet when the multiplayer server is available.</span>
            </label>
            <div className="mb-5 border-y border-[#354238] py-3"><div className="font-mono-nums text-[9px] tracking-[0.16em] text-[#788675]">SELECTED DUTY</div><div className="mt-1 text-lg font-semibold text-[#eef0e7]">{selectedCareer.title}</div><div className="mt-1 font-mono-nums text-[10px] text-[#c4a65a]">{selectedCareer.subtitle}</div></div>
            <button type="button" onClick={() => onStart(selected, name.trim() || 'Crew Member', room.trim() || 'IR-MAIN')} className="flex min-h-12 w-full items-center justify-between border border-[#d0b35e] bg-[#b9943d] px-4 text-xs font-bold tracking-[0.14em] text-[#11170f] transition-colors hover:bg-[#d0b35e] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#e7cf8a]"><span>REPORT FOR DUTY</span><ArrowRight className="h-4 w-4" /></button>
            <div className="mt-4 font-mono-nums text-[9px] leading-5 tracking-[0.08em] text-[#718071]">KEYBOARD CONTROLS<br />W / S · TRACTION &nbsp; SPACE · BRAKE<br />H · HORN &nbsp; E · EMERGENCY BRAKE<br />C · CAMERA SELECTION</div>
          </aside>
        </div>

        <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-[#354238] bg-[#0a100c] px-4 py-3 font-mono-nums text-[9px] tracking-[0.12em] text-[#758174] sm:px-6"><span>BHARAT RAIL 3D · OPERATIONS SIMULATOR</span><span>TRAIN MOVEMENT SUBJECT TO SIGNAL & ROUTE CONDITIONS</span></footer>
      </main>
    </div>
  );
};
