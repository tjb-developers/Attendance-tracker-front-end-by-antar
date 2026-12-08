import React, { useState, useEffect, useCallback } from 'react';
import { attendanceApi } from '../../services/apiClient';
import {
  AttendanceCalendarDay,
  AttendanceCalendarSummary,
  CalendarDayStatus,
  Employee,
} from '../../types';
import { Calendar, ChevronLeft, ChevronRight, X, Clock, AlertCircle } from 'lucide-react';

interface EmployeeAttendanceCalendarModalProps {
  employee: Employee;
  onClose: () => void;
}

const STATUS_BADGE: Record<CalendarDayStatus, { label: string; cls: string }> = {
  present: { label: 'Present', cls: 'bg-emerald-100 text-emerald-800 border-emerald-200' },
  in_progress: { label: 'In Progress', cls: 'bg-sky-100 text-sky-800 border-sky-200' },
  absent: { label: 'Absent', cls: 'bg-rose-100 text-rose-800 border-rose-200' },
  on_leave: { label: 'On Leave', cls: 'bg-purple-100 text-purple-800 border-purple-200' },
  official_holiday: { label: 'Holiday', cls: 'bg-teal-100 text-teal-800 border-teal-200' },
  weekly_off: { label: 'Weekly Off', cls: 'bg-slate-100 text-slate-600 border-slate-200' },
  weekly_off_worked: { label: 'WO Worked', cls: 'bg-amber-100 text-amber-800 border-amber-200' },
  holiday_worked: { label: 'Hol Worked', cls: 'bg-amber-100 text-amber-800 border-amber-200' },
  scheduled: { label: 'Scheduled', cls: 'bg-slate-50 text-slate-400 border-slate-200' },
  not_joined: { label: 'Not Joined', cls: 'bg-slate-50 text-slate-400 border-slate-200' },
};

const pad2 = (n: number) => String(n).padStart(2, '0');

const normalizeIsoDate = (raw: unknown): string | null => {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  // YYYY-MM-DD or ISO timestamp
  const isoMatch = trimmed.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (isoMatch) return `${isoMatch[1]}-${isoMatch[2]}-${isoMatch[3]}`;
  // DD-MM-YYYY or DD/MM/YYYY
  const dmyMatch = trimmed.match(/^(\d{2})[-/](\d{2})[-/](\d{4})$/);
  if (dmyMatch) return `${dmyMatch[3]}-${dmyMatch[2]}-${dmyMatch[1]}`;
  return null;
};

