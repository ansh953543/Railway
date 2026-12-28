import React, { useState } from 'react';
import { ChevronDown, ChevronUp, MessageSquare, Check, IndianRupee } from 'lucide-react';
import { PassengerRecord, TrainEntity } from '../types/railway';

interface TtePanelProps {
  records: PassengerRecord[];
  revenueInr: number;
  inspectedCount: number;
  trainNumber: string;
  allTrains: TrainEntity[];
  activeTrainId: string;
  onSelectTrain: (trainId: string) => void;
  onInspect: (passengerId: string, action: 'verify' | 'fine' | 'upgrade') => void;
  onAnswerEnquiry: (passengerId: string) => void;
}

export const TtePanel: React.FC<TtePanelProps> = ({
  records,
  revenueInr,
  inspectedCount,
  trainNumber,
  allTrains,
  activeTrainId,
  onSelectTrain,
  onInspect,
  onAnswerEnquiry,
}) => {
  const [collapsed, setCollapsed] = useState(() => window.matchMedia('(max-width: 768px)').matches);
  const [coachFilter, setCoachFilter] = useState('ALL');
  const coaches = ['ALL', 'A1', 'B1', 'B2', 'SLR'];

  const filtered = coachFilter === 'ALL' ? records : records.filter((r) => r.coach === coachFilter);
  const enquiries = records.filter((r) => r.enquiryText);

  const statusColor = (status: PassengerRecord['status']) => {
    switch (status) {
      case 'VERIFIED':
        return 'text-emerald-400';
      case 'CONFIRMED':
        return 'text-sky-300';
      case 'RAC':
        return 'text-amber-400';
      case 'WL':
        return 'text-orange-400';
      case 'TICKETLESS':
        return 'text-red-400 font-bold';
      case 'FINED':
        return 'text-purple-300';
    }
  };

  return (
    <div className="pointer-events-auto fixed bottom-2.5 left-1/2 z-20 w-[min(1080px,97vw)] -translate-x-1/2">
      <div className="flex items-center justify-between px-0.5">
        <div className="flex items-center gap-2 border border-b-0 border-[#2b3b4c] bg-[#0c1218]/96 px-3 py-1 font-mono-nums text-[10px] text-[#cbd5e1]">
          <span className="font-bold tracking-wider text-amber-400">
            TTE TERMINAL · {trainNumber}
          </span>
          <span className="text-[#3e5266]">|</span>
          <span>CHECKED {inspectedCount}/{records.length}</span>
          <span className="text-[#3e5266]">|</span>
          <span className="inline-flex items-center text-emerald-400">
            <IndianRupee className="h-3 w-3" />
            {revenueInr}
          </span>
        </div>

        <button
          onClick={() => setCollapsed((c) => !c)}
          className="flex items-center gap-1 border border-b-0 border-[#2b3b4c] bg-[#0c1218]/96 px-2.5 py-1 font-mono-nums text-[10px] text-[#9fb0c2] hover:text-white"
        >
          {collapsed ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
          {collapsed ? 'OPEN MANIFEST' : 'MINIMIZE'}
        </button>
      </div>

      {!collapsed && (
        <div className="max-h-[46vh] overflow-y-auto rail-scroll rounded-[2px] border border-[#2b3b4c] bg-[#0d131a]/96 p-2.5 shadow-2xl">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1">
              <span className="mr-1 font-mono-nums text-[10px] uppercase text-[#7e91a5]">Coach:</span>
              {coaches.map((c) => (
                <button
                  key={c}
                  onClick={() => setCoachFilter(c)}
                  className={`rounded-[2px] border px-2.5 py-1 font-mono-nums text-[10px] font-semibold ${
                    coachFilter === c
                      ? 'border-amber-500 bg-amber-600 text-[#080c11]'
                      : 'border-[#253240] bg-[#080c11] text-[#9fb0c2] hover:border-[#3d5268]'
                  }`}
                >
                  {c}
                </button>
              ))}
            </div>
            <select
              value={activeTrainId}
              onChange={(e) => onSelectTrain(e.target.value)}
              className="rounded-[2px] border border-[#2a3949] bg-[#080c11] px-2 py-1 font-mono-nums text-[10px] text-[#e5ebf2] focus:border-amber-500 focus:outline-none"
            >
              {allTrains.filter((t) => !t.isFreight).map((t) => (
                <option key={t.id} value={t.id}>
                  {t.number} · {t.name}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-1 gap-2.5 lg:grid-cols-[1fr_290px]">
            <div className="overflow-x-auto rail-scroll rounded-[2px] border border-[#22303e] bg-[#080c11]">
              <table className="w-full min-w-[540px] text-left font-mono-nums text-[10px]">
                <thead className="border-b border-[#22303e] bg-[#0c1218] text-[9px] uppercase tracking-wider text-[#7e91a5]">
                  <tr>
                    <th className="px-2.5 py-1.5">Passenger</th>
                    <th className="px-2 py-1.5">PNR</th>
                    <th className="px-2 py-1.5">Coach / Berth</th>
                    <th className="px-2 py-1.5">Journey</th>
                    <th className="px-2 py-1.5">Status</th>
                    <th className="px-2 py-1.5 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#17212c]">
                  {filtered.map((rec) => (
                    <tr key={rec.id} className="hover:bg-[#111923]">
                      <td className="px-2.5 py-1.5 font-sans text-[11px] font-medium text-[#e5ebf2]">
                        {rec.name} <span className="text-[#6d8094]">({rec.age})</span>
                      </td>
                      <td className="px-2 py-1.5 text-[#cbd5e1]">{rec.pnr}</td>
                      <td className="px-2 py-1.5 text-[#e5ebf2]">
                        {rec.coach} · {rec.berth}
                      </td>
                      <td className="px-2 py-1.5 text-[#8496a9]">
                        {rec.originCode}→{rec.destinationCode}
                      </td>
                      <td className={`px-2 py-1.5 text-[9px] ${statusColor(rec.status)}`}>
                        {rec.status}
                      </td>
                      <td className="px-2 py-1.5 text-right">
                        <div className="inline-flex gap-1">
                          {rec.status === 'CONFIRMED' && (
                            <button
                              onClick={() => onInspect(rec.id, 'verify')}
                              className="inline-flex items-center gap-0.5 rounded-[2px] border border-emerald-600 bg-emerald-800 px-2 py-0.5 text-[9px] font-bold text-white hover:bg-emerald-700"
                            >
                              <Check className="h-3 w-3" /> VERIFY
                            </button>
                          )}
                          {(rec.status === 'RAC' || rec.status === 'WL') && (
                            <>
                              <button
                                onClick={() => onInspect(rec.id, 'upgrade')}
                                className="rounded-[2px] border border-sky-600 bg-sky-800 px-2 py-0.5 text-[9px] font-bold text-white hover:bg-sky-700"
                              >
                                ALLOC +₹650
                              </button>
                              <button
                                onClick={() => onInspect(rec.id, 'verify')}
                                className="rounded-[2px] border border-[#324354] bg-[#16202b] px-2 py-0.5 text-[9px] text-[#cbd5e1] hover:bg-[#1e2c3a]"
                              >
                                OK
                              </button>
                            </>
                          )}
                          {rec.status === 'TICKETLESS' && (
                            <button
                              onClick={() => onInspect(rec.id, 'fine')}
                              className="rounded-[2px] border border-red-500 bg-red-800 px-2 py-0.5 text-[9px] font-bold text-white hover:bg-red-700"
                            >
                              EFT ₹{rec.fineInr}
                            </button>
                          )}
                          {(rec.status === 'VERIFIED' || rec.status === 'FINED') && (
                            <span className="text-[9px] text-[#5e7285]">CLEARED</span>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="rounded-[2px] border border-[#22303e] bg-[#080c11] p-2.5">
              <div className="mb-2 flex items-center gap-1.5 font-mono-nums text-[10px] font-bold uppercase tracking-wider text-amber-400">
                <MessageSquare className="h-3.5 w-3.5" />
                Live Enquiries
              </div>
              <div className="space-y-1.5 text-[11px]">
                {enquiries.map((q) => (
                  <div key={q.id} className="rounded-[2px] border border-[#1d2834] bg-[#0e141b] p-2">
                    <div className="font-semibold text-[#e5ebf2]">
                      {q.name} <span className="font-mono-nums text-[9px] text-amber-400">({q.coach})</span>
                    </div>
                    <p className="mt-0.5 text-[10px] text-[#8fa1b4]">"{q.enquiryText}"</p>
                    {q.enquiryAnswered ? (
                      <p className="mt-1 border border-emerald-700/50 bg-[#0d1f17] px-1.5 py-1 text-[10px] text-emerald-200">
                        Reply: {q.enquiryReply}
                      </p>
                    ) : (
                      <button
                        onClick={() => onAnswerEnquiry(q.id)}
                        className="mt-1.5 rounded-[2px] border border-amber-500 bg-amber-600 px-2 py-0.5 font-mono-nums text-[9px] font-bold uppercase text-[#080c11] hover:bg-amber-500"
                      >
                        Answer w/ Live Schedule
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
