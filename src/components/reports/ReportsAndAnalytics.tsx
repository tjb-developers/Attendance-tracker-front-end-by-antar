import React, { useState, useMemo, useEffect } from 'react';
import { useApp } from '../../context/AppContext';
import { reportsApi } from '../../services/apiClient';
import { PaginationBar } from '../common/PaginationBar';
import { EmployeeAttendanceCalendarModal } from '../employees/EmployeeAttendanceCalendarModal';
import {
  BarChart3,
  Download,
  Calendar,
  Filter,
  Search,
  FileSpreadsheet,
  FileText,
  Clock,
  TrendingUp,
  AlertCircle,
  CheckCircle2,
} from 'lucide-react';
import * as XLSX from 'xlsx';
import { Employee } from '../../types';

const getDateRangeForTimeframe = (tf: 'week' | 'month' | 'year') => {
  const now = new Date();
  const to = now.toLocaleDateString('en-CA');
  const start = new Date(now);
  if (tf === 'week') {
    const day = start.getDay();
    const diff = day === 0 ? 6 : day - 1; // Monday start
    start.setDate(start.getDate() - diff);
  } else if (tf === 'month') {
    start.setDate(1);
  } else {
    start.setMonth(0, 1);
  }
  return { from: start.toLocaleDateString('en-CA'), to };
};