export const EmployeeAttendanceCalendarModal: React.FC<EmployeeAttendanceCalendarModalProps> = ({
  employee,
  onClose,
}) => {
  const now = new Date();
  const [year, setYear] = useState(now.getFullYear());
  const [month, setMonth] = useState(now.getMonth()); // 0-indexed
  const [days, setDays] = useState<AttendanceCalendarDay[]>([]);
  const [summary, setSummary] = useState<AttendanceCalendarSummary | null>(null);
  const [calendarDoj, setCalendarDoj] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadCalendar = useCallback(async () => {
    const from = `${year}-${pad2(month + 1)}-01`;
    const lastDay = new Date(year, month + 1, 0).getDate();
    const to = `${year}-${pad2(month + 1)}-${pad2(lastDay)}`;

    setLoading(true);
    setError(null);
    try {
      const res = await attendanceApi.getCalendar(employee.id, from, to);
      if (res.error) {
        setError(res.error);
        setDays([]);
        setSummary(null);
        return;
      }
      setDays(Array.isArray(res.data?.days) ? res.data.days : []);
      setSummary(res.data?.summary || null);
      const apiDoj = normalizeIsoDate(
        res.data?.emp_DOJ ??
          res.data?.date_of_joining ??
          res.data?.employee?.emp_DOJ ??
          res.data?.employee?.date_of_joining
      );
      setCalendarDoj(apiDoj);
    } finally {
      setLoading(false);
    }
  }, [employee.id, year, month]);

  useEffect(() => {
    loadCalendar();
  }, [loadCalendar]);

  const handlePrevMonth = () => {
    if (month === 0) {
      setYear((y) => y - 1);
      setMonth(11);
    } else {
      setMonth((m) => m - 1);
    }
  };

  const handleNextMonth = () => {
    if (month === 11) {
      setYear((y) => y + 1);
      setMonth(0);
    } else {
      setMonth((m) => m + 1);
    }
  };

  const monthLabel = new Date(year, month, 1).toLocaleDateString('en-US', {
    month: 'long',
    year: 'numeric',
  });

  const formatTime = (iso?: string | null) => {
    if (!iso) return '—';
    const d = new Date(iso);
    if (isNaN(d.getTime())) return '—';
    return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  };

  const dojIso =
    normalizeIsoDate((employee as any).emp_DOJ || (employee as any).date_of_joining) ||
    calendarDoj;

  const effectiveDays = days.map((d) => {
    const dayIso = normalizeIsoDate(d.day) || (typeof d.day === 'string' ? d.day.slice(0, 10) : '');
    if (dojIso && dayIso && dayIso < dojIso) {
      return { ...d, status: 'not_joined' as CalendarDayStatus };
    }
    return d;
  });

  const effectiveSummary = summary
    ? {
        ...summary,
        present_days: effectiveDays.filter(
          (d) => d.status === 'present' || d.status === 'in_progress' || d.status === 'weekly_off_worked' || d.status === 'holiday_worked'
        ).length,
        absent_days: effectiveDays.filter((d) => d.status === 'absent').length,
        leave_days: effectiveDays.filter((d) => d.status === 'on_leave').length,
        official_holidays: effectiveDays.filter((d) => d.status === 'official_holiday').length,
      }
    : null;

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl border border-slate-200 max-w-4xl w-full max-h-[90vh] flex flex-col shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="px-6 py-4 bg-slate-900 text-white flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <Calendar className="w-5 h-5 text-indigo-400 flex-shrink-0" />
            <div className="min-w-0">
              <h3 className="text-sm font-extrabold truncate">
                Attendance Calendar — {employee.full_name}
              </h3>
              <p className="text-[11px] text-slate-300 font-mono">
                {employee.employee_code}
                {dojIso ? ` • DOJ: ${dojIso}` : ' • DOJ: Not Set'}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="text-slate-400 hover:text-white p-1 rounded-lg cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Month Selector & Summary */}
        <div className="p-4 sm:p-5 border-b border-slate-100 space-y-4 bg-slate-50/70">
          <div className="flex items-center justify-between">
            <button
              onClick={handlePrevMonth}
              className="p-2 rounded-xl bg-white border border-slate-200 hover:bg-slate-100 text-slate-700 cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <span className="text-sm font-extrabold text-slate-900">{monthLabel}</span>
            <button
              onClick={handleNextMonth}
              className="p-2 rounded-xl bg-white border border-slate-200 hover:bg-slate-100 text-slate-700 cursor-pointer"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          {effectiveSummary && (
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 text-center">
              <div className="bg-white rounded-xl border border-slate-200 p-2.5">
                <div className="text-[10px] font-bold uppercase text-slate-400">Present</div>
                <div className="text-base font-extrabold text-emerald-700">{effectiveSummary.present_days}</div>
              </div>
              <div className="bg-white rounded-xl border border-slate-200 p-2.5">
                <div className="text-[10px] font-bold uppercase text-slate-400">Absent</div>
                <div className="text-base font-extrabold text-rose-700">{effectiveSummary.absent_days}</div>
              </div>
              <div className="bg-white rounded-xl border border-slate-200 p-2.5">
                <div className="text-[10px] font-bold uppercase text-slate-400">Leave / Hol</div>
                <div className="text-base font-extrabold text-purple-700">
                  {effectiveSummary.leave_days} / {effectiveSummary.official_holidays}
                </div>
              </div>
              <div className="bg-white rounded-xl border border-slate-200 p-2.5">
                <div className="text-[10px] font-bold uppercase text-slate-400">Total Work</div>
                <div className="text-base font-extrabold text-slate-800">
                  {(effectiveSummary.total_work_minutes / 60).toFixed(1)}h
                </div>
              </div>
              <div className="bg-white rounded-xl border border-slate-200 p-2.5 col-span-2 sm:col-span-1">
                <div className="text-[10px] font-bold uppercase text-slate-400">OT (Pend/Appr)</div>
                <div className="text-base font-extrabold text-indigo-700">
                  {effectiveSummary.pending_overtime_minutes}m / {effectiveSummary.approved_overtime_minutes}m
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Body */}
        <div className="p-4 sm:p-5 overflow-y-auto flex-1">
          {loading ? (
            <div className="py-12 text-center text-xs font-semibold text-slate-500">
              Loading attendance calendar...
            </div>
          ) : error ? (
            <div className="p-4 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-700 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 flex-shrink-0" />
              <span>{error}</span>
            </div>
          ) : days.length === 0 ? (
            <div className="py-12 text-center text-xs text-slate-500">
              No calendar data available for this month.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-[10px] uppercase text-slate-500 font-bold">
                    <th className="py-2 px-3">Date</th>
                    <th className="py-2 px-3">Status</th>
                    <th className="py-2 px-3">Check In</th>
                    <th className="py-2 px-3">Check Out</th>
                    <th className="py-2 px-3">Work Mins</th>
                    <th className="py-2 px-3">Overtime</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {effectiveDays.map((d) => {
                    const badge = STATUS_BADGE[d.status] || {
                      label: d.status,
                      cls: 'bg-slate-100 text-slate-700 border-slate-200',
                    };
                    const dojIso =
    normalizeIsoDate((employee as any).emp_DOJ || (employee as any).date_of_joining) ||
    calendarDoj;

  const effectiveDays = days.map((d) => {
    const dayIso = normalizeIsoDate(d.day) || (typeof d.day === 'string' ? d.day.slice(0, 10) : '');
    if (dojIso && dayIso && dayIso < dojIso) {
      return { ...d, status: 'not_joined' as CalendarDayStatus };
    }
    return d;
  });

  const effectiveSummary = summary
    ? {
        ...summary,
        present_days: effectiveDays.filter(
          (d) => d.status === 'present' || d.status === 'in_progress' || d.status === 'weekly_off_worked' || d.status === 'holiday_worked'
        ).length,
        absent_days: effectiveDays.filter((d) => d.status === 'absent').length,
        leave_days: effectiveDays.filter((d) => d.status === 'on_leave').length,
        official_holidays: effectiveDays.filter((d) => d.status === 'official_holiday').length,
      }
    : null;

  return (
                      <tr key={d.day} className="hover:bg-slate-50">
                        <td className="py-2.5 px-3 font-mono font-bold text-slate-800">{d.day}</td>
                        <td className="py-2.5 px-3">
                          <span
                            className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-bold border ${badge.cls}`}
                          >
                            {badge.label}
                          </span>
                        </td>
                        <td className="py-2.5 px-3 font-mono text-slate-600">
                          {formatTime(d.check_in_at)}
                        </td>
                        <td className="py-2.5 px-3 font-mono text-slate-600">
                          {formatTime(d.check_out_at)}
                        </td>
                        <td className="py-2.5 px-3 font-mono font-semibold text-slate-700">
                          {d.total_work_duration > 0 ? `${d.total_work_duration}m` : '—'}
                        </td>
                        <td className="py-2.5 px-3 font-mono">
                          {d.total_overtime_duration > 0 ? (
                            <span className="inline-flex items-center gap-1 text-indigo-700 font-bold">
                              <Clock className="w-3 h-3" />
                              {d.total_overtime_duration}m
                            </span>
                          ) : (
                            '—'
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

