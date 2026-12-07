import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { useApp } from '../../context/AppContext';
import { attendanceApi } from '../../services/apiClient';
import { OvertimeQueueItem, AttendanceCalendarDay } from '../../types';
import { appAlert } from '../common/AppDialog';
import { PaginationBar } from '../common/PaginationBar';
import { computeLateAndEarlyMinutes, formatTimeDisplay } from '../../utils/attendanceTime';
import {
  Clock,
  CheckCircle2,
  XCircle,
  Search,
  Calendar,
  Building2,
  AlertCircle,
  X,
  RefreshCw,
  Eye,
  Coffee,
  Briefcase,
  LogIn,
} from 'lucide-react';

export const OvertimeApprovalDesk: React.FC = () => {
  const { currentUser, employees, offices, selectedOfficeId } = useApp();

  const [items, setItems] = useState<OvertimeQueueItem[]>([]);
  const [statusFilter, setStatusFilter] = useState<'all' | 'pending' | 'approved' | 'rejected'>('all');
  const [searchTerm, setSearchTerm] = useState('');
  const [loading, setLoading] = useState(false);
  const [processingId, setProcessingId] = useState<string | null>(null);

  const [rejectingItem, setRejectingItem] = useState<OvertimeQueueItem | null>(null);
  const [rejectionReason, setRejectionReason] = useState('');
  const [rejectionError, setRejectionError] = useState<string | null>(null);

  const [viewingItem, setViewingItem] = useState<OvertimeQueueItem | null>(null);
  const [viewingDay, setViewingDay] = useState<AttendanceCalendarDay | null>(null);
  const [loadingDay, setLoadingDay] = useState(false);

  const openDetailModal = async (item: OvertimeQueueItem) => {
    setViewingItem(item);
    setViewingDay(null);
    setLoadingDay(true);
    try {
      const res = await attendanceApi.getCalendar(
        item.emp_id,
        item.attendance_date,
        item.attendance_date
      );
      if (!res.error && Array.isArray(res.data?.days) && res.data.days.length > 0) {
        setViewingDay(res.data.days[0]);
      }
    } finally {
      setLoadingDay(false);
    }
  };

  const fetchQueue = useCallback(async () => {
    setLoading(true);
    try {
      const res = await attendanceApi.getOvertimeQueue({
        office_id: selectedOfficeId,
        status: 'all',
      });
      if (res.error) {
        appAlert(`Failed to load overtime queue: ${res.error}`, 'Error');
        return;
      }
      const list = Array.isArray(res.data?.overtime) ? res.data.overtime : [];
      setItems(list);
    } finally {
      setLoading(false);
    }
  }, [selectedOfficeId]);

  useEffect(() => {
    fetchQueue();
  }, [fetchQueue]);

  const overtimeStats = useMemo(() => {
    const total = items.length;
    const pending = items.filter((i) => i.overtime_status === 'pending').length;
    const approvedItems = items.filter((i) => i.overtime_status === 'approved');
    const approved = approvedItems.length;
    const approvedMinutes = approvedItems.reduce(
      (sum, i) => sum + (Number(i.overtime_duration) || 0),
      0
    );
    return { total, pending, approved, approvedMinutes };
  }, [items]);

  const displayItems = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return items.filter((item) => {
      if (statusFilter !== 'all' && item.overtime_status !== statusFilter) return false;
      if (q) {
        const emp = employees.find((e) => e.id === item.emp_id);
        const off = offices.find((o) => o.id === item.office_id);
        const matches =
          (emp?.full_name || '').toLowerCase().includes(q) ||
          (emp?.employee_code || '').toLowerCase().includes(q) ||
          (off?.office_name || '').toLowerCase().includes(q) ||
          (item.overtime_type || '').toLowerCase().includes(q) ||
          (item.overtime_reason || '').toLowerCase().includes(q) ||
          (item.attendance_date || '').includes(q);
        if (!matches) return false;
      }
      return true;
    }).sort((a, b) => {
      const dateDiff = (b.attendance_date || '').localeCompare(a.attendance_date || '');
      if (dateDiff !== 0) return dateDiff;
      const tA = new Date(a.created_at || a.overtime_start_time || 0).getTime();
      const tB = new Date(b.created_at || b.overtime_start_time || 0).getTime();
      return (isNaN(tB) ? 0 : tB) - (isNaN(tA) ? 0 : tA);
    });
  }, [items, employees, offices, searchTerm, statusFilter]);

  const PAGE_SIZE = 10;
  const [currentPage, setCurrentPage] = useState(1);
  useEffect(() => {
    setCurrentPage(1);
  }, [searchTerm, statusFilter, selectedOfficeId]);
  const safePage = Math.min(currentPage, Math.max(1, Math.ceil(displayItems.length / PAGE_SIZE)));
  const paginatedItems = displayItems.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  const handleApprove = async (item: OvertimeQueueItem) => {
    setProcessingId(item.overtime_id);
    try {
      const res = await attendanceApi.reviewOvertime(item.overtime_id, 'approved');
      if (res.error) {
        appAlert(`Failed to approve overtime: ${res.error}`, 'Error');
        return;
      }
      await fetchQueue();
    } finally {
      setProcessingId(null);
    }
  };

  const openRejectModal = (item: OvertimeQueueItem) => {
    setRejectingItem(item);
    setRejectionReason('');
    setRejectionError(null);
  };

  const handleConfirmReject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rejectingItem) return;
    if (!rejectionReason.trim()) {
      setRejectionError('Rejection reason is required.');
      return;
    }
    setProcessingId(rejectingItem.overtime_id);
    try {
      const res = await attendanceApi.reviewOvertime(
        rejectingItem.overtime_id,
        'rejected',
        rejectionReason.trim()
      );
      if (res.error) {
        appAlert(`Failed to reject overtime: ${res.error}`, 'Error');
        return;
      }
      setRejectingItem(null);
      setRejectionReason('');
      setRejectionError(null);
      await fetchQueue();
    } finally {
      setProcessingId(null);
    }
  };

  const formatTime = (iso?: string | null) => formatTimeDisplay(iso, '—');

  const formatMins = (mins: number) => {
    const hrs = Math.floor(mins / 60);
    const rem = mins % 60;
    return hrs > 0 ? `${hrs}h ${rem}m` : `${rem}m`;
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-xl sm:text-2xl font-extrabold text-slate-900 tracking-tight">
            Overtime Queue &amp; Approvals
          </h2>
          <p className="text-xs sm:text-sm text-slate-500">
            Review pending overtime and audit all approved or rejected overtime records across offices.
          </p>
        </div>

        <button
          type="button"
          onClick={fetchQueue}
          disabled={loading}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 font-bold text-xs rounded-xl shadow-xs transition cursor-pointer disabled:opacity-60 self-start sm:self-auto"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Refresh Queue</span>
        </button>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4">
        <div className="bg-white rounded-2xl border border-slate-200/80 p-4 shadow-xs flex items-center gap-3">
          <div className="p-2.5 rounded-xl bg-indigo-50 text-indigo-600 flex-shrink-0">
            <Clock className="w-5 h-5" />
          </div>
          <div>
            <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
              Total Overtime
            </p>
            <p className="text-xl font-extrabold text-slate-900 font-mono">
              {overtimeStats.total}
            </p>
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200/80 p-4 shadow-xs flex items-center gap-3">
          <div className="p-2.5 rounded-xl bg-amber-50 text-amber-600 flex-shrink-0">
            <AlertCircle className="w-5 h-5" />
          </div>
          <div>
            <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
              Pending Review
            </p>
            <p className="text-xl font-extrabold text-amber-700 font-mono">
              {overtimeStats.pending}
            </p>
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200/80 p-4 shadow-xs flex items-center gap-3">
          <div className="p-2.5 rounded-xl bg-emerald-50 text-emerald-600 flex-shrink-0">
            <CheckCircle2 className="w-5 h-5" />
          </div>
          <div>
            <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
              Approved Overtime
            </p>
            <div className="flex items-baseline gap-2">
              <p className="text-xl font-extrabold text-emerald-700 font-mono">
                {overtimeStats.approved}
              </p>
              <span className="text-[11px] font-mono font-bold text-emerald-600">
                ({formatMins(overtimeStats.approvedMinutes)})
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Table Card */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden">
        {/* Controls */}
        <div className="p-4 sm:p-5 border-b border-slate-100 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="font-bold text-slate-900 text-sm sm:text-base">
              Overtime Records ({displayItems.length}
              {displayItems.length !== items.length ? ` of ${items.length}` : ''})
            </h3>
            <span className="text-xs text-slate-500">10 per page</span>
          </div>

          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="relative min-w-[240px] flex-1 max-w-md">
              <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                placeholder="Search employee, code, office, reason, or date..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full pl-9 pr-8 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-600 focus:bg-white transition"
              />
              {searchTerm && (
                <button
                  type="button"
                  onClick={() => setSearchTerm('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-1.5">
                <span className="text-xs text-slate-500 font-medium">Status:</span>
                {(['all', 'pending', 'approved', 'rejected'] as const).map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setStatusFilter(st)}
                    className={`px-3 py-1 text-xs font-semibold rounded-lg capitalize transition cursor-pointer ${
                      statusFilter === st
                        ? 'bg-navy-900 text-white'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                    }`}
                  >
                    {st}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* Table */}
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-bold uppercase tracking-wider text-[10px]">
                <th className="py-3 px-4">Employee</th>
                <th className="py-3 px-4">Date &amp; Overtime</th>
                <th className="py-3 px-4">Reason / Notes</th>
                <th className="py-3 px-4">Office</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-slate-700">
              {displayItems.length === 0 ? (
                <tr>
                  <td colSpan={6} className="text-center py-10 text-slate-400">
                    {items.length === 0
                      ? 'No overtime records found.'
                      : 'No matching overtime records for the selected filters.'}
                  </td>
                </tr>
              ) : (
                paginatedItems.map((item) => {
                  const emp = employees.find((e) => e.id === item.emp_id);
                  const off = offices.find((o) => o.id === item.office_id);
                  const isBusy = processingId === item.overtime_id;
                  const photoUrl = (emp as any)?.emp_photo_url || (emp as any)?.photo_url;

                  return (
                    <tr
                      key={item.overtime_id}
                      onClick={() => openDetailModal(item)}
                      className="hover:bg-slate-50/80 transition cursor-pointer"
                    >
                      {/* Employee */}
                      <td className="py-3.5 px-4">
                        <div className="flex items-center gap-3">
                          <div className="w-8 h-8 rounded-full bg-indigo-100 text-indigo-700 font-bold flex items-center justify-center flex-shrink-0 text-xs overflow-hidden">
                            {photoUrl ? (
                              <img
                                src={photoUrl}
                                alt={emp?.full_name || 'Employee'}
                                className="w-full h-full object-cover"
                              />
                            ) : (
                              (emp?.full_name || 'E').charAt(0)
                            )}
                          </div>
                          <div>
                            <p className="font-bold text-slate-900 text-xs">
                              {emp?.full_name || 'Employee'}
                            </p>
                            <p className="text-[10px] text-slate-500 font-mono">
                              {emp?.employee_code || '—'}
                            </p>
                          </div>
                        </div>
                      </td>

                      {/* Date & Overtime */}
                      <td className="py-3.5 px-4 space-y-1">
                        <div className="flex items-center gap-1.5 font-mono font-bold text-slate-900">
                          <Calendar className="w-3 h-3 text-slate-400" />
                          <span>{item.attendance_date}</span>
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-slate-600 font-mono">
                          <span>
                            {formatTime(item.overtime_start_time)} – {formatTime(item.overtime_end_time)}
                          </span>
                          <span className="px-1.5 py-0.5 rounded bg-indigo-50 text-indigo-700 font-bold">
                            {formatMins(Number(item.overtime_duration) || 0)}
                          </span>
                          <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 text-[10px] uppercase font-sans font-bold">
                            Overtime
                          </span>
                        </div>
                      </td>

                      {/* Reason / Notes */}
                      <td className="py-3.5 px-4 max-w-xs space-y-1">
                        {item.overtime_reason ? (
                          <p className="text-slate-700 text-[11px] line-clamp-2" title={item.overtime_reason}>
                            {item.overtime_reason}
                          </p>
                        ) : (
                          <span className="text-slate-400 text-[11px]">—</span>
                        )}
                        {item.office_visit_start_reason && (
                          <p className="text-[10px] text-blue-700 truncate" title={item.office_visit_start_reason}>
                            <strong>Visit Start:</strong> {item.office_visit_start_reason}
                          </p>
                        )}
                        {item.office_visit_end_reason && (
                          <p className="text-[10px] text-blue-700 truncate" title={item.office_visit_end_reason}>
                            <strong>Visit End:</strong> {item.office_visit_end_reason}
                          </p>
                        )}
                        {item.rejection_reason && (
                          <p className="text-[10px] text-rose-700 font-medium truncate" title={item.rejection_reason}>
                            <strong>Rejected:</strong> {item.rejection_reason}
                          </p>
                        )}
                      </td>

                      {/* Office */}
                      <td className="py-3.5 px-4">
                        <div className="flex items-center gap-1 text-[11px] text-slate-700">
                          <Building2 className="w-3.5 h-3.5 text-indigo-600 flex-shrink-0" />
                          <span className="truncate max-w-[160px]">
                            {off?.office_name || 'Assigned Office'}
                          </span>
                        </div>
                      </td>

                      {/* Status */}
                      <td className="py-3.5 px-4">
                        <span
                          className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                            item.overtime_status === 'approved'
                              ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                              : item.overtime_status === 'rejected'
                              ? 'bg-rose-50 text-rose-700 border border-rose-200'
                              : 'bg-amber-50 text-amber-700 border border-amber-200'
                          }`}
                        >
                          {item.overtime_status}
                        </span>
                        {item.approved_at && item.overtime_status === 'approved' && (
                          <span className="block text-[10px] text-slate-400 font-mono mt-0.5">
                            {new Date(item.approved_at).toLocaleDateString()}
                          </span>
                        )}
                      </td>

                      {/* Actions */}
                      <td className="py-3.5 px-4 text-right" onClick={(e) => e.stopPropagation()}>
                        <div className="inline-flex items-center justify-end gap-1.5 flex-wrap">
                          <button
                            type="button"
                            onClick={() => openDetailModal(item)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-slate-700 bg-slate-100 hover:bg-blue-50 hover:text-blue-700 rounded-lg text-[11px] font-semibold transition cursor-pointer"
                            title="View Full Overtime & Attendance Details"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            <span>View</span>
                          </button>

                          {item.overtime_status === 'pending' &&
                            (currentUser?.id === item.emp_id ? (
                              <span className="px-2 py-1 rounded-lg text-[10px] font-bold bg-slate-100 text-slate-600 border border-slate-200">
                                Self review blocked
                              </span>
                            ) : (
                              <>
                                <button
                                  type="button"
                                  onClick={() => handleApprove(item)}
                                  disabled={isBusy}
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold rounded-lg transition cursor-pointer disabled:opacity-60"
                                >
                                  <CheckCircle2 className="w-3.5 h-3.5" />
                                  <span>Approve</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => openRejectModal(item)}
                                  disabled={isBusy}
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-[11px] font-bold rounded-lg transition cursor-pointer disabled:opacity-60"
                                >
                                  <XCircle className="w-3.5 h-3.5" />
                                  <span>Reject</span>
                                </button>
                              </>
                            ))}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        <PaginationBar
          totalItems={displayItems.length}
          pageSize={PAGE_SIZE}
          currentPage={safePage}
          onPageChange={setCurrentPage}
          itemLabel="overtime records"
        />
      </div>

      {/* View Full Overtime & Attendance Details Modal */}
      {viewingItem && (() => {
        const emp = employees.find((e) => e.id === viewingItem.emp_id);
        const off = offices.find((o) => o.id === viewingItem.office_id);
        const photoUrl = (emp as any)?.emp_photo_url || (emp as any)?.photo_url;
        const dayAny = viewingDay as any;
        const officeStartRaw = dayAny?.schedule_start_at || off?.office_start_time || off?.shift_start_time;
        const officeEndRaw = dayAny?.schedule_end_at || off?.office_end_time || off?.shift_end_time;
        const officeStartDisplay = formatTime(officeStartRaw);
        const officeEndDisplay = formatTime(officeEndRaw);
        const schedBreakStart = formatTime(dayAny?.schedule_break_start_at || off?.break_start_time);
        const schedBreakEnd = formatTime(dayAny?.schedule_break_end_at || off?.break_end_time);
        const { lateMins, earlyMins } = computeLateAndEarlyMinutes({
          shiftStart: officeStartRaw,
          shiftEnd: officeEndRaw,
          checkIn: viewingDay?.check_in_at,
          checkOut: viewingDay?.check_out_at,
          backendLate: viewingDay?.late_duration,
          backendEarly: viewingDay?.early_exit_duration,
        });

        return (
          <div
            className="fixed inset-0 z-50 !mt-0 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs"
            onClick={() => setViewingItem(null)}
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
                        alt={emp?.full_name || 'Employee'}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      (emp?.full_name || 'E').charAt(0)
                    )}
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h3 className="font-bold text-base truncate">
                        {emp?.full_name || 'Employee'}
                      </h3>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                          viewingItem.overtime_status === 'approved'
                            ? 'bg-emerald-500/20 text-emerald-200 border border-emerald-400/40'
                            : viewingItem.overtime_status === 'rejected'
                            ? 'bg-rose-500/20 text-rose-200 border border-rose-400/40'
                            : 'bg-amber-500/20 text-amber-200 border border-amber-400/40'
                        }`}
                      >
                        {viewingItem.overtime_status}
                      </span>
                    </div>
                    <p className="text-[11px] text-indigo-200 font-mono truncate">
                      {emp?.employee_code || '—'} &bull; {off?.office_name || 'Assigned Office'} &bull;{' '}
                      {viewingItem.attendance_date}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setViewingItem(null)}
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
                      Overtime Window ({viewingItem.overtime_type})
                    </span>
                    <span className="font-mono font-bold text-indigo-700">
                      {formatTime(viewingItem.overtime_start_time)} – {formatTime(viewingItem.overtime_end_time)} (
                      {formatMins(Number(viewingItem.overtime_duration) || 0)})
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
                              {formatTime(viewingDay?.check_in_at)}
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
                              {formatTime(viewingDay?.check_out_at)}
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
                            {formatMins(Number(viewingDay?.break_duration ?? 0))} / 60m
                          </span>
                        </div>
                        <div className="grid grid-cols-2 gap-2.5">
                          <div className="bg-white/90 rounded-lg border border-amber-100 px-3 py-2">
                            <span className="text-slate-400 block text-[10px] uppercase font-bold">
                              Break Start
                            </span>
                            <span className="font-bold text-amber-800 font-mono text-xs sm:text-sm whitespace-nowrap">
                              {formatTime(viewingDay?.break_start_at)}
                            </span>
                          </div>
                          <div className="bg-white/90 rounded-lg border border-amber-100 px-3 py-2">
                            <span className="text-slate-400 block text-[10px] uppercase font-bold">
                              Break End
                            </span>
                            <span className="font-bold text-amber-800 font-mono text-xs sm:text-sm whitespace-nowrap">
                              {formatTime(viewingDay?.break_end_at)}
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
                            {formatMins(Number(viewingDay?.office_visit_duration ?? 0))}
                          </span>
                        </div>
                        <div className="grid grid-cols-2 gap-2.5">
                          <div className="bg-white/90 rounded-lg border border-blue-100 px-3 py-2">
                            <span className="text-slate-400 block text-[10px] uppercase font-bold">
                              Start Time
                            </span>
                            <span className="font-bold text-blue-700 font-mono text-xs sm:text-sm whitespace-nowrap">
                              {formatTime(viewingDay?.office_visit_start_at)}
                            </span>
                          </div>
                          <div className="bg-white/90 rounded-lg border border-blue-100 px-3 py-2">
                            <span className="text-slate-400 block text-[10px] uppercase font-bold">
                              End Time
                            </span>
                            <span className="font-bold text-blue-700 font-mono text-xs sm:text-sm whitespace-nowrap">
                              {formatTime(viewingDay?.office_visit_end_at)}
                            </span>
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* Work Duration & Late/Early Exit Stats */}
                    {viewingDay && (
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                        <div className="p-3 rounded-xl border border-slate-200 bg-slate-50/70">
                          <span className="text-[10px] font-bold uppercase text-slate-400 block">
                            Regular Work
                          </span>
                          <span className="font-mono font-extrabold text-sm text-slate-900">
                            {formatMins(Number(viewingDay.regular_work_duration ?? 0))}
                          </span>
                        </div>
                        <div className="p-3 rounded-xl border border-indigo-200/70 bg-indigo-50/50">
                          <span className="text-[10px] font-bold uppercase text-indigo-700 block">
                            Overtime Credited
                          </span>
                          <span className="font-mono font-extrabold text-sm text-indigo-900">
                            {formatMins(
                              Number(
                                (viewingDay as any)?.approved_overtime_minutes ??
                                  (viewingItem.overtime_status === 'approved'
                                    ? viewingItem.overtime_duration
                                    : 0) ??
                                  0
                              )
                            )}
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
                    )}
                  </>
                )}

                {/* Reasons & Review Decision Card */}
                <div className="p-4 rounded-xl bg-slate-50 border border-slate-200/80 space-y-2">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 block">
                    Overtime &amp; Visit Reasons
                  </span>
                  <p className="text-slate-800">
                    <strong>Overtime Reason:</strong>{' '}
                    {viewingItem.overtime_reason || viewingDay?.check_in_overtime_reason || '—'}
                  </p>
                  {(viewingItem.office_visit_start_reason || viewingDay?.office_visit_start_reason) && (
                    <p className="text-blue-800">
                      <strong>Field Work Start Reason:</strong>{' '}
                      {viewingItem.office_visit_start_reason || viewingDay?.office_visit_start_reason}
                    </p>
                  )}
                  {(viewingItem.office_visit_end_reason || viewingDay?.office_visit_end_reason) && (
                    <p className="text-blue-800">
                      <strong>Field Work End Reason:</strong>{' '}
                      {viewingItem.office_visit_end_reason || viewingDay?.office_visit_end_reason}
                    </p>
                  )}
                  {viewingItem.rejection_reason && (
                    <p className="text-rose-700">
                      <strong>Rejection Reason:</strong> {viewingItem.rejection_reason}
                    </p>
                  )}
                  {viewingItem.approved_at && viewingItem.overtime_status === 'approved' && (
                    <p className="text-emerald-700">
                      <strong>Approved On:</strong>{' '}
                      {new Date(viewingItem.approved_at).toLocaleString()}
                    </p>
                  )}
                </div>
              </div>

              {/* Footer */}
              <div className="px-6 py-3.5 bg-slate-50 border-t border-slate-100 flex items-center justify-end gap-2 flex-shrink-0">
                {viewingItem.overtime_status === 'pending' &&
                  currentUser?.id !== viewingItem.emp_id && (
                    <>
                      <button
                        type="button"
                        onClick={async () => {
                          const target = viewingItem;
                          await handleApprove(target);
                          setViewingItem(null);
                        }}
                        disabled={processingId === viewingItem.overtime_id}
                        className="inline-flex items-center gap-1.5 px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-xl cursor-pointer disabled:opacity-60"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>Approve</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          const target = viewingItem;
                          setViewingItem(null);
                          openRejectModal(target);
                        }}
                        disabled={processingId === viewingItem.overtime_id}
                        className="inline-flex items-center gap-1.5 px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold rounded-xl cursor-pointer disabled:opacity-60"
                      >
                        <XCircle className="w-3.5 h-3.5" />
                        <span>Reject</span>
                      </button>
                    </>
                  )}
                <button
                  type="button"
                  onClick={() => setViewingItem(null)}
                  className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 border border-slate-300 hover:bg-slate-100 cursor-pointer"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Reject Reason Modal */}
      {rejectingItem && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 max-w-md w-full shadow-2xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
              <h3 className="text-sm font-extrabold text-slate-900">Reject Overtime Request</h3>
              <button
                onClick={() => setRejectingItem(null)}
                className="text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleConfirmReject} className="p-5 space-y-4">
              <p className="text-xs text-slate-600">
                Provide a reason for rejecting{' '}
                <strong>{rejectingItem.overtime_duration} mins</strong> of overtime on{' '}
                <strong className="font-mono">{rejectingItem.attendance_date}</strong>.
              </p>
              <div>
                <label className="block text-[11px] font-bold uppercase text-slate-600 mb-1">
                  Rejection Reason *
                </label>
                <textarea
                  rows={3}
                  value={rejectionReason}
                  onChange={(e) => {
                    setRejectionReason(e.target.value);
                    if (rejectionError) setRejectionError(null);
                  }}
                  placeholder="e.g., Pre-approval not obtained"
                  className="w-full px-3 py-2 border border-slate-300 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-rose-500"
                />
                {rejectionError && (
                  <p className="text-[11px] text-rose-600 font-semibold mt-1">{rejectionError}</p>
                )}
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setRejectingItem(null)}
                  className="px-4 py-2 text-xs font-bold text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-xl cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={processingId === rejectingItem.overtime_id}
                  className="px-4 py-2 text-xs font-bold text-white bg-rose-600 hover:bg-rose-700 rounded-xl cursor-pointer disabled:opacity-60"
                >
                  Confirm Reject
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
