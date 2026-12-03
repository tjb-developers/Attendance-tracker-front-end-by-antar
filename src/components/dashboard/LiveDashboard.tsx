import React, { useState, useMemo, useEffect } from 'react';
import { useApp } from '../../context/AppContext';
import { attendanceApi } from '../../services/apiClient';
import { appAlert, appConfirm } from '../common/AppDialog';
import { AttendanceRoster } from '../attendance/AttendanceRoster';
import { AttendanceDateFilter, getTodayIso } from '../attendance/AttendanceDateFilter';
import { AttendanceSession } from '../../types';
import {
  Users,
  CheckCircle2,
  Coffee,
  Briefcase,
  LogOut,
  LogIn,
  UserX,
  AlertTriangle,
  ArrowUpRight,
  Building2,
  ShieldCheck,
  CalendarDays,
  ClipboardList,
} from 'lucide-react';
import { ActiveTab } from '../layout/Sidebar';

interface LiveDashboardProps {
  onNavigate?: (tab: ActiveTab) => void;
}

export const LiveDashboard: React.FC<LiveDashboardProps> = ({ onNavigate }) => {
  const {
    isSuperAdmin,
    admins,
    filteredEmployees,
    filteredSessions,
    fetchSessionsByDate,
    refreshData,
    filteredLeaveRequests,
    filteredOfficialDutyRequests,
    excessBreakEmployees,
    offices,
    selectedOfficeId,
  } = useApp();

  const todayIso = getTodayIso();
  const [selectedDate, setSelectedDate] = useState<string>(todayIso);
  const [dateSessions, setDateSessions] = useState<AttendanceSession[]>([]);
  const [loadingDateSessions, setLoadingDateSessions] = useState(false);
  const [runningAbsentSweep, setRunningAbsentSweep] = useState(false);
  const [statusFilter, setStatusFilter] = useState<string>('all');

  const handleRunAbsentSweep = async () => {
    const selectedOfficeName =
      selectedOfficeId === 'all'
        ? 'all offices'
        : offices.find((o) => o.id === selectedOfficeId)?.office_name || 'the selected office';
    const confirmed = await appConfirm({
      title: 'Confirm Absent Sweep',
      message: `Are you sure you want to mark all unchecked-in staff for ${selectedOfficeName} on ${selectedDate} as Absent? Employees on approved leave, official holidays, or weekly off will not be marked absent.`,
      confirmLabel: 'Mark Absent',
      cancelLabel: 'Cancel',
      variant: 'warning',
    });
    if (!confirmed) return;

    setRunningAbsentSweep(true);
    try {
      const res = await attendanceApi.markAbsent({
        target_date: selectedDate,
        ...(selectedOfficeId !== 'all' ? { office_id: selectedOfficeId } : {}),
      });
      if (res.error) {
        appAlert(`Absent sweep failed: ${res.error}`);
        return;
      }
      if (selectedDate === todayIso) {
        await refreshData();
      } else {
        const list = await fetchSessionsByDate(selectedDate);
        setDateSessions(list);
      }
      appAlert(`Absent sweep completed for ${selectedDate}.`, 'Success');
    } finally {
      setRunningAbsentSweep(false);
    }
  };

  useEffect(() => {
    if (selectedDate === todayIso) return;
    let cancelled = false;
    setLoadingDateSessions(true);
    fetchSessionsByDate(selectedDate)
      .then((list) => {
        if (!cancelled) setDateSessions(list);
      })
      .finally(() => {
        if (!cancelled) setLoadingDateSessions(false);
      });
    return () => {
      cancelled = true;
    };
  }, [selectedDate, todayIso, selectedOfficeId]);

  const activeSessions = selectedDate === todayIso ? filteredSessions : dateSessions;

  // Match sessions with employees
  const staffStatusList = useMemo(() => {
    return filteredEmployees.map((emp) => {
      const session = activeSessions.find(
        (s) => s.employee_id === emp.id && (!s.attendance_date || s.attendance_date.slice(0, 10) === selectedDate)
      );
      return {
        employee: emp,
        session: session || null,
        status: session ? session.active_status : 'absent',
      };
    });
  }, [filteredEmployees, activeSessions, selectedDate]);

  // Status Counts
  const totalStaff = filteredEmployees.length;
  const todayCheckedInCount = staffStatusList.filter(
    (s) =>
      s.session !== null &&
      (!!s.session.check_in_time ||
        s.status === 'working' ||
        s.status === 'on_break' ||
        s.status === 'on_official_work' ||
        s.status === 'checked_out')
  ).length;
  const presentCount = staffStatusList.filter(
    (s) =>
      s.session !== null &&
      s.status === 'working' &&
      (s.session as any).is_inside_geofence !== false
  ).length;
  const onBreakCount = staffStatusList.filter((s) => s.status === 'on_break').length;
  const onOutDutyCount = staffStatusList.filter((s) => s.status === 'on_official_work').length;
  const checkedOutCount = staffStatusList.filter((s) => s.status === 'checked_out').length;
  const absentCount = staffStatusList.filter((s) => s.status === 'absent').length;
  const onLeaveTodayCount = Math.max(
    staffStatusList.filter((s) => s.status === 'on_leave').length,
    filteredLeaveRequests.filter(
      (l) => l.status === 'approved' && l.start_date <= selectedDate && l.end_date >= selectedDate
    ).length
  );

  return (
    <div className="space-y-6">
      {/* Page Title & Subhead */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-xl sm:text-2xl font-extrabold text-slate-900 tracking-tight">
            Live Daily Attendance Dashboard
          </h2>
          <p className="text-xs sm:text-sm text-slate-500">
            Real-time tracking of staff presence, breaks, and geofence verification.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5 self-start sm:self-auto">
          <AttendanceDateFilter selectedDate={selectedDate} onDateChange={setSelectedDate} />
          <button
            type="button"
            disabled={runningAbsentSweep}
            onClick={handleRunAbsentSweep}
            className="px-3 py-1.5 rounded-lg text-xs font-bold bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 transition cursor-pointer disabled:opacity-60"
            title="Finalize absent status for employees who have not checked in"
          >
            {runningAbsentSweep ? 'Running Sweep...' : 'Run Absent Sweep'}
          </button>
          <div className="text-xs font-medium text-slate-500 bg-white border border-slate-200 px-3 py-1.5 rounded-lg shadow-sm flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
            <span>Live Geofence Radius: 100m</span>
          </div>
        </div>
      </div>

      {/* System-Wide Overview (Only visible when isSuperAdmin is true) */}
      {isSuperAdmin && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
          <button
            type="button"
            onClick={() => onNavigate?.('superadmin_geofence')}
            className="p-4 bg-gradient-to-br from-indigo-50/70 to-white rounded-2xl border border-indigo-200/80 hover:border-indigo-400 hover:shadow-md shadow-xs flex items-center justify-between gap-3.5 text-left transition cursor-pointer group"
          >
            <div className="flex items-center gap-3.5">
              <div className="p-2.5 rounded-xl bg-indigo-100 text-indigo-700 flex-shrink-0">
                <Building2 className="w-5 h-5" />
              </div>
              <div>
                <p className="text-[10px] font-bold uppercase tracking-wider text-indigo-700">
                  Registered Offices
                </p>
                <p className="text-xl font-extrabold text-slate-900">{offices.length}</p>
              </div>
            </div>
            <ArrowUpRight className="w-4 h-4 text-indigo-600 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform flex-shrink-0" />
          </button>

          <button
            type="button"
            onClick={() => onNavigate?.('superadmin_admins')}
            className="p-4 bg-gradient-to-br from-blue-50/70 to-white rounded-2xl border border-blue-200/80 hover:border-blue-400 hover:shadow-md shadow-xs flex items-center justify-between gap-3.5 text-left transition cursor-pointer group"
          >
            <div className="flex items-center gap-3.5">
              <div className="p-2.5 rounded-xl bg-blue-100 text-blue-700 flex-shrink-0">
                <ShieldCheck className="w-5 h-5" />
              </div>
              <div>
                <p className="text-[10px] font-bold uppercase tracking-wider text-blue-700">
                  Total Admins
                </p>
                <p className="text-xl font-extrabold text-slate-900">
                  {admins.filter((a) => a.role !== 'super_admin').length}
                </p>
              </div>
            </div>
            <ArrowUpRight className="w-4 h-4 text-blue-600 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform flex-shrink-0" />
          </button>
        </div>
      )}

      {/* Excess Break Alert Banner */}
      {excessBreakEmployees.length > 0 && (
        <div className="bg-gradient-to-r from-amber-500/15 via-amber-50 to-amber-100/40 border-l-4 border-amber-500 p-4 rounded-xl shadow-sm">
          <div className="flex items-start gap-3">
            <div className="p-2 bg-amber-500 text-white rounded-lg flex-shrink-0 mt-0.5">
              <AlertTriangle className="w-5 h-5" />
            </div>
            <div className="flex-1">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-bold text-amber-950 flex items-center gap-2">
                  <span>Excess Break Alert Triggered</span>
                  <span className="text-[10px] font-extrabold uppercase px-2 py-0.5 rounded-full bg-amber-500 text-white">
                    {excessBreakEmployees.length} Staff Exceeding 75m Limit
                  </span>
                </h3>
                <span className="text-xs text-amber-800 font-medium">
                  Standard Allowance: 60m &bull; Alert Threshold: 75m
                </span>
              </div>
              <p className="text-xs text-amber-900 mt-1">
                The following personnel have exceeded the 75-minute break threshold. Excess break time is automatically flagged for administrative review:
              </p>
              <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2">
                {excessBreakEmployees.map(({ employee, session, excessMinutes }) => (
                  <div
                    key={employee.id}
                    className="p-2.5 bg-white border border-amber-300 rounded-lg shadow-xs flex items-center justify-between"
                  >
                    <div>
                      <p className="text-xs font-bold text-slate-900">{employee.full_name}</p>
                      <p className="text-[10px] text-slate-500 font-mono">{employee.employee_code} &bull; {employee.designation}</p>
                    </div>
                    <div className="text-right">
                      <span className="text-xs font-bold text-amber-700 block">
                        {session.actual_break_minutes} mins
                      </span>
                      <span className="text-[10px] text-rose-600 font-semibold">
                        +{excessMinutes}m excess
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Live Status Cards (Exact mobile palette) */}
      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3 sm:gap-4">
        {/* Total Staff */}
        <button
          type="button"
          onClick={() => setStatusFilter('all')}
          className={`p-4 bg-white rounded-2xl border text-left shadow-xs flex flex-col justify-between transition cursor-pointer ${statusFilter === 'all' ? 'border-slate-400 ring-2 ring-slate-200' : 'border-slate-200/80 hover:border-slate-300'
            }`}
        >
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-500">Total Staff</span>
            <div className="p-1.5 rounded-lg bg-slate-100 text-slate-700">
              <Users className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl font-extrabold text-slate-900">{totalStaff}</div>
          <p className="text-[10px] text-slate-400 mt-1">Enrolled personnel</p>
        </button>

        {/* Today's Checked In */}
        <button
          type="button"
          onClick={() => setStatusFilter('checked_in')}
          className={`p-4 bg-white rounded-2xl border text-left shadow-xs flex flex-col justify-between relative overflow-hidden transition cursor-pointer ${statusFilter === 'checked_in' ? 'border-indigo-400 ring-2 ring-indigo-100' : 'border-indigo-100 hover:border-indigo-300'
            }`}
        >
          <div className="absolute top-0 left-0 right-0 h-1 bg-indigo-500" />
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-bold uppercase tracking-wider text-indigo-800">Checked In</span>
            <div className="p-1.5 rounded-lg bg-indigo-50 text-indigo-600">
              <LogIn className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl font-extrabold text-indigo-600">{todayCheckedInCount}</div>
          <p className="text-[10px] text-indigo-700 mt-1">Today&apos;s checked in</p>
        </button>

        {/* Present / In Office Area Now */}
        <button
          type="button"
          onClick={() => setStatusFilter('working')}
          className={`p-4 bg-white rounded-2xl border text-left shadow-xs flex flex-col justify-between relative overflow-hidden transition cursor-pointer ${statusFilter === 'working' ? 'border-emerald-400 ring-2 ring-emerald-100' : 'border-emerald-100 hover:border-emerald-300'
            }`}
        >
          <div className="absolute top-0 left-0 right-0 h-1 bg-[#10B981]" />
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-bold uppercase tracking-wider text-emerald-800">Present</span>
            <div className="p-1.5 rounded-lg bg-emerald-50 text-emerald-600">
              <CheckCircle2 className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl font-extrabold text-emerald-600">{presentCount}</div>
          <p className="text-[10px] text-emerald-700 mt-1">In office area present now</p>
        </button>

        {/* On Break */}
        <button
          type="button"
          onClick={() => setStatusFilter('on_break')}
          className={`p-4 bg-white rounded-2xl border text-left shadow-xs flex flex-col justify-between relative overflow-hidden transition cursor-pointer ${statusFilter === 'on_break' ? 'border-amber-400 ring-2 ring-amber-100' : 'border-amber-100 hover:border-amber-300'
            }`}
        >
          <div className="absolute top-0 left-0 right-0 h-1 bg-[#F59E0B]" />
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-bold uppercase tracking-wider text-amber-800">On Break</span>
            <div className="p-1.5 rounded-lg bg-amber-50 text-amber-600">
              <Coffee className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl font-extrabold text-amber-600">{onBreakCount}</div>
          <p className="text-[10px] text-amber-700 mt-1">Active / auto break</p>
        </button>

        {/* Field Work */}
        <button
          type="button"
          onClick={() => setStatusFilter('on_official_work')}
          className={`p-4 bg-white rounded-2xl border text-left shadow-xs flex flex-col justify-between relative overflow-hidden transition cursor-pointer ${statusFilter === 'on_official_work' ? 'border-blue-400 ring-2 ring-blue-100' : 'border-blue-100 hover:border-blue-300'
            }`}
        >
          <div className="absolute top-0 left-0 right-0 h-1 bg-[#3B82F6]" />
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-bold uppercase tracking-wider text-blue-800">Field Work</span>
            <div className="p-1.5 rounded-lg bg-blue-50 text-blue-600">
              <Briefcase className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl font-extrabold text-blue-600">{onOutDutyCount}</div>
          <p className="text-[10px] text-blue-700 mt-1">Official fieldwork</p>
        </button>

        {/* Checked Out */}
        <button
          type="button"
          onClick={() => setStatusFilter('checked_out')}
          className={`p-4 bg-white rounded-2xl border text-left shadow-xs flex flex-col justify-between relative overflow-hidden transition cursor-pointer ${statusFilter === 'checked_out' ? 'border-slate-400 ring-2 ring-slate-200' : 'border-slate-200/80 hover:border-slate-300'
            }`}
        >
          <div className="absolute top-0 left-0 right-0 h-1 bg-[#64748B]" />
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-600">Checked Out</span>
            <div className="p-1.5 rounded-lg bg-slate-100 text-slate-600">
              <LogOut className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl font-extrabold text-slate-700">{checkedOutCount}</div>
          <p className="text-[10px] text-slate-400 mt-1">Finalized sessions</p>
        </button>

        {/* Absent */}
        <button
          type="button"
          onClick={() => setStatusFilter('absent')}
          className={`p-4 bg-white rounded-2xl border text-left shadow-xs flex flex-col justify-between relative overflow-hidden transition cursor-pointer ${statusFilter === 'absent' ? 'border-rose-400 ring-2 ring-rose-100' : 'border-rose-100 hover:border-rose-300'
            }`}
        >
          <div className="absolute top-0 left-0 right-0 h-1 bg-[#EF4444]" />
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-bold uppercase tracking-wider text-rose-800">Absent</span>
            <div className="p-1.5 rounded-lg bg-rose-50 text-rose-600">
              <UserX className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl font-extrabold text-rose-600">{absentCount}</div>
          <p className="text-[10px] text-rose-700 mt-1">No check-in / Leave</p>
        </button>
      </div>

      {/* Admin Action Queue Cards (Below live attendance cards) */}
      {!isSuperAdmin && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
          <button
            type="button"
            onClick={() => onNavigate?.('leave')}
            className="p-4 bg-gradient-to-br from-amber-50/70 to-white rounded-2xl border border-amber-200/80 hover:border-amber-400 hover:shadow-md shadow-xs flex items-center justify-between gap-3 text-left transition cursor-pointer group"
          >
            <div className="flex items-center gap-3">
              <div className="p-2.5 rounded-xl bg-amber-100 text-amber-700 flex-shrink-0">
                <ClipboardList className="w-5 h-5" />
              </div>
              <div>
                <p className="text-[10px] font-bold uppercase tracking-wider text-amber-700">
                  Pending Leave Approvals
                </p>
                <p className="text-xl font-extrabold text-slate-900">
                  {filteredLeaveRequests.filter((l) => l.status === 'pending').length}
                </p>
                <p className="text-[10px] text-amber-700/80 mt-0.5">
                  Review leave requests
                </p>
              </div>
            </div>
            <ArrowUpRight className="w-4 h-4 text-amber-600 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform flex-shrink-0" />
          </button>

          <button
            type="button"
            onClick={() => onNavigate?.('outduty')}
            className="p-4 bg-gradient-to-br from-blue-50/70 to-white rounded-2xl border border-blue-200/80 hover:border-blue-400 hover:shadow-md shadow-xs flex items-center justify-between gap-3 text-left transition cursor-pointer group"
          >
            <div className="flex items-center gap-3">
              <div className="p-2.5 rounded-xl bg-blue-100 text-blue-700 flex-shrink-0">
                <Briefcase className="w-5 h-5" />
              </div>
              <div>
                <p className="text-[10px] font-bold uppercase tracking-wider text-blue-700">
                  Unverified Field Work
                </p>
                <p className="text-xl font-extrabold text-slate-900">
                  {filteredOfficialDutyRequests.filter((d) => d.approval_status === 'pending').length}
                </p>
                <p className="text-[10px] text-blue-700/80 mt-0.5">
                  Verify field work sessions
                </p>
              </div>
            </div>
            <ArrowUpRight className="w-4 h-4 text-blue-600 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform flex-shrink-0" />
          </button>

          <button
            type="button"
            onClick={() => onNavigate?.('leave')}
            className="p-4 bg-gradient-to-br from-purple-50/70 to-white rounded-2xl border border-purple-200/80 hover:border-purple-400 hover:shadow-md shadow-xs flex items-center justify-between gap-3 text-left transition cursor-pointer group"
          >
            <div className="flex items-center gap-3">
              <div className="p-2.5 rounded-xl bg-purple-100 text-purple-700 flex-shrink-0">
                <CalendarDays className="w-5 h-5" />
              </div>
              <div>
                <p className="text-[10px] font-bold uppercase tracking-wider text-purple-700">
                  On Leave Today
                </p>
                <p className="text-xl font-extrabold text-slate-900">{onLeaveTodayCount}</p>
                <p className="text-[10px] text-purple-700/80 mt-0.5">
                  Approved leave today
                </p>
              </div>
            </div>
            <ArrowUpRight className="w-4 h-4 text-purple-600 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform flex-shrink-0" />
          </button>

          <button
            type="button"
            onClick={() => setStatusFilter('excess_break')}
            className={`p-4 bg-gradient-to-br from-rose-50/70 to-white rounded-2xl border hover:border-rose-400 hover:shadow-md shadow-xs flex items-center justify-between gap-3 text-left transition cursor-pointer group ${statusFilter === 'excess_break'
              ? 'border-rose-400 ring-2 ring-rose-100'
              : 'border-rose-200/80'
              }`}
          >
            <div className="flex items-center gap-3">
              <div className="p-2.5 rounded-xl bg-rose-100 text-rose-700 flex-shrink-0">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div>
                <p className="text-[10px] font-bold uppercase tracking-wider text-rose-700">
                  Excess Break Alerts
                </p>
                <p className="text-xl font-extrabold text-slate-900">{excessBreakEmployees.length}</p>
                <p className="text-[10px] text-rose-700/80 mt-0.5">
                  Staff exceeding 75m break
                </p>
              </div>
            </div>
            <ArrowUpRight className="w-4 h-4 text-rose-600 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform flex-shrink-0" />
          </button>
        </div>
      )}

      {/* Main Roster Panel (10-row preview) */}
      <AttendanceRoster
        onNavigate={onNavigate}
        statusFilter={statusFilter}
        onStatusFilterChange={setStatusFilter}
        previewLimit={10}
        onViewMore={() => onNavigate?.('attendance')}
        selectedDate={selectedDate}
        sessionsOverride={activeSessions}
        loadingSessions={loadingDateSessions}
        showDateFilter={false}
      />
    </div>
  );
};
