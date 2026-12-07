import React, { useState, useMemo, useEffect } from 'react';
import { useApp } from '../../context/AppContext';
import { PaginationBar } from '../common/PaginationBar';
import {
  FileEdit,
  Shield,
  Search,
  AlertTriangle,
  X,
  Building2,
  Calendar,
  CheckCircle2,
  Coffee,
  Briefcase,
  LogOut,
  UserX,
  CalendarCheck,
} from 'lucide-react';
import { AttendanceSession, Employee } from '../../types';

type OverrideStatus =
  | 'working'
  | 'on_break'
  | 'on_official_work'
  | 'checked_out'
  | 'on_leave'
  | 'absent';

export const GlobalOverrides: React.FC = () => {
  const {
    sessions,
    fetchSessionsByDate,
    employees,
    leaveRequests,
    offices,
    selectedOfficeId,
    overrideAttendanceSession,
    isSuperAdmin,
  } = useApp();

  const todayIso = new Date().toLocaleDateString('en-CA');
  const [selectedDate, setSelectedDate] = useState<string>(todayIso);
  const [dateSessions, setDateSessions] = useState<AttendanceSession[]>([]);
  const [officeFilter, setOfficeFilter] = useState<string>(
    selectedOfficeId && selectedOfficeId !== 'all' ? selectedOfficeId : 'all'
  );
  const [statusFilter, setStatusFilter] = useState<'all' | OverrideStatus>('all');
  const [searchTerm, setSearchTerm] = useState('');
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    if (selectedDate === todayIso) return;
    let cancelled = false;
    fetchSessionsByDate(selectedDate).then((list) => {
      if (!cancelled) setDateSessions(list);
    });
    return () => {
      cancelled = true;
    };
  }, [selectedDate, todayIso, selectedOfficeId]);

  const activeSessions = selectedDate === todayIso ? sessions : dateSessions;

  const [editingRecord, setEditingRecord] = useState<{
    employee: Employee;
    session: AttendanceSession | null;
    currentStatus: OverrideStatus;
  } | null>(null);

  const [overrideForm, setOverrideForm] = useState({
    status: 'working' as OverrideStatus,
    check_in_time: '',
    check_out_time: '',
    office_working_minutes: 0,
    approved_official_work_minutes: 0,
    actual_break_minutes: 0,
    confirmed_working_minutes: 0,
    leave_type: 'casual',
    leave_reason: '',
    admin_remarks: '',
  });

  const [formError, setFormError] = useState<string | null>(null);

  if (!isSuperAdmin) {
    return (
      <div className="p-8 text-center bg-white rounded-2xl border border-slate-200">
        <Shield className="w-12 h-12 text-rose-500 mx-auto mb-3" />
        <h3 className="text-lg font-bold text-slate-900">Restricted Super Admin Area</h3>
        <p className="text-xs text-slate-500 mt-1">
          Only Super Administrators hold global override authority to alter attendance, leave, or duty records.
        </p>
      </div>
    );
  }

  const employeeRows = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();

    return employees
      .filter((emp) => {
        const empOfficeId = (emp as any).emp_official_id || emp.office_id;
        if (officeFilter !== 'all' && empOfficeId !== officeFilter) return false;
        if (q) {
          const matches =
            (emp.full_name || '').toLowerCase().includes(q) ||
            (emp.employee_code || '').toLowerCase().includes(q) ||
            ((emp as any).emp_desig || emp.designation || '').toLowerCase().includes(q);
          if (!matches) return false;
        }
        return true;
      })
      .map((emp) => {
        const session =
          activeSessions.find(
            (s) => s.employee_id === emp.id && s.attendance_date === selectedDate
          ) || null;
        const approvedLeave =
          leaveRequests.find(
            (l) =>
              l.employee_id === emp.id &&
              l.status === 'approved' &&
              l.start_date <= selectedDate &&
              l.end_date >= selectedDate
          ) || null;

        let currentStatus: OverrideStatus = 'absent';
        if (session) {
          currentStatus =
            ((session as any).status as OverrideStatus) || session.active_status;
        } else if (approvedLeave) {
          currentStatus = 'on_leave';
        }

        return { employee: emp, session, approvedLeave, currentStatus };
      })
      .filter((row) => {
        if (statusFilter === 'all') return true;
        return row.currentStatus === statusFilter;
      });
  }, [employees, activeSessions, leaveRequests, selectedDate, officeFilter, statusFilter, searchTerm]);

  const PAGE_SIZE = 10;
  const [currentPage, setCurrentPage] = useState(1);
  useEffect(() => {
    setCurrentPage(1);
  }, [selectedDate, officeFilter, statusFilter, searchTerm]);
  const safePage = Math.min(currentPage, Math.max(1, Math.ceil(employeeRows.length / PAGE_SIZE)));
  const paginatedRows = employeeRows.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  const toLocalInput = (isoOrStr?: string | null, fallbackDate?: string) => {
    if (!isoOrStr) {
      return fallbackDate ? `${fallbackDate}T10:00` : '';
    }
    const d = new Date(isoOrStr);
    if (isNaN(d.getTime())) return isoOrStr.slice(0, 16);
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(
      d.getHours()
    )}:${pad(d.getMinutes())}`;
  };

  const openOverrideModal = (
    employee: Employee,
    session: AttendanceSession | null,
    currentStatus: OverrideStatus
  ) => {
    setEditingRecord({ employee, session, currentStatus });
    setOverrideForm({
      status: currentStatus,
      check_in_time: session?.check_in_time
        ? toLocalInput(session.check_in_time)
        : `${selectedDate}T10:00`,
      check_out_time: session?.check_out_time ? toLocalInput(session.check_out_time) : '',
      office_working_minutes: session?.office_working_minutes ?? 0,
      approved_official_work_minutes: session?.approved_official_work_minutes ?? 0,
      actual_break_minutes: session?.actual_break_minutes ?? 0,
      confirmed_working_minutes: session?.confirmed_working_minutes ?? 0,
      leave_type: 'casual',
      leave_reason: '',
      admin_remarks: '',
    });
    setFormError(null);
  };

  const isNonWorkingStatus =
    overrideForm.status === 'absent' || overrideForm.status === 'on_leave';

  const handleAutoCalcConfirmed = () => {
    setOverrideForm((prev) => ({
      ...prev,
      confirmed_working_minutes:
        Number(prev.office_working_minutes || 0) +
        Number(prev.approved_official_work_minutes || 0),
    }));
  };

  const handleSaveOverride = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingRecord) return;
    if (!overrideForm.admin_remarks.trim()) {
      setFormError('Mandatory administrative remark is required for any system override.');
      return;
    }
    if (overrideForm.status === 'on_leave' && !overrideForm.leave_reason.trim()) {
      setFormError('Please provide a leave reason when overriding status to On Leave.');
      return;
    }
    if (!isNonWorkingStatus && overrideForm.check_in_time && overrideForm.check_out_time) {
      const ci = new Date(overrideForm.check_in_time).getTime();
      const co = new Date(overrideForm.check_out_time).getTime();
      if (!isNaN(ci) && !isNaN(co) && co <= ci) {
        setFormError('Check-Out time must be after Check-In time.');
        return;
      }
    }

    const empOfficeId =
      (editingRecord.employee as any).emp_official_id ||
      editingRecord.employee.office_id;

    setIsSaving(true);
    const ok = await overrideAttendanceSession(editingRecord.session?.id || null, {
      employee_id: editingRecord.employee.id,
      office_id: empOfficeId,
      attendance_date: selectedDate,
      status: overrideForm.status,
      active_status: isNonWorkingStatus
        ? overrideForm.status
        : (overrideForm.status as AttendanceSession['active_status']),
      check_in_time:
        !isNonWorkingStatus && overrideForm.check_in_time
          ? new Date(overrideForm.check_in_time).toISOString()
          : null,
      check_out_time:
        !isNonWorkingStatus && overrideForm.check_out_time
          ? new Date(overrideForm.check_out_time).toISOString()
          : null,
      office_working_minutes: isNonWorkingStatus
        ? 0
        : Number(overrideForm.office_working_minutes || 0),
      approved_official_work_minutes: isNonWorkingStatus
        ? 0
        : Number(overrideForm.approved_official_work_minutes || 0),
      actual_break_minutes: isNonWorkingStatus
        ? 0
        : Number(overrideForm.actual_break_minutes || 0),
      confirmed_working_minutes: isNonWorkingStatus
        ? 0
        : Number(overrideForm.confirmed_working_minutes || 0),
      ...(overrideForm.status === 'on_leave'
        ? {
            leave_type: overrideForm.leave_type,
            leave_reason: overrideForm.leave_reason.trim(),
          }
        : {}),
      admin_remarks: overrideForm.admin_remarks.trim(),
    });
    setIsSaving(false);

    if (ok) {
      setEditingRecord(null);
      if (selectedDate !== todayIso) {
        const list = await fetchSessionsByDate(selectedDate);
        setDateSessions(list);
      }
    }
  };

  const formatMins = (minutes: number) => {
    const hrs = Math.floor(minutes / 60);
    const mins = minutes % 60;
    if (hrs === 0) return `${mins}m`;
    return `${hrs}h ${mins}m`;
  };

  const renderStatusBadge = (status: OverrideStatus) => {
    switch (status) {
      case 'working':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
            <CheckCircle2 className="w-3 h-3" />
            Present (Working)
          </span>
        );
      case 'on_break':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-amber-50 text-amber-700 border border-amber-200">
            <Coffee className="w-3 h-3" />
            On Break
          </span>
        );
      case 'on_official_work':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-blue-50 text-blue-700 border border-blue-200">
            <Briefcase className="w-3 h-3" />
            Field Work
          </span>
        );
      case 'checked_out':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-700 border border-slate-200">
            <LogOut className="w-3 h-3" />
            Checked Out
          </span>
        );
      case 'on_leave':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-purple-50 text-purple-700 border border-purple-200">
            <CalendarCheck className="w-3 h-3" />
            On Leave
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-rose-50 text-rose-700 border border-rose-200">
            <UserX className="w-3 h-3" />
            Absent
          </span>
        );
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-xl sm:text-2xl font-extrabold text-slate-900 tracking-tight">
              Global Attendance Overrides Desk
            </h2>
            <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold uppercase bg-amber-100 text-amber-900">
              Super Admin Overrides
            </span>
          </div>
          <p className="text-xs sm:text-sm text-slate-500">
            Full Super Admin authority to rewrite check-in/out times, break time, field work time, leave, or present/absent status for any employee.
          </p>
        </div>
      </div>

      {/* Warning Alert */}
      <div className="p-3.5 bg-amber-50/80 border border-amber-200 rounded-xl text-xs text-amber-950 flex items-start gap-2.5">
        <AlertTriangle className="w-4 h-4 text-amber-600 flex-shrink-0 mt-0.5" />
        <div>
          <span className="font-bold">Super Admin Audit Guarantee: </span>
          <span>
            Every manual override is indelibly captured in the System Audit Log with the timestamp, original values, modified values, and mandatory justification remarks.
          </span>
        </div>
      </div>

      {/* Filters Card */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex items-center gap-1.5 bg-slate-50 border border-slate-300 rounded-lg px-2.5 py-1.5">
            <Calendar className="w-3.5 h-3.5 text-amber-600" />
            <input
              type="date"
              value={selectedDate}
              onChange={(e) => setSelectedDate(e.target.value)}
              className="bg-transparent text-xs font-mono font-semibold text-slate-800 focus:outline-none"
            />
          </div>

          <div className="flex items-center gap-1.5 bg-slate-50 border border-slate-300 rounded-lg px-2.5 py-1.5">
            <Building2 className="w-3.5 h-3.5 text-indigo-600" />
            <select
              value={officeFilter}
              onChange={(e) => setOfficeFilter(e.target.value)}
              className="bg-transparent text-xs font-semibold text-slate-800 focus:outline-none cursor-pointer"
            >
              <option value="all">All Offices</option>
              {offices.map((off) => (
                <option key={off.id} value={off.id}>
                  {off.office_code ? `${off.office_code} — ${off.office_name}` : off.office_name}
                </option>
              ))}
            </select>
          </div>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'all' | OverrideStatus)}
            className="px-3 py-1.5 bg-slate-50 border border-slate-300 rounded-lg text-xs font-semibold text-slate-800 focus:outline-none cursor-pointer"
          >
            <option value="all">All Statuses</option>
            <option value="working">Present (Working)</option>
            <option value="on_break">On Break</option>
            <option value="on_official_work">Field Work</option>
            <option value="checked_out">Checked Out</option>
            <option value="on_leave">On Leave</option>
            <option value="absent">Absent</option>
          </select>
        </div>

        <div className="relative min-w-[220px] flex-1 sm:flex-initial">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            placeholder="Search employee name or code..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-9 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-300 rounded-lg focus:bg-white focus:outline-none focus:ring-2 focus:ring-amber-500"
          />
        </div>
      </div>

      {/* Employees & Sessions Table */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-bold uppercase tracking-wider text-[10px]">
                <th className="py-3 px-4">Employee</th>
                <th className="py-3 px-4">Office</th>
                <th className="py-3 px-4">Check-In</th>
                <th className="py-3 px-4">Check-Out</th>
                <th className="py-3 px-4">Break</th>
                <th className="py-3 px-4">Field Work</th>
                <th className="py-3 px-4 font-bold text-amber-900">Confirmed Working</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-slate-700">
              {employeeRows.length === 0 ? (
                <tr>
                  <td colSpan={9} className="text-center py-10 text-slate-400">
                    No employees found for this filter.
                  </td>
                </tr>
              ) : (
                paginatedRows.map(({ employee, session, currentStatus }) => {
                  const empOfficeId = (employee as any).emp_official_id || employee.office_id;
                  const off = offices.find((o) => o.id === empOfficeId);
                  return (
                    <tr key={employee.id} className="hover:bg-slate-50/80 transition">
                      <td className="py-3.5 px-4">
                        <div className="flex items-center gap-2.5">
                          <div className="w-8 h-8 rounded-full bg-amber-100 text-amber-800 font-bold flex items-center justify-center text-xs flex-shrink-0 overflow-hidden">
                            {(employee as any).emp_photo_url ? (
                              <img
                                src={(employee as any).emp_photo_url}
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
                              {employee.employee_code} &bull;{' '}
                              {(employee as any).emp_desig || employee.designation || 'Employee'}
                            </p>
                          </div>
                        </div>
                      </td>

                      <td className="py-3.5 px-4 text-slate-600 text-[11px]">
                        {off?.office_code
                          ? `${off.office_code} — ${off.office_name}`
                          : off?.office_name || 'Assigned Office'}
                      </td>

                      <td className="py-3.5 px-4 font-mono text-slate-700">
                        {session?.check_in_time
                          ? new Date(session.check_in_time).toLocaleTimeString([], {
                              hour: '2-digit',
                              minute: '2-digit',
                            })
                          : '--:--'}
                      </td>

                      <td className="py-3.5 px-4 font-mono text-slate-700">
                        {session?.check_out_time
                          ? new Date(session.check_out_time).toLocaleTimeString([], {
                              hour: '2-digit',
                              minute: '2-digit',
                            })
                          : '--:--'}
                      </td>

                      <td className="py-3.5 px-4 font-mono">
                        {session ? formatMins(session.actual_break_minutes) : '0m'}
                      </td>

                      <td className="py-3.5 px-4 font-mono text-blue-700">
                        {session ? formatMins(session.approved_official_work_minutes) : '0m'}
                      </td>

                      <td className="py-3.5 px-4 font-mono font-bold text-slate-900">
                        {session ? formatMins(session.confirmed_working_minutes) : '0m'}
                      </td>

                      <td className="py-3.5 px-4">{renderStatusBadge(currentStatus)}</td>

                      <td className="py-3.5 px-4 text-right">
                        <button
                          type="button"
                          onClick={() => openOverrideModal(employee, session, currentStatus)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-bold text-amber-800 bg-amber-50 hover:bg-amber-100 border border-amber-200 rounded-lg transition cursor-pointer"
                        >
                          <FileEdit className="w-3.5 h-3.5" />
                          <span>Override</span>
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
          totalItems={employeeRows.length}
          pageSize={PAGE_SIZE}
          currentPage={safePage}
          onPageChange={setCurrentPage}
          itemLabel="employees"
        />
      </div>

      {/* Comprehensive Override Modal */}
      {editingRecord && (
        <div className="fixed inset-0 z-50 !mt-0 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 max-w-2xl w-full max-h-[90vh] flex flex-col overflow-hidden animate-fade-in">
            <div className="px-6 py-4 bg-gradient-to-r from-amber-700 to-amber-900 text-white flex items-center justify-between flex-shrink-0">
              <div className="flex items-center gap-2.5">
                <FileEdit className="w-5 h-5 text-amber-200" />
                <div>
                  <h3 className="font-bold text-base">Super Admin Full Override</h3>
                  <p className="text-[11px] text-amber-200 font-mono">
                    {editingRecord.employee.full_name} ({editingRecord.employee.employee_code}) &bull;{' '}
                    {selectedDate}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setEditingRecord(null)}
                className="text-amber-200 hover:text-white p-1 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveOverride} className="p-6 space-y-4 text-xs overflow-y-auto">
              {formError && (
                <div className="p-2.5 bg-rose-50 border border-rose-200 text-rose-800 rounded-lg font-medium">
                  {formError}
                </div>
              )}

              <div>
                <label className="block text-slate-700 font-bold uppercase tracking-wider text-[10px] mb-1">
                  Attendance / Presence Status *
                </label>
                <select
                  value={overrideForm.status}
                  onChange={(e) =>
                    setOverrideForm({
                      ...overrideForm,
                      status: e.target.value as OverrideStatus,
                    })
                  }
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg text-xs font-bold text-slate-900 focus:bg-white focus:ring-2 focus:ring-amber-500 focus:outline-none cursor-pointer"
                >
                  <option value="working">Present (Working)</option>
                  <option value="on_break">On Break</option>
                  <option value="on_official_work">Field Work</option>
                  <option value="checked_out">Checked Out</option>
                  <option value="on_leave">On Leave</option>
                  <option value="absent">Absent</option>
                </select>
              </div>

              {overrideForm.status === 'on_leave' && (
                <div className="p-3.5 bg-purple-50/70 border border-purple-200 rounded-xl space-y-3">
                  <div>
                    <label className="block text-purple-900 font-bold uppercase tracking-wider text-[10px] mb-1">
                      Leave Type
                    </label>
                    <select
                      value={overrideForm.leave_type}
                      onChange={(e) =>
                        setOverrideForm({ ...overrideForm, leave_type: e.target.value })
                      }
                      className="w-full px-3 py-2 bg-white border border-purple-200 rounded-lg text-xs font-semibold focus:ring-2 focus:ring-purple-500 focus:outline-none"
                    >
                      <option value="casual">Casual Leave</option>
                      <option value="earned">Earned Leave</option>
                      <option value="medical">Medical Leave</option>
                      <option value="official">Special / Official Leave</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-purple-900 font-bold uppercase tracking-wider text-[10px] mb-1">
                      Leave Reason *
                    </label>
                    <input
                      type="text"
                      value={overrideForm.leave_reason}
                      onChange={(e) =>
                        setOverrideForm({ ...overrideForm, leave_reason: e.target.value })
                      }
                      placeholder="e.g. Approved medical / personal leave by Super Admin"
                      className="w-full px-3 py-2 bg-white border border-purple-200 rounded-lg text-xs focus:ring-2 focus:ring-purple-500 focus:outline-none"
                    />
                  </div>
                </div>
              )}

              {overrideForm.status === 'absent' && (
                <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-rose-900 text-[11px]">
                  Setting status to <strong>Absent</strong> will clear check-in, check-out, break, field work, and working minutes for {selectedDate}.
                </div>
              )}

              {!isNonWorkingStatus && (
                <>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-slate-700 font-bold uppercase tracking-wider text-[10px] mb-1">
                        Check-In Time
                      </label>
                      <input
                        type="datetime-local"
                        value={overrideForm.check_in_time}
                        onChange={(e) =>
                          setOverrideForm({ ...overrideForm, check_in_time: e.target.value })
                        }
                        className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg font-mono focus:bg-white focus:ring-2 focus:ring-amber-500 focus:outline-none"
                      />
                    </div>

                    <div>
                      <div className="flex items-center justify-between mb-1">
                        <label className="block text-slate-700 font-bold uppercase tracking-wider text-[10px]">
                          Check-Out Time
                        </label>
                        {overrideForm.check_out_time && (
                          <button
                            type="button"
                            onClick={() =>
                              setOverrideForm({ ...overrideForm, check_out_time: '' })
                            }
                            className="text-[10px] font-semibold text-rose-600 hover:underline cursor-pointer"
                          >
                            Clear
                          </button>
                        )}
                      </div>
                      <input
                        type="datetime-local"
                        value={overrideForm.check_out_time}
                        onChange={(e) =>
                          setOverrideForm({ ...overrideForm, check_out_time: e.target.value })
                        }
                        className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg font-mono focus:bg-white focus:ring-2 focus:ring-amber-500 focus:outline-none"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    <div>
                      <label className="block text-slate-700 font-bold uppercase tracking-wider text-[10px] mb-1">
                        Office Work (Mins)
                      </label>
                      <input
                        type="number"
                        min="0"
                        value={overrideForm.office_working_minutes}
                        onChange={(e) =>
                          setOverrideForm({
                            ...overrideForm,
                            office_working_minutes: parseInt(e.target.value, 10) || 0,
                          })
                        }
                        className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg font-mono font-bold focus:bg-white focus:ring-2 focus:ring-amber-500 focus:outline-none"
                      />
                    </div>

                    <div>
                      <label className="block text-slate-700 font-bold uppercase tracking-wider text-[10px] mb-1">
                        Field Work (Mins)
                      </label>
                      <input
                        type="number"
                        min="0"
                        value={overrideForm.approved_official_work_minutes}
                        onChange={(e) =>
                          setOverrideForm({
                            ...overrideForm,
                            approved_official_work_minutes: parseInt(e.target.value, 10) || 0,
                          })
                        }
                        className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg font-mono font-bold text-blue-700 focus:bg-white focus:ring-2 focus:ring-amber-500 focus:outline-none"
                      />
                    </div>

                    <div>
                      <label className="block text-slate-700 font-bold uppercase tracking-wider text-[10px] mb-1">
                        Break Time (Mins)
                      </label>
                      <input
                        type="number"
                        min="0"
                        value={overrideForm.actual_break_minutes}
                        onChange={(e) =>
                          setOverrideForm({
                            ...overrideForm,
                            actual_break_minutes: parseInt(e.target.value, 10) || 0,
                          })
                        }
                        className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg font-mono font-bold text-amber-700 focus:bg-white focus:ring-2 focus:ring-amber-500 focus:outline-none"
                      />
                    </div>

                    <div>
                      <div className="flex items-center justify-between mb-1">
                        <label className="block text-slate-700 font-bold uppercase tracking-wider text-[10px]">
                          Confirmed (Mins)
                        </label>
                        <button
                          type="button"
                          onClick={handleAutoCalcConfirmed}
                          className="text-[10px] font-bold text-amber-700 hover:underline cursor-pointer"
                          title="Office Work + Field Work"
                        >
                          Auto
                        </button>
                      </div>
                      <input
                        type="number"
                        min="0"
                        value={overrideForm.confirmed_working_minutes}
                        onChange={(e) =>
                          setOverrideForm({
                            ...overrideForm,
                            confirmed_working_minutes: parseInt(e.target.value, 10) || 0,
                          })
                        }
                        className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg font-mono font-bold text-emerald-700 focus:bg-white focus:ring-2 focus:ring-amber-500 focus:outline-none"
                      />
                    </div>
                  </div>
                </>
              )}

              <div>
                <label className="block text-slate-800 font-bold uppercase tracking-wider text-[10px] mb-1">
                  Required Audit Justification Remark *
                </label>
                <textarea
                  rows={3}
                  required
                  value={overrideForm.admin_remarks}
                  onChange={(e) =>
                    setOverrideForm({ ...overrideForm, admin_remarks: e.target.value })
                  }
                  placeholder="State the official basis for overriding this attendance record..."
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg text-xs text-slate-900 focus:bg-white focus:ring-2 focus:ring-amber-500 focus:outline-none"
                />
              </div>

              <div className="pt-3 border-t border-slate-100 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setEditingRecord(null)}
                  className="px-4 py-2 rounded-lg text-xs font-semibold text-slate-600 hover:bg-slate-100 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSaving}
                  className="px-4 py-2 rounded-lg text-xs font-bold bg-amber-600 hover:bg-amber-700 text-white shadow-sm disabled:opacity-60 cursor-pointer"
                >
                  {isSaving ? 'Applying...' : 'Apply Override'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
