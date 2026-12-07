import React, { useState, useMemo, useEffect } from 'react';
import { useApp } from '../../context/AppContext';
import { PaginationBar } from '../common/PaginationBar';
import {
  ScrollText,
  Shield,
  Search,
  Filter,
  Calendar,
  User,
  Activity,
  Terminal,
  Download,
} from 'lucide-react';

const KEY_LABELS: Record<string, string> = {
  office_id: 'Office',
  employee_id: 'Employee',
  emp_id: 'Employee',
  admin_id: 'Admin',
  user_id: 'User',
  role: 'Role',
  event: 'Event',
  reason: 'Reason',
  status: 'Status',
  attendance_date: 'Date',
  leave_type: 'Leave Type',
  leave_reason: 'Leave Reason',
  ip_address: 'IP',
  full_name: 'Name',
  employee_code: 'Code',
  designation: 'Designation',
  admin_remarks: 'Remarks',
};

const ENUM_VALUE_KEYS = new Set([
  'role',
  'event',
  'status',
  'leave_type',
  'type',
  'action',
  'scope',
]);

const toTitleCase = (str: string) =>
  str
    .replace(/[_-]+/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase());

const parsePayload = (raw: any): Record<string, any> | null => {
  if (!raw) return null;
  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (!trimmed) return null;
    try {
      const parsed = JSON.parse(trimmed);
      return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
        ? parsed
        : { details: parsed };
    } catch {
      return { details: trimmed };
    }
  }
  if (typeof raw === 'object' && !Array.isArray(raw)) return raw;
  return { details: raw };
};

