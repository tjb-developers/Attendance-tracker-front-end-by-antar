import React from 'react';
import { ClipboardCheck } from 'lucide-react';
import { AttendanceRoster } from './AttendanceRoster';
import { ActiveTab } from '../layout/Sidebar';

interface AttendancePageProps {
  onNavigate?: (tab: ActiveTab) => void;
}

export const AttendancePage: React.FC<AttendancePageProps> = ({ onNavigate }) => {
  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <h2 className="text-xl sm:text-2xl font-extrabold text-slate-900 tracking-tight flex items-center gap-2.5">
            <ClipboardCheck className="w-6 h-6 text-blue-600" />
            <span>Attendance</span>
          </h2>
          <p className="text-xs sm:text-sm text-slate-500">
            Full daily attendance roster with check-in, check-out, break, and field work logs.
          </p>
        </div>
      </div>

      <AttendanceRoster onNavigate={onNavigate} pageSize={10} />
    </div>
  );
};

