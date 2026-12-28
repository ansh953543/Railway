import React, { useState } from 'react';
import { X, Send, Radio, Sun, CloudRain, CloudFog, CloudLightning, Users } from 'lucide-react';
import { PlayerPresence, RadioMessage, WeatherMode } from '../types/railway';
import { ConnectionState } from '../network/multiplayerClient';
import { formatSimTime } from '../simulation/RailwaySimulation';

interface RadioAndEnvDrawerProps {
  open: boolean;
  onClose: () => void;
  radioLog: RadioMessage[];
  onSendChat: (text: string) => void;
  weather: WeatherMode;
  onSetWeather: (w: WeatherMode) => void;
  simTimeMinutes: number;
  onSetSimTime: (minutes: number) => void;
  timeScale: number;
  onSetTimeScale: (scale: number) => void;
  connectionState: ConnectionState;
  roomId: string;
  onJoinRoom: (roomId: string) => void;
  onlinePlayers: PlayerPresence[];
}

export const RadioAndEnvDrawer: React.FC<RadioAndEnvDrawerProps> = ({
  open,
  onClose,
  radioLog,
  onSendChat,
  weather,
  onSetWeather,
  simTimeMinutes,
  onSetSimTime,
  timeScale,
  onSetTimeScale,
  connectionState,
  roomId,
  onJoinRoom,
  onlinePlayers,
}) => {
  const [draft, setDraft] = useState('');
  const [roomInput, setRoomInput] = useState(roomId);

  if (!open) return null;

  const weatherBtns: Array<{ id: WeatherMode; label: string; icon: React.ReactNode }> = [
    { id: 'clear', label: 'Clear', icon: <Sun className="h-3.5 w-3.5" /> },
    { id: 'rain', label: 'Rain', icon: <CloudRain className="h-3.5 w-3.5" /> },
    { id: 'fog', label: 'Fog', icon: <CloudFog className="h-3.5 w-3.5" /> },
    { id: 'storm', label: 'Storm', icon: <CloudLightning className="h-3.5 w-3.5" /> },
  ];

  return (
    <div className="pointer-events-auto fixed right-2.5 top-12 z-30 flex max-h-[82vh] w-[min(350px,92vw)] flex-col rounded-[2px] border border-[#2b3b4c] bg-[#0d131a]/97 shadow-2xl">
      <div className="flex items-center justify-between border-b border-[#22303e] bg-[#080c11] px-3 py-2">
        <div className="flex items-center gap-2 font-mono-nums text-[10px] font-bold uppercase tracking-wider text-amber-400">
          <Radio className="h-3.5 w-3.5" />
          Radio · Weather · Room
        </div>
        <button onClick={onClose} className="p-0.5 text-[#8496a9] hover:text-white">
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="flex-1 space-y-2.5 overflow-y-auto rail-scroll p-2.5 text-xs">
        <section className="rounded-[2px] border border-[#22303e] bg-[#080c11] p-2.5">
          <div className="mb-2 font-mono-nums text-[9px] font-bold uppercase tracking-wider text-[#8ba0b5]">
            Environment & Clock
          </div>
          <div className="mb-2.5 grid grid-cols-4 gap-1">
            {weatherBtns.map((wb) => (
              <button
                key={wb.id}
                onClick={() => onSetWeather(wb.id)}
                className={`flex flex-col items-center gap-1 rounded-[2px] border py-1.5 font-mono-nums text-[9px] font-semibold uppercase ${
                  weather === wb.id
                    ? 'border-amber-500 bg-amber-600/20 text-amber-300'
                    : 'border-[#253240] bg-[#0e141b] text-[#8496a9] hover:text-white'
                }`}
              >
                {wb.icon}
                {wb.label}
              </button>
            ))}
          </div>

          <div className="mb-2">
            <div className="mb-1 flex justify-between font-mono-nums text-[10px]">
              <span className="text-[#8496a9]">TIME OF DAY</span>
              <span className="text-amber-400">{formatSimTime(simTimeMinutes)}</span>
            </div>
            <input
              type="range"
              min={0}
              max={1439}
              value={Math.floor(simTimeMinutes)}
              onChange={(e) => onSetSimTime(Number(e.target.value))}
              className="rail-slider w-full"
            />
          </div>

          <div className="flex items-center justify-between gap-1 font-mono-nums">
            <span className="text-[10px] text-[#8496a9]">TIME SCALE</span>
            <div className="flex gap-1">
              {[1, 5, 15, 60].map((sp) => (
                <button
                  key={sp}
                  onClick={() => onSetTimeScale(sp)}
                  className={`rounded-[2px] border px-2 py-0.5 text-[9px] font-semibold ${
                    timeScale === sp
                      ? 'border-amber-500 bg-amber-600 text-[#080c11]'
                      : 'border-[#253240] bg-[#0e141b] text-[#cbd5e1]'
                  }`}
                >
                  {sp}×
                </button>
              ))}
            </div>
          </div>
        </section>

        <section className="rounded-[2px] border border-[#22303e] bg-[#080c11] p-2.5">
          <div className="mb-1.5 flex items-center justify-between font-mono-nums text-[9px]">
            <span className="flex items-center gap-1.5 font-bold uppercase tracking-wider text-[#8ba0b5]">
              <Users className="h-3.5 w-3.5 text-sky-400" />
              Multiplayer Room
            </span>
            <span
              className={`font-semibold ${
                connectionState === 'connected'
                  ? 'text-emerald-400'
                  : connectionState === 'connecting'
                  ? 'text-amber-400'
                  : 'text-[#6d8094]'
              }`}
            >
              {connectionState === 'connected'
                ? `LIVE · ${onlinePlayers.length}`
                : connectionState === 'connecting'
                ? 'CONNECTING'
                : 'LOCAL'}
            </span>
          </div>
          <div className="mb-2 flex gap-1.5">
            <input
              value={roomInput}
              onChange={(e) => setRoomInput(e.target.value)}
              placeholder="Room ID"
              className="flex-1 rounded-[2px] border border-[#2a3949] bg-[#0e141b] px-2 py-1 font-mono-nums text-[10px] text-white focus:border-amber-500 focus:outline-none"
            />
            <button
              onClick={() => onJoinRoom(roomInput.trim() || 'IR-MAIN')}
              className="rounded-[2px] border border-sky-500 bg-sky-700 px-2.5 py-1 font-mono-nums text-[10px] font-bold uppercase text-white hover:bg-sky-600"
            >
              Join
            </button>
          </div>
          {onlinePlayers.length > 0 && (
            <div className="flex flex-wrap gap-1">
              {onlinePlayers.map((p) => (
                <span
                  key={p.id}
                  className="rounded-[2px] border border-[#253240] bg-[#0e141b] px-1.5 py-0.5 font-mono-nums text-[9px] text-[#cbd5e1]"
                >
                  {p.name} · {p.role.replace('_', ' ')}
                </span>
              ))}
            </div>
          )}
        </section>

        <section className="rounded-[2px] border border-[#22303e] bg-[#080c11] p-2.5">
          <div className="mb-1.5 font-mono-nums text-[9px] font-bold uppercase tracking-wider text-[#8ba0b5]">
            Corridor Radio Log
          </div>
          <div className="mb-2 max-h-[180px] space-y-1 overflow-y-auto rail-scroll pr-1">
            {radioLog.map((m) => (
              <div key={m.id} className="border border-[#1a2531] bg-[#0e141b] px-2 py-1.5 text-[11px]">
                <div className="flex justify-between font-mono-nums text-[9px]">
                  <span className="font-semibold text-amber-400">
                    {m.senderName}{' '}
                    <span className="text-[#6d8094]">({m.senderRole.replace('_', ' ')})</span>
                  </span>
                  <span className="text-[#6d8094]">
                    {formatSimTime(m.timestampSimMin)}
                  </span>
                </div>
                <div className="mt-0.5 text-[11px] text-[#dce5ef]">{m.text}</div>
              </div>
            ))}
          </div>
          <div className="flex gap-1.5">
            <input
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              placeholder="Transmit radio message..."
              onKeyDown={(e) => {
                if (e.key === 'Enter' && draft.trim()) {
                  onSendChat(draft.trim());
                  setDraft('');
                }
              }}
              className="flex-1 rounded-[2px] border border-[#2a3949] bg-[#0e141b] px-2 py-1.5 text-[11px] text-white placeholder-[#5a6d80] focus:border-amber-500 focus:outline-none"
            />
            <button
              onClick={() => {
                if (!draft.trim()) return;
                onSendChat(draft.trim());
                setDraft('');
              }}
              className="rounded-[2px] border border-amber-500 bg-amber-600 px-2.5 py-1.5 text-[#080c11] hover:bg-amber-500"
            >
              <Send className="h-3.5 w-3.5" />
            </button>
          </div>
        </section>
      </div>
    </div>
  );
};