export const ReportsAndAnalytics: React.FC = () => {
  const { filteredEmployees, filteredSessions, offices, selectedOfficeId } = useApp();

  const [timeframe, setTimeframe] = useState<'week' | 'month' | 'year'>('month');
  const [searchTerm, setSearchTerm] = useState<string>('');
  const [backendReportRows, setBackendReportRows] = useState<any[] | null>(null);
  const [backendSummary, setBackendSummary] = useState<any | null>(null);
  const [loadingReport, setLoadingReport] = useState(false);
  const [calendarEmployee, setCalendarEmployee] = useState<Employee | null>(null);

  useEffect(() => {
    let cancelled = false;
    const { from, to } = getDateRangeForTimeframe(timeframe);
    setLoadingReport(true);
    reportsApi
      .getAttendance({
        office_id: selectedOfficeId,
        timeframe,
        from,
        to,
      })
      .then((res) => {
        if (cancelled) return;
        if (!res.error && res.data) {
          const rows = Array.isArray(res.data.employees)
            ? res.data.employees
            : Array.isArray(res.data.reports)
              ? res.data.reports
              : null;
          setBackendReportRows(rows);
          setBackendSummary(res.data.summary || null);
        } else {
          setBackendReportRows(null);
          setBackendSummary(null);
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingReport(false);
      });
    return () => {
      cancelled = true;
    };
  }, [selectedOfficeId, timeframe]);

  // Daily target hours standard: 7 hours 30 mins = 450 minutes (10:00 AM to 05:30 PM minus 60m break = 390m or 450m shift)
  const STANDARD_DAILY_WORKING_MINS = 390;

  // Aggregate metrics per employee
  const employeeReportData = useMemo(() => {
    const baseRows = backendReportRows
      ? backendReportRows.map((r: any) => {
          const empId = r.employee_id || r.emp_id;
          const matchedEmp =
            filteredEmployees.find((e) => e.id === empId) ||
            ({
              id: empId,
              employee_code: r.employee_code || '',
              full_name: r.full_name || 'Employee',
              designation: r.designation || '',
              email: '',
              mobile_number: '',
              office_id: r.office_id || '',
              created_at: '',
              emp_DOJ:
                r.emp_DOJ ||
                r.emp_doj ||
                r.date_of_joining ||
                r.doj ||
                r.joining_date ||
                null,
            } as Employee);

          return {
            employee: matchedEmp,
            totalWorkingDays: Number(r.total_working_days ?? r.scheduled_working_days ?? 0),
            daysPresent: Number(r.days_present ?? 0),
            daysAbsent: Number(r.days_absent ?? 0),
            totalWorkingMins: Number(r.total_working_minutes ?? r.office_working_minutes ?? 0),
            totalBreakMins: Number(r.total_break_minutes ?? 0),
            approvedDutyMins: Number(r.approved_official_work_minutes ?? 0),
            overtimeMins: Number(r.approved_overtime_minutes ?? 0),
            deficitMins: Number(r.deficit_minutes ?? 0),
          };
        })
      : filteredEmployees.map((emp) => {
          const dojRaw = (emp as any).emp_DOJ || (emp as any).date_of_joining;
          const dojIso = typeof dojRaw === 'string' && dojRaw.trim() ? dojRaw.trim().slice(0, 10) : null;
          const empSessions = filteredSessions.filter((s) => {
            if (s.employee_id !== emp.id) return false;
            if (dojIso && s.attendance_date && s.attendance_date.slice(0, 10) < dojIso) return false;
            return true;
          });
          const daysPresent = empSessions.filter(
            (s) =>
              s.active_status !== 'not_checked_in' &&
              s.active_status !== 'incomplete' &&
              s.active_status !== 'absent'
          ).length;
          // Do not fabricate Absent client-side; count only sessions explicitly marked absent by backend
          const daysAbsent = empSessions.filter((s) => s.active_status === 'absent').length;
          const totalWorkingMins = empSessions.reduce(
            (acc, s) => acc + s.confirmed_working_minutes,
            0
          );
          const totalBreakMins = empSessions.reduce((acc, s) => acc + s.actual_break_minutes, 0);
          const approvedDutyMins = empSessions.reduce(
            (acc, s) => acc + s.approved_official_work_minutes,
            0
          );
          const baseWorkingDays =
            timeframe === 'week' ? 5 : timeframe === 'month' ? 22 : 250;
          let totalWorkingDaysInPeriod = baseWorkingDays;
          if (dojIso) {
            const { from, to } = getDateRangeForTimeframe(timeframe);
            if (dojIso > to) {
              totalWorkingDaysInPeriod = 0;
            } else if (dojIso > from) {
              const startMs = new Date(`${dojIso}T00:00:00`).getTime();
              const endMs = new Date(`${to}T00:00:00`).getTime();
              const fromMs = new Date(`${from}T00:00:00`).getTime();
              const fullSpan = Math.max(1, Math.round((endMs - fromMs) / 86400000) + 1);
              const joinedSpan = Math.max(1, Math.round((endMs - startMs) / 86400000) + 1);
              totalWorkingDaysInPeriod = Math.max(
                daysPresent + daysAbsent,
                Math.round((baseWorkingDays * joinedSpan) / fullSpan)
              );
            }
          }
          const expectedWorkingMins = daysPresent * STANDARD_DAILY_WORKING_MINS;
          let overtimeMins = 0;
          let deficitMins = 0;
          if (totalWorkingMins > expectedWorkingMins) {
            overtimeMins = totalWorkingMins - expectedWorkingMins;
          } else if (totalWorkingMins < expectedWorkingMins) {
            deficitMins = expectedWorkingMins - totalWorkingMins;
          }
          return {
            employee: emp,
            totalWorkingDays: totalWorkingDaysInPeriod,
            daysPresent,
            daysAbsent,
            totalWorkingMins,
            totalBreakMins,
            approvedDutyMins,
            overtimeMins,
            deficitMins,
          };
        });

    const q = searchTerm.trim().toLowerCase();
    if (!q) return baseRows;
    return baseRows.filter(({ employee }) => {
      return (
        employee.full_name.toLowerCase().includes(q) ||
        employee.employee_code.toLowerCase().includes(q) ||
        employee.designation.toLowerCase().includes(q)
      );
    });
  }, [backendReportRows, filteredEmployees, filteredSessions, timeframe, searchTerm]);

  const PAGE_SIZE = 10;
  const [currentPage, setCurrentPage] = useState(1);
  useEffect(() => {
    setCurrentPage(1);
  }, [timeframe, searchTerm, selectedOfficeId]);
  const safePage = Math.min(currentPage, Math.max(1, Math.ceil(employeeReportData.length / PAGE_SIZE)));
  const paginatedReportData = employeeReportData.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  // Overall summary metrics
  const totalEmployees =
    !searchTerm.trim() && backendSummary?.total_employees !== undefined
      ? Number(backendSummary.total_employees)
      : employeeReportData.length;
  const aggregateWorkingHours = (
    (!searchTerm.trim() && backendSummary?.total_working_minutes !== undefined
      ? Number(backendSummary.total_working_minutes)
      : employeeReportData.reduce((acc, r) => acc + r.totalWorkingMins, 0)) / 60
  ).toFixed(1);
  const aggregateBreakHours = (
    (!searchTerm.trim() && backendSummary?.total_break_minutes !== undefined
      ? Number(backendSummary.total_break_minutes)
      : employeeReportData.reduce((acc, r) => acc + r.totalBreakMins, 0)) / 60
  ).toFixed(1);
  const aggregateOutDutyHours = (
    (!searchTerm.trim() && backendSummary?.approved_official_work_minutes !== undefined
      ? Number(backendSummary.approved_official_work_minutes)
      : employeeReportData.reduce((acc, r) => acc + r.approvedDutyMins, 0)) / 60
  ).toFixed(1);
  const aggregateOvertimeHours = (
    (!searchTerm.trim() && backendSummary?.approved_overtime_minutes !== undefined
      ? Number(backendSummary.approved_overtime_minutes)
      : employeeReportData.reduce((acc, r) => acc + r.overtimeMins, 0)) / 60
  ).toFixed(1);

  const formatHours = (minutes: number) => {
    const hrs = (minutes / 60).toFixed(1);
    return `${hrs} hrs`;
  };

  // Export to Excel (.xlsx) using SheetJS
  const handleExportExcel = () => {
    const dataToExport = employeeReportData.map(({ employee, totalWorkingDays, daysPresent, daysAbsent, totalWorkingMins, totalBreakMins, approvedDutyMins, overtimeMins, deficitMins }) => {
      const off = offices.find((o) => o.id === employee.office_id);
      return {
        'Employee Code': employee.employee_code,
        'Full Name': employee.full_name,
        'Designation': employee.designation,
        'Office': off?.office_name || 'Assigned Office',
        'Reporting Period': timeframe.toUpperCase(),
        'Total Working Days': totalWorkingDays,
        'Days Present': daysPresent,
        'Days Absent': daysAbsent,
        'Total Working Hours': (totalWorkingMins / 60).toFixed(2),
        'Total Break Hours': (totalBreakMins / 60).toFixed(2),
        'Approved Field Work Hours': (approvedDutyMins / 60).toFixed(2),
        'Overtime Hours': (overtimeMins / 60).toFixed(2),
        'Deficit Hours': (deficitMins / 60).toFixed(2),
      };
    });

    const worksheet = XLSX.utils.json_to_sheet(dataToExport);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, 'Attendance Report');
    XLSX.writeFile(
      workbook,
      `Attendance_Report_${timeframe}_${new Date().toISOString().slice(0, 10)}.xlsx`
    );
  };

  // Export to CSV
  const handleExportCSV = () => {
    const headers = [
      'Employee Code',
      'Full Name',
      'Designation',
      'Office',
      'Reporting Period',
      'Total Working Days',
      'Days Present',
      'Days Absent',
      'Total Working Hours',
      'Total Break Hours',
      'Approved Field Work Hours',
      'Overtime Hours',
      'Deficit Hours',
    ];

    const rows = employeeReportData.map(({ employee, totalWorkingDays, daysPresent, daysAbsent, totalWorkingMins, totalBreakMins, approvedDutyMins, overtimeMins, deficitMins }) => {
      const off = offices.find((o) => o.id === employee.office_id);
      return [
        `"${employee.employee_code}"`,
        `"${employee.full_name}"`,
        `"${employee.designation}"`,
        `"${off?.office_name || 'Assigned Office'}"`,
        `"${timeframe.toUpperCase()}"`,
        totalWorkingDays,
        daysPresent,
        daysAbsent,
        (totalWorkingMins / 60).toFixed(2),
        (totalBreakMins / 60).toFixed(2),
        (approvedDutyMins / 60).toFixed(2),
        (overtimeMins / 60).toFixed(2),
        (deficitMins / 60).toFixed(2),
      ];
    });

    const csvContent = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `Tripura_Jal_Board_Attendance_${timeframe}_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-xl sm:text-2xl font-extrabold text-slate-900 tracking-tight">
            Attendance Reports & Analytics
          </h2>
          <p className="text-xs sm:text-sm text-slate-500">
            Generate and audit working hours, breaks, approved field duty, overtime, and deficit hours with instant Excel/CSV export.
          </p>
        </div>

        {/* Export Buttons */}
        <div className="flex items-center gap-2 self-start sm:self-auto">
          <button
            onClick={handleExportCSV}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 transition shadow-xs"
          >
            <FileText className="w-4 h-4 text-slate-500" />
            <span>Export CSV</span>
          </button>

          <button
            onClick={handleExportExcel}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 active:bg-emerald-800 transition shadow-md shadow-emerald-950/20"
          >
            <FileSpreadsheet className="w-4 h-4 text-emerald-100" />
            <span>Export Excel (.xlsx)</span>
          </button>
        </div>
      </div>

      {/* Analytics Summary Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-4">
        <div className="p-4 bg-white rounded-2xl border border-slate-200/80 shadow-xs">
          <span className="text-xs font-bold uppercase tracking-wider text-slate-500 block mb-1">
            Confirmed Working
          </span>
          <div className="text-2xl font-extrabold text-blue-600">{aggregateWorkingHours} hrs</div>
          <p className="text-[10px] text-slate-400 mt-1">Aggregated across active staff</p>
        </div>

        <div className="p-4 bg-white rounded-2xl border border-slate-200/80 shadow-xs">
          <span className="text-xs font-bold uppercase tracking-wider text-slate-500 block mb-1">
            Approved Field Work
          </span>
          <div className="text-2xl font-extrabold text-teal-600">{aggregateOutDutyHours} hrs</div>
          <p className="text-[10px] text-teal-700 mt-1">Verified field inspections</p>
        </div>

        <div className="p-4 bg-white rounded-2xl border border-slate-200/80 shadow-xs">
          <span className="text-xs font-bold uppercase tracking-wider text-slate-500 block mb-1">
            Total Break Time
          </span>
          <div className="text-2xl font-extrabold text-amber-600">{aggregateBreakHours} hrs</div>
          <p className="text-[10px] text-amber-700 mt-1">Allowed: 60m / day / staff</p>
        </div>

        <div className="p-4 bg-white rounded-2xl border border-slate-200/80 shadow-xs">
          <span className="text-xs font-bold uppercase tracking-wider text-slate-500 block mb-1">
            Net Overtime Hours
          </span>
          <div className="text-2xl font-extrabold text-indigo-600">+{aggregateOvertimeHours} hrs</div>
          <p className="text-[10px] text-indigo-700 mt-1">Hours above standard shift</p>
        </div>
      </div>

      {/* Main Table Card */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden">
        {/* Filter controls */}
        <div className="p-4 sm:p-5 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            {/* Timeframe selector */}
            <div className="flex items-center bg-slate-100 p-1 rounded-xl">
              {(['week', 'month', 'year'] as const).map((tf) => (
                <button
                  key={tf}
                  onClick={() => setTimeframe(tf)}
                  className={`px-3 py-1 text-xs font-bold capitalize rounded-lg transition cursor-pointer ${
                    timeframe === tf
                      ? 'bg-navy-900 text-white shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {tf}
                </button>
              ))}
            </div>
          </div>

          <div className="relative min-w-[220px]">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              placeholder="Search staff, code, role..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-9 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600 focus:bg-white transition"
            />
          </div>
        </div>

        {/* Table */}
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-bold uppercase tracking-wider text-[10px]">
                <th className="py-3 px-4">Employee</th>
                <th className="py-3 px-4">Total Days</th>
                <th className="py-3 px-4">Days Present</th>
                <th className="py-3 px-4 font-bold text-blue-900">Total Working Hours</th>
                <th className="py-3 px-4">Total Break</th>
                <th className="py-3 px-4">Approved Field Work</th>
                <th className="py-3 px-4 text-emerald-800">Overtime</th>
                <th className="py-3 px-4 text-rose-800">Deficit Hours</th>
                <th className="py-3 px-4 text-right">Calendar</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-slate-700">
              {paginatedReportData.map((row) => (
                <tr key={row.employee.id} className="hover:bg-slate-50/80 transition">
                  <td className="py-3.5 px-4">
                    <div>
                      <p className="font-bold text-slate-900 text-xs">{row.employee.full_name}</p>
                      <p className="text-[10px] text-slate-500 font-mono">
                        {row.employee.employee_code} &bull; {row.employee.designation}
                      </p>
                    </div>
                  </td>

                  <td className="py-3.5 px-4 font-mono">{row.totalWorkingDays} days</td>

                  <td className="py-3.5 px-4 font-mono font-semibold text-emerald-700">
                    {row.daysPresent} present
                  </td>

                  <td className="py-3.5 px-4 font-mono font-bold text-blue-700">
                    {formatHours(row.totalWorkingMins)}
                  </td>

                  <td className="py-3.5 px-4 font-mono text-slate-600">
                    {formatHours(row.totalBreakMins)}
                  </td>

                  <td className="py-3.5 px-4 font-mono text-teal-700 font-medium">
                    {formatHours(row.approvedDutyMins)}
                  </td>

                  <td className="py-3.5 px-4 font-mono font-bold text-emerald-600">
                    {row.overtimeMins > 0 ? `+${formatHours(row.overtimeMins)}` : '0.0 hrs'}
                  </td>

                  <td className="py-3.5 px-4 font-mono font-bold text-rose-600">
                    {row.deficitMins > 0 ? `-${formatHours(row.deficitMins)}` : '0.0 hrs'}
                  </td>

                  <td className="py-3.5 px-4 text-right">
                    <button
                      type="button"
                      onClick={() => setCalendarEmployee(row.employee)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 transition cursor-pointer"
                    >
                      <Calendar className="w-3 h-3" />
                      <span>Calendar</span>
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <PaginationBar
          totalItems={employeeReportData.length}
          pageSize={PAGE_SIZE}
          currentPage={safePage}
          onPageChange={setCurrentPage}
          itemLabel="employees"
        />
      </div>

      {calendarEmployee && (
        <EmployeeAttendanceCalendarModal
          employee={calendarEmployee}
          onClose={() => setCalendarEmployee(null)}
        />
      )}
    </div>
  );
};
