import React from 'react';
import { Calendar } from 'lucide-react';

interface AttendanceDateFilterProps {
  selectedDate: string;
  onDateChange: (dateIso: string) => void;
}

export const getTodayIso = (): string => new Date().toLocaleDateString('en-CA');

export const getYesterdayIso = (): string => {
  const d = new Date();
  d.setDate(d.getDate() - 1);
  return d.toLocaleDateString('en-CA');
};

export const AttendanceDateFilter: React.FC<AttendanceDateFilterProps> = ({
  selectedDate,
  onDateChange,
}) => {
  const todayIso = getTodayIso();
  const yesterdayIso = getYesterdayIso();
  const isToday = selectedDate === todayIso;
  const isYesterday = selectedDate === yesterdayIso;
  const isCustom = !isToday && !isYesterday;

  return (
    <div className="inline-flex flex-wrap items-center gap-1.5 bg-white border border-slate-200 rounded-xl p-1 shadow-xs">
      <button
        type="button"
        onClick={() => onDateChange(todayIso)}
        className={`px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
          isToday
            ? 'bg-blue-600 text-white shadow-xs'
            : 'text-slate-600 hover:bg-slate-100'
        }`}
      >
        Today
      </button>
      <button
        type="button"
        onClick={() => onDateChange(yesterdayIso)}
        className={`px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
          isYesterday
            ? 'bg-blue-600 text-white shadow-xs'
            : 'text-slate-600 hover:bg-slate-100'
        }`}
      >
        Yesterday
      </button>
      <label
        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold border transition cursor-pointer ${
          isCustom
            ? 'bg-blue-50 border-blue-300 text-blue-700'
            : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
        }`}
        title="Select date from calendar"
      >
        <Calendar className="w-3.5 h-3.5 text-slate-500 flex-shrink-0" />
        <input
          type="date"
          max={todayIso}
          value={selectedDate}
          onChange={(e) => {
            if (e.target.value) onDateChange(e.target.value);
          }}
          className="bg-transparent text-xs font-mono font-semibold text-inherit focus:outline-none cursor-pointer"
        />
      </label>
    </div>
  );
};

