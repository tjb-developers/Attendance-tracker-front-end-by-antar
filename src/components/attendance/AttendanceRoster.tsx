import React, { useState, useMemo, useEffect } from 'react';
import { useApp } from '../../context/AppContext';
import { attendanceApi } from '../../services/apiClient';
import { PaginationBar } from '../common/PaginationBar';
import {
  CheckCircle2,
  Coffee,
  Briefcase,
  LogOut,
  LogIn,
  UserX,
  Search,
  Clock,
  Eye,
  ArrowRight,
  CalendarDays,
  X,
} from 'lucide-react';
import { AttendanceSession, Employee, AttendanceCalendarDay, OvertimeQueueItem } from '../../types';
import { ActiveTab } from '../layout/Sidebar';
import { AttendanceDateFilter, getTodayIso } from './AttendanceDateFilter';
import { computeLateAndEarlyMinutes, formatTimeDisplay } from '../../utils/attendanceTime';

export interface AttendanceRosterProps {
  onNavigate?: (tab: ActiveTab) => void;
  statusFilter?: string;
  onStatusFilterChange?: (status: string) => void;
  previewLimit?: number;
  onViewMore?: () => void;
  pageSize?: number;
  selectedDate?: string;
  onDateChange?: (dateIso: string) => void;
  sessionsOverride?: AttendanceSession[];
  loadingSessions?: boolean;
  showDateFilter?: boolean;
}

