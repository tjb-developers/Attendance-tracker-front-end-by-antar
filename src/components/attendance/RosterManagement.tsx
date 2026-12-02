import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { useApp } from '../../context/AppContext';
import { attendanceApi } from '../../services/apiClient';
import { EmployeeRoster } from '../../types';
import { appAlert } from '../common/AppDialog';
import { PaginationBar } from '../common/PaginationBar';
import { CalendarClock, Plus, Trash2, Search, X, RefreshCw } from 'lucide-react';

const parseTimeMins = (t: string): number | null => {
  const m = t.trim().match(/^(\d{1,2}):(\d{2})$/);
  if (!m) return null;
  const hh = Number(m[1]);
  const mm = Number(m[2]);
  if (hh < 0 || hh > 23 || mm < 0 || mm > 59) return null;
  return hh * 60 + mm;
};

export const RosterManagement: React.FC = () => {
  const { filteredEmployees, selectedOfficeId } = useApp();
  const [rosters, setRosters] = useState<EmployeeRoster[]>([]);
  const [loading, setLoading] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const todayIso = new Date().toLocaleDateString('en-CA');
  const [empId, setEmpId] = useState('');
  const [dutyDate, setDutyDate] = useState(todayIso);
  const [startTime, setStartTime] = useState('10:00');
  const [endTime, setEndTime] = useState('17:30');
  const [graceMinutes, setGraceMinutes] = useState<number>(15);
  const [breakStartTime, setBreakStartTime] = useState('13:00');
  const [breakEndTime, setBreakEndTime] = useState('14:00');
  const [dayType, setDayType] = useState<'working_day' | 'official_holiday' | 'weekly_off'>('working_day');
  const [notes, setNotes] = useState('');

  const fetchRosters = useCallback(async () => {
    setLoading(true);
    try {
      const res = await attendanceApi.getRosters({
        office_id: selectedOfficeId !== 'all' ? selectedOfficeId : undefined,
      });
      if (!res.error && Array.isArray(res.data?.rosters)) {
        setRosters(res.data.rosters);
      } else if (!res.error && Array.isArray(res.data?.data)) {
        setRosters(res.data.data);
      } else {
        setRosters([]);
      }
    } finally {
      setLoading(false);
    }
  }, [selectedOfficeId]);

  useEffect(() => {
    fetchRosters();
  }, [fetchRosters]);

  const filteredRosters = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return rosters.filter((r) => {
      if (!q) return true;
      const emp = filteredEmployees.find((e) => e.id === r.emp_id);
      return (
        (emp?.full_name || '').toLowerCase().includes(q) ||
        (emp?.employee_code || '').toLowerCase().includes(q) ||
        (r.duty_date || '').includes(q) ||
        (r.notes || '').toLowerCase().includes(q)
      );
    }).sort((a, b) => {
      const dateDiff = (b.duty_date || '').localeCompare(a.duty_date || '');
      if (dateDiff !== 0) return dateDiff;
      const tA = new Date(a.updated_at || a.created_at || 0).getTime();
      const tB = new Date(b.updated_at || b.created_at || 0).getTime();
      return (isNaN(tB) ? 0 : tB) - (isNaN(tA) ? 0 : tA);
    });
  }, [rosters, filteredEmployees, searchTerm]);

  const PAGE_SIZE = 10;
  const [currentPage, setCurrentPage] = useState(1);
  useEffect(() => {
    setCurrentPage(1);
  }, [searchTerm, selectedOfficeId]);
  const safePage = Math.min(currentPage, Math.max(1, Math.ceil(filteredRosters.length / PAGE_SIZE)));
  const paginatedRosters = filteredRosters.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  const handleOpenAdd = () => {
    setEmpId(filteredEmployees[0]?.id || '');
    setDutyDate(todayIso);
    setStartTime('10:00');
    setEndTime('17:30');
    setGraceMinutes(15);
    setBreakStartTime('13:00');
    setBreakEndTime('14:00');
    setDayType('working_day');
    setNotes('');
    setFormError(null);
    setIsModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (!empId) {
      setFormError('Please select an employee.');
      return;
    }
    if (!dutyDate) {
      setFormError('Duty date is required.');
      return;
    }
    if (breakStartTime && breakEndTime) {
      const bs = parseTimeMins(breakStartTime);
      const be = parseTimeMins(breakEndTime);
      if (bs === null || be === null || be - bs !== 60) {
        setFormError('Break window must be an exact 60-minute interval (HH:MM).');
        return;
      }
    }

    const emp = filteredEmployees.find((item) => item.id === empId);
    setSaving(true);
    try {
      const res = await attendanceApi.setRoster({
        emp_id: empId,
        office_id: emp?.office_id || (selectedOfficeId !== 'all' ? selectedOfficeId : undefined),
        duty_date: dutyDate,
        start_time: startTime,
        end_time: endTime,
        grace_minutes: Number(graceMinutes) || 15,
        ...(breakStartTime && breakEndTime
          ? { break_start_time: breakStartTime, break_end_time: breakEndTime }
          : {}),
        day_type: dayType,
        ...(notes.trim() ? { notes: notes.trim() } : {}),
      });
      if (res.error) {
        setFormError(res.error);
        return;
      }
      setIsModalOpen(false);
      await fetchRosters();
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (roster: EmployeeRoster) => {
    const id = roster.roster_id || roster.id;
    if (!id) return;
    const res = await attendanceApi.deleteRoster(id);
    if (res.error) {
      appAlert(`Failed to delete roster: ${res.error}`);
      return;
    }
    await fetchRosters();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-xl sm:text-2xl font-extrabold text-slate-900 tracking-tight flex items-center gap-2.5">
            <CalendarClock className="w-6 h-6 text-indigo-600" />
            <span>Employee Roster Duty</span>
          </h2>
          <p className="text-xs sm:text-sm text-slate-500">
            Assign or override per-employee shift timings, grace periods, break windows, and day types.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={fetchRosters}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3 py-2 bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 rounded-xl text-xs font-semibold cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
          <button
            type="button"
            onClick={handleOpenAdd}
            className="inline-flex items-center gap-1.5 px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold shadow-xs cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Assign Roster</span>
          </button>
        </div>
      </div>

      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden">
        <div className="p-4 sm:p-5 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <span className="text-xs font-bold text-slate-700">
            Configured Rosters ({filteredRosters.length})
          </span>
          <div className="relative min-w-[240px]">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              placeholder="Search employee, code, date..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-9 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-600 focus:bg-white"
            />
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-bold uppercase tracking-wider text-[10px]">
                <th className="py-3 px-4">Employee</th>
                <th className="py-3 px-4">Duty Date</th>
                <th className="py-3 px-4">Shift Window</th>
                <th className="py-3 px-4">Break Window</th>
                <th className="py-3 px-4">Day Type</th>
                <th className="py-3 px-4">Notes</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-slate-700">
              {filteredRosters.length === 0 ? (
                <tr>
                  <td colSpan={7} className="text-center py-10 text-slate-400">
                    No duty rosters found. Click &quot;Assign Roster&quot; to create one.
                  </td>
                </tr>
              ) : (
                paginatedRosters.map((r) => {
                  const emp = filteredEmployees.find((e) => e.id === r.emp_id);
                  const id = r.roster_id || r.id || `${r.emp_id}-${r.duty_date}`;
                  return (
                    <tr key={id} className="hover:bg-slate-50/80 transition">
                      <td className="py-3.5 px-4">
                        <p className="font-bold text-slate-900">{emp?.full_name || r.emp_id}</p>
                        <p className="text-[10px] text-slate-500 font-mono">
                          {emp?.employee_code || '—'}
                        </p>
                      </td>
                      <td className="py-3.5 px-4 font-mono font-bold text-slate-900">
                        {r.duty_date}
                      </td>
                      <td className="py-3.5 px-4 font-mono">
                        {r.start_time} – {r.end_time}
                        {r.grace_minutes !== undefined && r.grace_minutes !== null && (
                          <span className="ml-1.5 text-[10px] text-slate-400">
                            ({r.grace_minutes}m grace)
                          </span>
                        )}
                      </td>
                      <td className="py-3.5 px-4 font-mono">
                        {r.break_start_time && r.break_end_time
                          ? `${r.break_start_time} – ${r.break_end_time}`
                          : 'Office Default'}
                      </td>
                      <td className="py-3.5 px-4">
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase bg-indigo-50 text-indigo-700 border border-indigo-200">
                          {(r.day_type || 'working_day').replace(/_/g, ' ')}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 max-w-xs truncate text-slate-500">
                        {r.notes || '—'}
                      </td>
                      <td className="py-3.5 px-4 text-right">
                        <button
                          type="button"
                          onClick={() => handleDelete(r)}
                          className="p-1.5 text-rose-600 hover:bg-rose-50 rounded-lg cursor-pointer"
                          title="Delete Roster"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        <PaginationBar
          totalItems={filteredRosters.length}
          pageSize={PAGE_SIZE}
          currentPage={safePage}
          onPageChange={setCurrentPage}
          itemLabel="rosters"
        />
      </div>

      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 max-w-lg w-full overflow-hidden animate-fade-in">
            <div className="px-6 py-4 bg-slate-900 text-white flex items-center justify-between">
              <h3 className="font-bold text-sm sm:text-base">Assign Employee Roster</h3>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="text-slate-300 hover:text-white p-1 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSave} className="p-6 space-y-4 text-xs">
              {formError && (
                <div className="p-2.5 bg-rose-50 border border-rose-200 text-rose-800 rounded-lg">
                  {formError}
                </div>
              )}

              <div>
                <label className="block font-bold text-slate-700 uppercase text-[10px] mb-1">
                  Employee *
                </label>
                <select
                  value={empId}
                  onChange={(e) => setEmpId(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg"
                >
                  {filteredEmployees.map((emp) => (
                    <option key={emp.id} value={emp.id}>
                      {emp.full_name} ({emp.employee_code})
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 uppercase text-[10px] mb-1">
                    Duty Date *
                  </label>
                  <input
                    type="date"
                    value={dutyDate}
                    onChange={(e) => setDutyDate(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg font-mono"
                    required
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 uppercase text-[10px] mb-1">
                    Day Type
                  </label>
                  <select
                    value={dayType}
                    onChange={(e) => setDayType(e.target.value as any)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg"
                  >
                    <option value="working_day">Working Day</option>
                    <option value="official_holiday">Official Holiday</option>
                    <option value="weekly_off">Weekly Off</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 uppercase text-[10px] mb-1">
                    Start Time *
                  </label>
                  <input
                    type="time"
                    value={startTime}
                    onChange={(e) => setStartTime(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg font-mono"
                    required
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 uppercase text-[10px] mb-1">
                    End Time *
                  </label>
                  <input
                    type="time"
                    value={endTime}
                    onChange={(e) => setEndTime(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg font-mono"
                    required
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 uppercase text-[10px] mb-1">
                    Grace (mins)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={120}
                    value={graceMinutes}
                    onChange={(e) => setGraceMinutes(Number(e.target.value))}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg font-mono"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 uppercase text-[10px] mb-1">
                    Break Start (60m window)
                  </label>
                  <input
                    type="time"
                    value={breakStartTime}
                    onChange={(e) => setBreakStartTime(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg font-mono"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 uppercase text-[10px] mb-1">
                    Break End (60m window)
                  </label>
                  <input
                    type="time"
                    value={breakEndTime}
                    onChange={(e) => setBreakEndTime(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg font-mono"
                  />
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-700 uppercase text-[10px] mb-1">
                  Notes
                </label>
                <input
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Optional roster notes..."
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg"
                />
              </div>

              <div className="pt-2 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 rounded-lg text-xs font-semibold text-slate-600 hover:bg-slate-100 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 rounded-lg text-xs font-bold bg-indigo-600 hover:bg-indigo-700 text-white disabled:opacity-60 cursor-pointer"
                >
                  {saving ? 'Saving...' : 'Save Roster'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