export const SystemAuditLogs: React.FC = () => {
  const { auditLogs, offices, employees, isSuperAdmin } = useApp();

  const [searchTerm, setSearchTerm] = useState('');
  const [actionFilter, setActionFilter] = useState<string>('all');

  if (!isSuperAdmin) {
    return (
      <div className="p-8 text-center bg-white rounded-2xl border border-slate-200">
        <Shield className="w-12 h-12 text-rose-500 mx-auto mb-3" />
        <h3 className="text-lg font-bold text-slate-900">Restricted Super Admin Area</h3>
        <p className="text-xs text-slate-500 mt-1">
          System audit logs are strictly reserved for Super Administrator review.
        </p>
      </div>
    );
  }

  const officeNameMap = useMemo(() => {
    const map = new Map<string, string>();
    offices.forEach((o) => {
      const label = o.office_name || (o as any).name;
      if (o.id && label) map.set(String(o.id).trim().toLowerCase(), label);
    });
    return map;
  }, [offices]);

  const employeeNameMap = useMemo(() => {
    const map = new Map<string, string>();
    employees.forEach((e) => {
      if (e.id && e.full_name) map.set(String(e.id).trim().toLowerCase(), e.full_name);
    });
    return map;
  }, [employees]);

  const formatPayloadEntries = (raw: any): Array<{ key: string; label: string; value: string }> => {
    const obj = parsePayload(raw);
    if (!obj) return [];

    return Object.entries(obj)
      .filter(([, v]) => v !== null && v !== undefined && v !== '')
      .map(([key, val]) => {
        const lowerKey = key.toLowerCase();
        const label = KEY_LABELS[lowerKey] || toTitleCase(key);
        let displayValue: string;

        const lookupKey = typeof val === 'string' || typeof val === 'number'
          ? String(val).trim().toLowerCase()
          : '';

        if ((lowerKey === 'office_id' || lowerKey === 'target_office_id') && lookupKey && officeNameMap.has(lookupKey)) {
          displayValue = officeNameMap.get(lookupKey)!;
        } else if ((lowerKey === 'employee_id' || lowerKey === 'emp_id') && lookupKey && employeeNameMap.has(lookupKey)) {
          displayValue = employeeNameMap.get(lookupKey)!;
        } else if (typeof val === 'boolean') {
          displayValue = val ? 'Yes' : 'No';
        } else if (Array.isArray(val)) {
          displayValue = val
            .map((item) => {
              if (lowerKey === 'office_ids' || lowerKey === 'assigned_office_ids') {
                const k = String(item).trim().toLowerCase();
                return officeNameMap.get(k) || String(item);
              }
              return typeof item === 'object' ? JSON.stringify(item) : String(item);
            })
            .join(', ');
        } else if (typeof val === 'object') {
          displayValue = JSON.stringify(val);
        } else {
          const strVal = String(val);
          displayValue = ENUM_VALUE_KEYS.has(lowerKey) ? toTitleCase(strVal) : strVal;
        }

        return { key, label, value: displayValue };
      });
  };

  const nonOverrideLogs = useMemo(() => {
    return auditLogs.filter((log) => {
      const action = (log.action || '').toLowerCase();
      const entity = (log.entity || '').toLowerCase();
      return !action.includes('override') && !entity.includes('override');
    });
  }, [auditLogs]);

  const displayLogs = useMemo(() => {
    return nonOverrideLogs.filter((log) => {
      const matchesSearch =
        log.action.toLowerCase().includes(searchTerm.toLowerCase()) ||
        log.entity.toLowerCase().includes(searchTerm.toLowerCase()) ||
        (log.user_name && log.user_name.toLowerCase().includes(searchTerm.toLowerCase())) ||
        (log.user_email && log.user_email.toLowerCase().includes(searchTerm.toLowerCase()));

      if (!matchesSearch) return false;
      if (actionFilter === 'all') return true;
      return log.action === actionFilter;
    });
  }, [nonOverrideLogs, searchTerm, actionFilter]);

  const PAGE_SIZE = 10;
  const [currentPage, setCurrentPage] = useState(1);
  useEffect(() => {
    setCurrentPage(1);
  }, [searchTerm, actionFilter]);
  const safePage = Math.min(currentPage, Math.max(1, Math.ceil(displayLogs.length / PAGE_SIZE)));
  const paginatedLogs = displayLogs.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  const uniqueActions = useMemo(() => {
    return Array.from(new Set(nonOverrideLogs.map((l) => l.action)));
  }, [nonOverrideLogs]);

  const handleExportLogs = () => {
    const headers = ['Timestamp', 'Administrator', 'Action', 'Entity', 'IP Address', 'Payload'];
    const rows = displayLogs.map((l) => [
      `"${l.created_at}"`,
      `"${l.user_name || l.user_email || 'System'}"`,
      `"${l.action}"`,
      `"${l.entity}"`,
      `"${l.ip_address || ''}"`,
      `"${JSON.stringify(l.payload || {}).replace(/"/g, '""')}"`,
    ]);

    const csvContent = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `Tripura_Jal_Board_Audit_Logs_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-xl sm:text-2xl font-extrabold text-slate-900 tracking-tight">
              System Audit Logs & Traceability
            </h2>
            <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold uppercase bg-cyan-100 text-cyan-900">
              Security Immutable
            </span>
          </div>
          <p className="text-xs sm:text-sm text-slate-500">
            Immutable activity trails across the mobile app and web panel: logins, attendance events, leave & field work approvals, geofence calibrations, and system changes.
          </p>
        </div>

        <button
          onClick={handleExportLogs}
          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 transition shadow-xs self-start sm:self-auto"
        >
          <Download className="w-3.5 h-3.5 text-slate-500" />
          <span>Export Audit CSV</span>
        </button>
      </div>

      {/* Main Table */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden">
        {/* Controls */}
        <div className="p-4 sm:p-5 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="relative min-w-[240px] flex-1 sm:flex-initial">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              placeholder="Search user, action, entity..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-9 pr-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-cyan-600 focus:bg-white transition"
            />
          </div>

          <div className="flex items-center gap-2">
            <label className="text-xs text-slate-500 font-medium">Action Filter:</label>
            <select
              value={actionFilter}
              onChange={(e) => setActionFilter(e.target.value)}
              className="text-xs font-semibold px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-cyan-600"
            >
              <option value="all">All Actions</option>
              {uniqueActions.map((act) => (
                <option key={act} value={act}>
                  {act}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Audit List */}
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-bold uppercase tracking-wider text-[10px]">
                <th className="py-3 px-4">Timestamp</th>
                <th className="py-3 px-4">Actor / Admin</th>
                <th className="py-3 px-4">Event Action</th>
                <th className="py-3 px-4">Entity</th>
                <th className="py-3 px-4">IP Address</th>
                <th className="py-3 px-4">Payload Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-slate-700 font-mono text-[11px]">
              {displayLogs.length === 0 ? (
                <tr>
                  <td colSpan={6} className="text-center py-10 text-slate-400 font-sans">
                    No system audit logs found.
                  </td>
                </tr>
              ) : (
                paginatedLogs.map((log) => (
                <tr key={log.id} className="hover:bg-slate-50/80 transition">
                  {/* Timestamp */}
                  <td className="py-3.5 px-4 text-slate-500 whitespace-nowrap">
                    {new Date(log.created_at).toLocaleString([], {
                      year: 'numeric',
                      month: 'short',
                      day: '2-digit',
                      hour: '2-digit',
                      minute: '2-digit',
                      second: '2-digit',
                    })}
                  </td>

                  {/* Actor */}
                  <td className="py-3.5 px-4 font-sans font-bold text-slate-900">
                    <div className="flex items-center gap-2">
                      <div className="w-6 h-6 rounded-full bg-slate-100 text-slate-700 flex items-center justify-center font-bold text-[10px]">
                        {log.user_name ? log.user_name.charAt(0) : 'S'}
                      </div>
                      <div>
                        <span>{log.user_name || 'System'}</span>
                        {log.user_email && (
                          <span className="text-[10px] text-slate-400 block font-mono">
                            {log.user_email}
                          </span>
                        )}
                      </div>
                    </div>
                  </td>

                  {/* Action */}
                  <td className="py-3.5 px-4">
                    <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-cyan-50 text-cyan-800 border border-cyan-200">
                      {log.action}
                    </span>
                  </td>

                  {/* Entity */}
                  <td className="py-3.5 px-4 text-slate-600 font-semibold">
                    {log.entity}
                  </td>

                  {/* IP */}
                  <td className="py-3.5 px-4 text-slate-500">
                    {log.ip_address || '127.0.0.1'}
                  </td>

                  {/* Payload */}
                  <td className="py-3.5 px-4 font-sans max-w-md">
                    {(() => {
                      const entries = formatPayloadEntries(log.payload);
                      if (entries.length === 0) {
                        return <span className="text-[11px] text-slate-400 italic">No extra details</span>;
                      }
                      return (
                        <div className="flex flex-wrap gap-1.5">
                          {entries.map((entry) => (
                            <span
                              key={entry.key}
                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-100 border border-slate-200/80 text-[11px] text-slate-700"
                            >
                              <span className="font-semibold text-slate-500">{entry.label}:</span>
                              <span className="font-medium text-slate-800 break-words">{entry.value}</span>
                            </span>
                          ))}
                        </div>
                      );
                    })()}
                  </td>
                </tr>
              )))}
            </tbody>
          </table>
        </div>
        <PaginationBar
          totalItems={displayLogs.length}
          pageSize={PAGE_SIZE}
          currentPage={safePage}
          onPageChange={setCurrentPage}
          itemLabel="audit logs"
        />
      </div>
    </div>
  );
};