export const AttendanceRoster: React.FC<AttendanceRosterProps> = ({
  onNavigate,
  statusFilter: controlledStatusFilter,
  onStatusFilterChange,
  previewLimit,
  onViewMore,
  pageSize = 10,
  selectedDate: controlledDate,
  onDateChange,
  sessionsOverride,
  loadingSessions: controlledLoadingSessions,
  showDateFilter = true,
}) => {
  const {
    filteredEmployees,
    filteredSessions,
    fetchSessionsByDate,
    filteredOfficialDutyRequests,
    offices,
    selectedOfficeId,
  } = useApp();

  const todayIso = getTodayIso();
  const [internalDate, setInternalDate] = useState<string>(todayIso);
  const activeDate = controlledDate ?? internalDate;
  const handleDateChange = (next: string) => {
    if (onDateChange) {
      onDateChange(next);
    } else {
      setInternalDate(next);
    }
  };

  const [dateSessions, setDateSessions] = useState<AttendanceSession[]>([]);
  const [internalLoadingSessions, setInternalLoadingSessions] = useState(false);

  useEffect(() => {
    if (sessionsOverride !== undefined || activeDate === todayIso) return;
    let cancelled = false;
    setInternalLoadingSessions(true);
    fetchSessionsByDate(activeDate)
      .then((list) => {
        if (!cancelled) setDateSessions(list);
      })
      .finally(() => {
        if (!cancelled) setInternalLoadingSessions(false);
      });
    return () => {
      cancelled = true;
    };
  }, [activeDate, todayIso, selectedOfficeId, sessionsOverride]);

  const activeSessions =
    sessionsOverride ?? (activeDate === todayIso ? filteredSessions : dateSessions);
  const isLoadingSessions = controlledLoadingSessions ?? internalLoadingSessions;

  const [searchTerm, setSearchTerm] = useState('');
  const [internalStatusFilter, setInternalStatusFilter] = useState<string>('all');
  const statusFilter = controlledStatusFilter ?? internalStatusFilter;
  const setStatusFilter = (next: string) => {
    if (onStatusFilterChange) {
      onStatusFilterChange(next);
    } else {
      setInternalStatusFilter(next);
    }
  };

  const [selectedSession, setSelectedSession] = useState<{
    session: AttendanceSession;
    employee: Employee;
  } | null>(null);
  const [viewingDay, setViewingDay] = useState<AttendanceCalendarDay | null>(null);
  const [viewingOvertime, setViewingOvertime] = useState<OvertimeQueueItem | null>(null);
  const [loadingDay, setLoadingDay] = useState(false);
  const [todayOvertimeMap, setTodayOvertimeMap] = useState<Record<string, OvertimeQueueItem>>({});

  useEffect(() => {
    let cancelled = false;
    const loadTodayOvertime = async () => {
      const res = await attendanceApi.getOvertimeQueue({
        office_id: selectedOfficeId,
        status: 'all',
      });
      if (!cancelled && !res.error && Array.isArray(res.data?.overtime)) {
        const map: Record<string, OvertimeQueueItem> = {};
        for (const item of res.data.overtime as OvertimeQueueItem[]) {
          if (item.attendance_date === activeDate) {
            map[item.emp_id] = item;
          }
        }
        setTodayOvertimeMap(map);
      }
    };
    loadTodayOvertime();
    return () => {
      cancelled = true;
    };
  }, [selectedOfficeId, activeSessions.length, activeDate]);

  const openInspector = async (session: AttendanceSession, employee: Employee) => {
    setSelectedSession({ session, employee });
    setViewingDay(null);
    setViewingOvertime(todayOvertimeMap[employee.id] ?? null);
    setLoadingDay(true);
    try {
      const empOfficeId = employee.office_id || (employee as any).emp_official_id || selectedOfficeId;
      const [calRes, otRes] = await Promise.all([
        attendanceApi.getCalendar(employee.id, activeDate, activeDate),
        attendanceApi.getOvertimeQueue({
          office_id: empOfficeId,
          status: 'all',
        }),
      ]);
      if (!calRes.error && Array.isArray(calRes.data?.days) && calRes.data.days.length > 0) {
        setViewingDay(calRes.data.days[0]);
      }
      if (!otRes.error && Array.isArray(otRes.data?.overtime)) {
        const matchedOt = otRes.data.overtime.find(
          (o: OvertimeQueueItem) => o.emp_id === employee.id && o.attendance_date === activeDate
        );
        if (matchedOt) {
          setViewingOvertime(matchedOt);
        }
      }
    } finally {
      setLoadingDay(false);
    }
  };

  const staffStatusList = useMemo(() => {
    return filteredEmployees.map((emp) => {
      const session = activeSessions.find(
        (s) => s.employee_id === emp.id && (!s.attendance_date || s.attendance_date.slice(0, 10) === activeDate)
      );
      return {
        employee: emp,
        session: session || null,
        status: session ? session.active_status : 'absent',
      };
    });
  }, [filteredEmployees, activeSessions, activeDate]);

  const filteredRoster = useMemo(() => {
    return staffStatusList.filter(({ employee, session, status }) => {
      const matchesSearch =
        employee.full_name.toLowerCase().includes(searchTerm.toLowerCase()) ||
        (employee.employee_code || '').toLowerCase().includes(searchTerm.toLowerCase()) ||
        (employee.designation || '').toLowerCase().includes(searchTerm.toLowerCase());

      if (!matchesSearch) return false;
      if (statusFilter === 'all') return true;
      if (statusFilter === 'checked_in') {
        return (
          session !== null &&
          (!!session.check_in_time ||
            status === 'working' ||
            status === 'on_break' ||
            status === 'on_official_work' ||
            status === 'checked_out')
        );
      }
      if (statusFilter === 'working') {
        return (
          session !== null &&
          status === 'working' &&
          (session as any).is_inside_geofence !== false
        );
      }
      if (statusFilter === 'excess_break') {
        return session ? session.actual_break_minutes > 75 : false;
      }
      return status === statusFilter;
    });
  }, [staffStatusList, searchTerm, statusFilter]);

  const [currentPage, setCurrentPage] = useState(1);
  useEffect(() => {
    setCurrentPage(1);
  }, [searchTerm, statusFilter, selectedOfficeId, activeDate]);

  const safePage = Math.min(currentPage, Math.max(1, Math.ceil(filteredRoster.length / pageSize)));
  const displayedRoster = previewLimit
    ? filteredRoster.slice(0, previewLimit)
    : filteredRoster.slice((safePage - 1) * pageSize, safePage * pageSize);

  const formatMins = (minutes?: number | null) => {
    const safe = Number(minutes) || 0;
    const hrs = Math.floor(safe / 60);
    const mins = safe % 60;
    if (hrs === 0) return `${mins}m`;
    return `${hrs}h ${mins}m`;
  };

  const formatTimeStr = (isoString?: string | null, emptyLabel = '--:--') =>
    formatTimeDisplay(isoString, emptyLabel);

  return (
    <>
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden">
        {/* Table controls */}
        <div className="p-4 sm:p-5 border-b border-slate-100 space-y-3">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="flex items-center gap-2 flex-shrink-0">
              <h3 className="font-bold text-slate-900 text-sm sm:text-base whitespace-nowrap">
                Daily Attendance Roster
              </h3>
              <span className="px-2 py-0.5 rounded-full text-xs font-bold bg-slate-100 text-slate-600 whitespace-nowrap">
                {filteredRoster.length} staff
              </span>
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2">
              {/* Search Box */}
              <div className="relative min-w-[210px] flex-1 sm:flex-initial">
                <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  placeholder="Search staff, code, role..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="w-full pl-9 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600 focus:bg-white transition"
                />
              </div>

              {showDateFilter && (
                <AttendanceDateFilter selectedDate={activeDate} onDateChange={handleDateChange} />
              )}
            </div>
          </div>

          {/* Status Filter */}
          <div className="flex flex-wrap items-center gap-1.5">
            {[
              { id: 'all', label: 'All' },
              { id: 'checked_in', label: 'Checked In' },
              { id: 'working', label: 'Present' },
              { id: 'on_break', label: 'Break' },
              { id: 'excess_break', label: 'Excess Break' },
              { id: 'on_official_work', label: 'Field Work' },
              { id: 'checked_out', label: 'Checked Out' },
              { id: 'absent', label: 'Absent' },
            ].map((pill) => (
              <button
                key={pill.id}
                onClick={() => setStatusFilter(pill.id)}
                className={`px-2.5 py-1 text-xs font-semibold rounded-lg transition whitespace-nowrap cursor-pointer ${
                  statusFilter === pill.id
                    ? 'bg-slate-900 text-white shadow-xs'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                {pill.label}
              </button>
            ))}
          </div>
        </div>

        {/* Roster Table */}
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-bold uppercase tracking-wider text-[10px]">
                <th className="py-3 px-4">Employee</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4">Check-In</th>
                <th className="py-3 px-4">Check-Out</th>
                <th className="py-3 px-4">Office Working</th>
                <th className="py-3 px-4">Break Time</th>
                <th className="py-3 px-4">Field Work</th>
                <th className="py-3 px-4">Overtime</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-slate-700">
              {isLoadingSessions ? (
                <tr>
                  <td colSpan={9} className="text-center py-10 text-slate-400">
                    Loading attendance records for {activeDate}...
                  </td>
                </tr>
              ) : filteredRoster.length === 0 ? (
                <tr>
                  <td colSpan={9} className="text-center py-10 text-slate-400">
                    No staff attendance records found for this office.
                  </td>
                </tr>
              ) : (
                displayedRoster.map(({ employee, session, status }) => {
                  const isExcessBreak = session ? session.actual_break_minutes > 75 : false;

                  return (
                    <tr
                      key={employee.id}
                      onClick={() => session && openInspector(session, employee)}
                      className={`hover:bg-slate-50/80 transition ${session ? 'cursor-pointer' : ''}`}
                    >
                      {/* Employee Info */}
                      <td className="py-3.5 px-4">
                        <div className="flex items-center gap-3">
                          <div className="w-8 h-8 rounded-full bg-slate-200 text-slate-700 flex items-center justify-center font-bold text-xs flex-shrink-0 overflow-hidden border border-slate-200">
                            {(employee as any).emp_photo_url || (employee as any).photo_url ? (
                              <img
                                src={(employee as any).emp_photo_url || (employee as any).photo_url}
                                alt={employee.full_name}
                                className="w-full h-full object-cover"
                              />
                            ) : (
                              employee.full_name.charAt(0)
                            )}
                          </div>
                          <div>
                            <p className="font-bold text-slate-900 text-xs">{employee.full_name}</p>
                            <p className="text-[10px] text-slate-500 font-mono">
                              {employee.employee_code} &bull; {employee.designation}
                            </p>
                          </div>
                        </div>
                      </td>

                      {/* Status Pill */}
                      <td className="py-3.5 px-4">
                        {status === 'working' && (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold bg-emerald-50 text-[#10B981] border border-emerald-200">
                            <span className="w-1.5 h-1.5 rounded-full bg-[#10B981] animate-pulse" />
                            Present / Working
                          </span>
                        )}
                        {status === 'on_break' && (
                          <span
                            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold ${
                              isExcessBreak
                                ? 'bg-amber-100 text-amber-900 border border-amber-300 animate-pulse'
                                : 'bg-amber-50 text-[#F59E0B] border border-amber-200'
                            }`}
                          >
                            <Coffee className="w-3 h-3" />
                            {isExcessBreak ? 'Excess Break' : 'On Break'}
                          </span>
                        )}
                        {status === 'on_official_work' && (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold bg-blue-50 text-[#3B82F6] border border-blue-200">
                            <Briefcase className="w-3 h-3" />
                            Field Work
                          </span>
                        )}
                        {status === 'checked_out' && (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold bg-slate-100 text-slate-600 border border-slate-200">
                            <LogOut className="w-3 h-3" />
                            Checked Out
                          </span>
                        )}
                        {status === 'on_leave' && (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold bg-purple-50 text-purple-700 border border-purple-200">
                            <CalendarDays className="w-3 h-3" />
                            On Leave
                          </span>
                        )}
                        {status === 'official_holiday' && (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold bg-teal-50 text-teal-700 border border-teal-200">
                            <CalendarDays className="w-3 h-3" />
                            Holiday
                          </span>
                        )}
                        {status === 'weekly_off' && (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold bg-slate-100 text-slate-500 border border-slate-200">
                            Weekly Off
                          </span>
                        )}
                        {status === 'absent' && (
                          session?.attendance_status === 'absent' || activeDate !== todayIso ? (
                            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold bg-rose-50 text-[#EF4444] border border-rose-200">
                              <UserX className="w-3 h-3" />
                              Absent
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold bg-slate-100 text-slate-600 border border-slate-200">
                              <Clock className="w-3 h-3" />
                              Not Checked In
                            </span>
                          )
                        )}
                      </td>

                      {/* Check In Time */}
                      <td className="py-3.5 px-4 font-mono text-slate-700">
                        {session ? formatTimeStr(session.check_in_time) : '--:--'}
                      </td>

                      {/* Check Out Time */}
                      <td className="py-3.5 px-4 font-mono text-slate-700">
                        {session ? formatTimeStr(session.check_out_time) : '--:--'}
                      </td>

                      {/* Office Working Time */}
                      <td className="py-3.5 px-4 font-mono">
                        {session
                          ? formatMins(session.office_working_minutes ?? session.confirmed_working_minutes)
                          : '--'}
                      </td>

                      {/* Break Time */}
                      <td className="py-3.5 px-4">
                        {session ? (
                          <div className="font-mono text-slate-700">
                            <span
                              className={`font-medium ${
                                isExcessBreak
                                  ? 'text-amber-700 font-bold bg-amber-50 px-1.5 py-0.5 rounded border border-amber-200'
                                  : 'text-slate-700'
                              }`}
                            >
                              {formatMins(
                                Number((session as any).break_duration ?? session.actual_break_minutes ?? 0)
                              )}
                              {isExcessBreak && ' (ALERT)'}
                            </span>
                          </div>
                        ) : (
                          '--'
                        )}
                      </td>

                      {/* Field Work & Verification Status */}
                      <td className="py-3.5 px-4" onClick={(e) => e.stopPropagation()}>
                        {(() => {
                          const todayDuty = filteredOfficialDutyRequests.find(
                            (d) => d.employee_id === employee.id && d.attendance_date === activeDate
                          );
                          const visitMins =
                            Number(
                              (session as any)?.office_visit_duration ??
                                session?.approved_official_work_minutes ??
                                session?.pending_official_work_minutes ??
                                todayDuty?.duration_minutes ??
                                0
                            ) || 0;
                          const reviewStatus = (session as any)?.office_visit_review_status || todayDuty?.approval_status;
                          const isVerified =
                            reviewStatus === 'approved' ||
                            (session?.approved_official_work_minutes ?? 0) > 0;

                          if (!session && !todayDuty) {
                            return '--';
                          }

                          if (visitMins === 0 && !todayDuty) {
                            return <span className="font-mono text-slate-400">0m</span>;
                          }

                          if (isVerified) {
                            return (
                              <div className="inline-flex items-center gap-1.5 flex-wrap">
                                <span className="font-mono font-bold text-slate-800">
                                  {formatMins(visitMins)}
                                </span>
                                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                                  <CheckCircle2 className="w-2.5 h-2.5" />
                                  Verified
                                </span>
                              </div>
                            );
                          }

                          return (
                            <div className="inline-flex items-center gap-1.5 flex-wrap">
                              <span className="font-mono font-bold text-slate-800">
                                {formatMins(visitMins)}
                              </span>
                              <button
                                type="button"
                                onClick={() => onNavigate?.('outduty')}
                                className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-bold bg-rose-50 text-rose-700 border border-rose-200 hover:bg-rose-100 cursor-pointer"
                                title="Verification under development"
                              >
                                <Clock className="w-2.5 h-2.5" />
                                Not Verified
                              </button>
                            </div>
                          );
                        })()}
                      </td>

                      {/* Overtime Duration */}
                      <td className="py-3.5 px-4">
                        {(() => {
                          const todayOt = todayOvertimeMap[employee.id];
                          const otMins =
                            Number(
                              todayOt?.overtime_duration ??
                                (session as any)?.overtime_duration ??
                                0
                            ) || 0;
                          if (!session && !todayOt) {
                            return '--';
                          }
                          if (otMins === 0) {
                            return <span className="font-mono text-slate-400">0m</span>;
                          }
                          return (
                            <div className="inline-flex items-center gap-1.5 flex-wrap">
                              <span className="font-mono font-bold text-indigo-700">
                                {formatMins(otMins)}
                              </span>
                              {todayOt?.overtime_status && (
                                <span
                                  className={`px-1.5 py-0.5 rounded text-[10px] font-bold uppercase ${
                                    todayOt.overtime_status === 'approved'
                                      ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                      : todayOt.overtime_status === 'rejected'
                                      ? 'bg-rose-50 text-rose-700 border border-rose-200'
                                      : 'bg-amber-50 text-amber-700 border border-amber-200'
                                  }`}
                                >
                                  {todayOt.overtime_status}
                                </span>
                              )}
                            </div>
                          );
                        })()}
                      </td>

                      {/* Details Action */}
                      <td className="py-3.5 px-4 text-right" onClick={(e) => e.stopPropagation()}>
                        {session ? (
                          <button
                            onClick={() => openInspector(session, employee)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold text-blue-600 hover:text-blue-800 bg-blue-50 hover:bg-blue-100 rounded-lg transition cursor-pointer"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            <span>Inspect</span>
                          </button>
                        ) : (
                          <span className="text-slate-400 text-[11px]">No log</span>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {previewLimit ? (
          onViewMore && (
            <div className="px-4 py-3 border-t border-slate-100 bg-slate-50/70 flex items-center justify-between gap-3">
              <span className="text-xs text-slate-500 font-medium">
                Showing {displayedRoster.length} of {filteredRoster.length} staff
              </span>
              <button
                type="button"
                onClick={onViewMore}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-bold bg-blue-600 hover:bg-blue-700 text-white shadow-xs transition cursor-pointer"
              >
                <span>View More</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          )
        ) : (
          <PaginationBar
            totalItems={filteredRoster.length}
            pageSize={pageSize}
            currentPage={safePage}
            onPageChange={setCurrentPage}
            itemLabel="employees"
          />
        )}
      </div>

      {/* Full Attendance Details Modal */}
      {selectedSession && (() => {
        const { session, employee } = selectedSession;
        const empAny = employee as any;
        const sessionAny = session as any;
        const dayAny = viewingDay as any;
        const off = offices.find(
          (o) => o.id === (session.office_id || employee.office_id || empAny.emp_official_id)
        );
        const photoUrl = empAny.emp_photo_url || empAny.photo_url;

        const officeStartRaw = dayAny?.schedule_start_at || off?.office_start_time || off?.shift_start_time;
        const officeEndRaw = dayAny?.schedule_end_at || off?.office_end_time || off?.shift_end_time;
        const officeStartDisplay = formatTimeStr(officeStartRaw, '—');
        const officeEndDisplay = formatTimeStr(officeEndRaw, '—');
        const schedBreakStart = formatTimeStr(
          dayAny?.schedule_break_start_at || off?.break_start_time,
          '—'
        );
        const schedBreakEnd = formatTimeStr(
          dayAny?.schedule_break_end_at || off?.break_end_time,
          '—'
        );

        const checkInRaw = viewingDay?.check_in_at ?? session.check_in_time;
        const checkOutRaw = viewingDay?.check_out_at ?? session.check_out_time;
        const checkInDisplay = formatTimeStr(checkInRaw, '—');
        const checkOutDisplay = formatTimeStr(checkOutRaw, '—');
        const breakStartDisplay = formatTimeStr(viewingDay?.break_start_at ?? sessionAny.break_start_at, '—');
        const breakEndDisplay = formatTimeStr(viewingDay?.break_end_at ?? sessionAny.break_end_at, '—');
        const breakMins = Number(viewingDay?.break_duration ?? sessionAny.break_duration ?? session.actual_break_minutes ?? 0);
        const visitStartDisplay = formatTimeStr(viewingDay?.office_visit_start_at ?? sessionAny.office_visit_start_at, '—');
        const visitEndDisplay = formatTimeStr(viewingDay?.office_visit_end_at ?? sessionAny.office_visit_end_at, '—');
        const visitMins = Number(
          viewingDay?.office_visit_duration ??
            sessionAny.office_visit_duration ??
            session.approved_official_work_minutes ??
            session.pending_official_work_minutes ??
            0
        );
        const regularWorkMins = Number(
          viewingDay?.regular_work_duration ??
            session.office_working_minutes ??
            session.confirmed_working_minutes ??
            0
        );
        const otStart = viewingOvertime?.overtime_start_time ?? dayAny?.overtime_start_time;
        const otEnd = viewingOvertime?.overtime_end_time ?? dayAny?.overtime_end_time;
        const otDuration = Number(viewingOvertime?.overtime_duration ?? dayAny?.overtime_duration ?? 0);
        const otStatus = viewingOvertime?.overtime_status ?? dayAny?.overtime_status;
        const otApprovedAt = viewingOvertime?.approved_at ?? dayAny?.approved_at;
        const overtimeCreditedMins = Number(
          dayAny?.approved_overtime_minutes ??
            (otStatus === 'approved' && otDuration > 0 ? otDuration : undefined) ??
            sessionAny.approved_overtime_minutes ??
            dayAny?.total_overtime_duration ??
            sessionAny.total_overtime_duration ??
            0
        );
        const { lateMins, earlyMins } = computeLateAndEarlyMinutes({
          shiftStart: officeStartRaw,
          shiftEnd: officeEndRaw,
          checkIn: checkInRaw,
          checkOut: checkOutRaw,
          backendLate: viewingDay?.late_duration ?? sessionAny.late_duration,
          backendEarly: viewingDay?.early_exit_duration ?? sessionAny.early_exit_duration,
        });

        const hasOvertime = Boolean(otStart || otEnd || otDuration > 0);
        const overtimeReason =
          viewingOvertime?.overtime_reason ||
          dayAny?.overtime_reason ||
          viewingDay?.check_in_overtime_reason;
        const visitStartReason =
          viewingOvertime?.office_visit_start_reason ||
          viewingDay?.office_visit_start_reason ||
          sessionAny.office_visit_start_reason;
        const visitEndReason =
          viewingOvertime?.office_visit_end_reason ||
          viewingDay?.office_visit_end_reason ||
          sessionAny.office_visit_end_reason;
        const rejectionReason = viewingOvertime?.rejection_reason ?? dayAny?.rejection_reason;

        return (
          <div
            className="fixed inset-0 z-50 !mt-0 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs"
            onClick={() => setSelectedSession(null)}
          >
            <div
              className="bg-white rounded-2xl shadow-2xl border border-slate-200 max-w-4xl w-full max-h-[92vh] flex flex-col overflow-hidden animate-fade-in"
              onClick={(e) => e.stopPropagation()}
            >
              {/* Dark Header */}
              <div className="px-6 py-4 bg-gradient-to-r from-slate-900 to-indigo-950 text-white flex items-center justify-between gap-4 flex-shrink-0">
                <div className="flex items-center gap-3.5 min-w-0">
                  <div className="w-11 h-11 rounded-xl bg-indigo-600 border border-indigo-400/40 flex items-center justify-center font-extrabold text-sm overflow-hidden flex-shrink-0">
                    {photoUrl ? (
                      <img
                        src={photoUrl}
                        alt={employee.full_name}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      employee.full_name.charAt(0)
                    )}
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h3 className="font-bold text-base truncate">{employee.full_name}</h3>
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase bg-indigo-500/25 text-indigo-200 border border-indigo-400/40">
                        {session.active_status.replace(/_/g, ' ')}
                      </span>
                    </div>
                    <p className="text-[11px] text-indigo-200 font-mono truncate">
                      {employee.employee_code || '—'} &bull; {off?.office_name || 'Assigned Office'} &bull; {activeDate}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedSession(null)}
                  className="text-slate-300 hover:text-white p-1 rounded-lg cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Body */}
              <div className="p-5 space-y-4 text-xs overflow-y-auto flex-1">
                {/* Office Schedule Bar */}
                <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/80 grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <span className="text-[10px] font-bold uppercase text-slate-400 block">
                      Office Shift Schedule
                    </span>
                    <span className="font-mono font-bold text-slate-900">
                      {officeStartDisplay} – {officeEndDisplay}
                    </span>
                  </div>
                  <div>
                    <span className="text-[10px] font-bold uppercase text-slate-400 block">
                      Scheduled Break Window
                    </span>
                    <span className="font-mono font-bold text-slate-900">
                      {schedBreakStart} – {schedBreakEnd}
                    </span>
                  </div>
                  <div>
                    <span className="text-[10px] font-bold uppercase text-slate-400 block">
                      Overtime Window{otStatus ? ` (${otStatus})` : ''}
                    </span>
                    <span className="font-mono font-bold text-indigo-700">
                      {hasOvertime
                        ? `${formatTimeStr(otStart, '—')} – ${formatTimeStr(otEnd, '—')} (${formatMins(otDuration)})`
                        : '—'}
                    </span>
                  </div>
                </div>

                {loadingDay ? (
                  <div className="py-6 text-center text-xs text-slate-500 font-semibold">
                    Loading full daily attendance details...
                  </div>
                ) : (
                  <>
                    {/* 3-Column Attendance Timeline Cards */}
                    <div className="grid grid-cols-1 lg:grid-cols-3 gap-3">
                      {/* Shift Check-In / Check-Out */}
                      <div
                        className={`p-3.5 rounded-xl border shadow-xs ${
                          lateMins > 0
                            ? 'border-rose-200/80 bg-gradient-to-br from-rose-50/60 to-white'
                            : 'border-emerald-200/80 bg-gradient-to-br from-emerald-50/60 to-white'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2 mb-2">
                          <div className="flex items-center gap-2">
                            <span
                              className={`p-1.5 rounded-lg ${
                                lateMins > 0
                                  ? 'bg-rose-100 text-rose-700'
                                  : 'bg-emerald-100 text-emerald-700'
                              }`}
                            >
                              <LogIn className="w-3.5 h-3.5" />
                            </span>
                            <span
                              className={`text-[10px] font-extrabold uppercase tracking-wider ${
                                lateMins > 0 ? 'text-rose-900' : 'text-emerald-900'
                              }`}
                            >
                              Shift Attendance
                            </span>
                          </div>
                          {lateMins > 0 && (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold font-mono bg-rose-100 text-rose-800">
                              Late {formatMins(lateMins)}
                            </span>
                          )}
                        </div>
                        <div className="grid grid-cols-2 gap-2.5">
                          <div
                            className={`bg-white/90 rounded-lg border px-3 py-2 ${
                              lateMins > 0 ? 'border-rose-200' : 'border-emerald-100'
                            }`}
                          >
                            <span className="text-slate-400 block text-[10px] uppercase font-bold">
                              Check-In
                            </span>
                            <span
                              className={`font-bold font-mono text-xs sm:text-sm whitespace-nowrap ${
                                lateMins > 0 ? 'text-rose-700' : 'text-slate-900'
                              }`}
                            >
                              {checkInDisplay}
                            </span>
                          </div>
                          <div
                            className={`bg-white/90 rounded-lg border px-3 py-2 ${
                              earlyMins > 0
                                ? 'border-rose-200'
                                : lateMins > 0
                                ? 'border-slate-200'
                                : 'border-emerald-100'
                            }`}
                          >
                            <span className="text-slate-400 block text-[10px] uppercase font-bold">
                              Check-Out
                            </span>
                            <span
                              className={`font-bold font-mono text-xs sm:text-sm whitespace-nowrap ${
                                earlyMins > 0 ? 'text-rose-700' : 'text-slate-900'
                              }`}
                            >
                              {checkOutDisplay}
                            </span>
                          </div>
                        </div>
                      </div>

                      {/* Break Window */}
                      <div className="p-3.5 rounded-xl border border-amber-200/80 bg-gradient-to-br from-amber-50/60 to-white shadow-xs">
                        <div className="flex items-center justify-between gap-2 mb-2">
                          <div className="flex items-center gap-2">
                            <span className="p-1.5 rounded-lg bg-amber-100 text-amber-700">
                              <Coffee className="w-3.5 h-3.5" />
                            </span>
                            <span className="text-[10px] font-extrabold uppercase tracking-wider text-amber-900">
                              Break Time
                            </span>
                          </div>
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold font-mono bg-amber-100 text-amber-800">
                            {formatMins(breakMins)} / 60m
                          </span>
                        </div>
                        <div className="grid grid-cols-2 gap-2.5">
                          <div className="bg-white/90 rounded-lg border border-amber-100 px-3 py-2">
                            <span className="text-slate-400 block text-[10px] uppercase font-bold">
                              Break Start
                            </span>
                            <span className="font-bold text-amber-800 font-mono text-xs sm:text-sm whitespace-nowrap">
                              {breakStartDisplay}
                            </span>
                          </div>
                          <div className="bg-white/90 rounded-lg border border-amber-100 px-3 py-2">
                            <span className="text-slate-400 block text-[10px] uppercase font-bold">
                              Break End
                            </span>
                            <span className="font-bold text-amber-800 font-mono text-xs sm:text-sm whitespace-nowrap">
                              {breakEndDisplay}
                            </span>
                          </div>
                        </div>
                      </div>

                      {/* Field Work */}
                      <div className="p-3.5 rounded-xl border border-blue-200/80 bg-gradient-to-br from-blue-50/60 to-white shadow-xs">
                        <div className="flex items-center justify-between gap-2 mb-2">
                          <div className="flex items-center gap-2">
                            <span className="p-1.5 rounded-lg bg-blue-100 text-blue-700">
                              <Briefcase className="w-3.5 h-3.5" />
                            </span>
                            <span className="text-[10px] font-extrabold uppercase tracking-wider text-blue-900">
                              Field Work
                            </span>
                          </div>
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold font-mono bg-blue-100 text-blue-800">
                            {formatMins(visitMins)}
                          </span>
                        </div>
                        <div className="grid grid-cols-2 gap-2.5">
                          <div className="bg-white/90 rounded-lg border border-blue-100 px-3 py-2">
                            <span className="text-slate-400 block text-[10px] uppercase font-bold">
                              Start Time
                            </span>
                            <span className="font-bold text-blue-700 font-mono text-xs sm:text-sm whitespace-nowrap">
                              {visitStartDisplay}
                            </span>
                          </div>
                          <div className="bg-white/90 rounded-lg border border-blue-100 px-3 py-2">
                            <span className="text-slate-400 block text-[10px] uppercase font-bold">
                              End Time
                            </span>
                            <span className="font-bold text-blue-700 font-mono text-xs sm:text-sm whitespace-nowrap">
                              {visitEndDisplay}
                            </span>
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* Work Duration & Late/Early Exit Stats */}
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                      <div className="p-3 rounded-xl border border-slate-200 bg-slate-50/70">
                        <span className="text-[10px] font-bold uppercase text-slate-400 block">
                          Regular Work
                        </span>
                        <span className="font-mono font-extrabold text-sm text-slate-900">
                          {formatMins(regularWorkMins)}
                        </span>
                      </div>
                      <div className="p-3 rounded-xl border border-indigo-200/70 bg-indigo-50/50">
                        <span className="text-[10px] font-bold uppercase text-indigo-700 block">
                          Overtime Credited
                        </span>
                        <span className="font-mono font-extrabold text-sm text-indigo-900">
                          {formatMins(overtimeCreditedMins)}
                        </span>
                      </div>
                      <div
                        className={`p-3 rounded-xl border ${
                          lateMins > 0
                            ? 'border-rose-200 bg-rose-50/70 text-rose-700'
                            : 'border-emerald-200 bg-emerald-50/70 text-emerald-700'
                        }`}
                      >
                        <span className="text-[10px] font-bold uppercase block">Late Arrival</span>
                        <span className="font-mono font-extrabold text-sm">
                          {lateMins > 0 ? formatMins(lateMins) : 'On Time (0m)'}
                        </span>
                      </div>
                      <div
                        className={`p-3 rounded-xl border ${
                          earlyMins > 0
                            ? 'border-rose-200 bg-rose-50/70 text-rose-700'
                            : 'border-emerald-200 bg-emerald-50/70 text-emerald-700'
                        }`}
                      >
                        <span className="text-[10px] font-bold uppercase block">Early Exit</span>
                        <span className="font-mono font-extrabold text-sm">
                          {earlyMins > 0 ? formatMins(earlyMins) : 'Full Shift (0m)'}
                        </span>
                      </div>
                    </div>
                  </>
                )}

                {/* Reasons & Review Decision Card */}
                <div className="p-4 rounded-xl bg-slate-50 border border-slate-200/80 space-y-2">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 block">
                    Overtime &amp; Visit Reasons
                  </span>
                  <p className="text-slate-800">
                    <strong>Overtime Reason:</strong>{' '}
                    {hasOvertime ? overtimeReason || '—' : '—'}
                  </p>
                  {visitStartReason && (
                    <p className="text-blue-800">
                      <strong>Field Work Start Reason:</strong> {visitStartReason}
                    </p>
                  )}
                  {visitEndReason && (
                    <p className="text-blue-800">
                      <strong>Field Work End Reason:</strong> {visitEndReason}
                    </p>
                  )}
                  {rejectionReason && (
                    <p className="text-rose-700">
                      <strong>Rejection Reason:</strong> {rejectionReason}
                    </p>
                  )}
                  {hasOvertime && otApprovedAt && otStatus === 'approved' && (
                    <p className="text-emerald-700 font-medium">
                      <strong>Approved On:</strong> {new Date(otApprovedAt).toLocaleString()}
                    </p>
                  )}
                </div>
              </div>

              <div className="px-5 py-3 bg-slate-50 border-t border-slate-200 flex items-center justify-end flex-shrink-0">
                <button
                  type="button"
                  onClick={() => setSelectedSession(null)}
                  className="px-4 py-1.5 rounded-lg text-xs font-semibold bg-slate-800 hover:bg-slate-900 text-white cursor-pointer"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        );
      })()}
    </>
  );
};
