import React, { useState, useEffect } from 'react';
import { useApp } from './context/AppContext';
import { subscribeApiLoading } from './services/apiClient';
import { LoadingOverlay } from './components/common/LoadingOverlay';
import { AppDialogHost } from './components/common/AppDialog';
import { LoginPage } from './components/auth/LoginPage';
import { Sidebar, ActiveTab } from './components/layout/Sidebar';
import { TopHeader } from './components/layout/TopHeader';
import { LiveDashboard } from './components/dashboard/LiveDashboard';
import { AttendancePage } from './components/attendance/AttendancePage';
import { RosterManagement } from './components/attendance/RosterManagement';
import { EmployeeManagement } from './components/employees/EmployeeManagement';
import { LeaveApprovalDesk } from './components/leave/LeaveApprovalDesk';
import { OfficeOutDutyDesk } from './components/outduty/OfficeOutDutyDesk';
import { OvertimeApprovalDesk } from './components/overtime/OvertimeApprovalDesk';
import { ReportsAndAnalytics } from './components/reports/ReportsAndAnalytics';
import { Announcements } from './components/announcements/Announcements';
import { AdminManagement } from './components/superadmin/AdminManagement';
import { GeofenceCalibration } from './components/superadmin/GeofenceCalibration';
import { HolidayManagement } from './components/superadmin/HolidayManagement';
import { GlobalOverrides } from './components/superadmin/GlobalOverrides';
import { SystemAuditLogs } from './components/superadmin/SystemAuditLogs';
import { PrivacyPolicyPage } from './components/legal/PrivacyPolicyPage';

const VALID_TABS: ActiveTab[] = [
  'dashboard',
  'attendance',
  'rosters',
  'employees',
  'leave',
  'outduty',
  'overtime',
  'reports',
  'announcements',
  'holidays',
  'superadmin_admins',
  'superadmin_geofence',
  'superadmin_holidays',
  'superadmin_override',
  'superadmin_audit',
];

const getInitialTab = (): ActiveTab => {
  const hashTab = window.location.hash.replace(/^#\/?/, '') as ActiveTab;
  if (VALID_TABS.includes(hashTab)) return hashTab;
  const savedTab = sessionStorage.getItem('tjb_active_tab') as ActiveTab | null;
  if (savedTab && VALID_TABS.includes(savedTab)) return savedTab;
  return 'dashboard';
};

const checkIsPrivacyPolicy = (): boolean => {
  const path = window.location.pathname.replace(/\/+$/, '').toLowerCase();
  const hash = window.location.hash.replace(/^#\/?/, '').toLowerCase();
  return path === '/privacy-policy' || hash === 'privacy-policy';
};

export const AppContent: React.FC = () => {
  const { currentUser, isSuperAdmin, isLoading, refreshData } = useApp();
  const [activeTab, setActiveTabState] = useState<ActiveTab>(getInitialTab);
  const [isPrivacyPolicy, setIsPrivacyPolicy] = useState<boolean>(checkIsPrivacyPolicy);
  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState(false);
  const [isApiBusy, setIsApiBusy] = useState(false);

  const setActiveTab = (tab: ActiveTab) => {
    const changed = tab !== activeTab;
    setActiveTabState(tab);
    sessionStorage.setItem('tjb_active_tab', tab);
    window.history.replaceState(null, '', `#${tab}`);
    if (changed && currentUser) {
      refreshData(false);
    }
  };

  useEffect(() => {
    const syncRoute = () => {
      setIsPrivacyPolicy(checkIsPrivacyPolicy());
      const hashTab = window.location.hash.replace(/^#\/?/, '') as ActiveTab;
      if (VALID_TABS.includes(hashTab)) {
        setActiveTabState(hashTab);
        sessionStorage.setItem('tjb_active_tab', hashTab);
      }
    };
    window.addEventListener('hashchange', syncRoute);
    window.addEventListener('popstate', syncRoute);
    return () => {
      window.removeEventListener('hashchange', syncRoute);
      window.removeEventListener('popstate', syncRoute);
    };
  }, []);

  useEffect(() => {
    return subscribeApiLoading(setIsApiBusy);
  }, []);

  // Reset active tab to dashboard on logout so re-login always lands on Dashboard
  useEffect(() => {
    if (!isLoading && !currentUser) {
      setActiveTabState('dashboard');
      sessionStorage.removeItem('tjb_active_tab');
      if (window.location.hash) {
        window.history.replaceState(null, '', `${window.location.pathname}${window.location.search}`);
      }
    }
  }, [currentUser, isLoading]);

  // Public Privacy Policy route (no login required)
  if (isPrivacyPolicy) {
    return (
      <>
        <AppDialogHost />
        <PrivacyPolicyPage
          onBack={() => {
            const target = currentUser ? `/#${activeTab}` : '/';
            window.history.pushState(null, '', target);
            setIsPrivacyPolicy(false);
          }}
        />
      </>
    );
  }

  // Show full-screen loading animation while restoring session on refresh (prevents LoginPage flash)
  if (isLoading) {
    return (
      <>
        <AppDialogHost />
        <LoadingOverlay fullScreen message="Restoring session..." />
      </>
    );
  }

  // If user is not authenticated, show real login screen
  if (!currentUser) {
    return (
      <>
        <AppDialogHost />
        {isApiBusy && <LoadingOverlay message="Logging in..." />}
        <LoginPage />
      </>
    );
  }

  // Ensure office admin cannot access super admin tabs
  const effectiveTab: ActiveTab =
    !isSuperAdmin && activeTab.startsWith('superadmin_') ? 'dashboard' : activeTab;

  return (
    <div className="min-h-screen bg-slate-50 flex">
      <AppDialogHost />
      {isApiBusy && <LoadingOverlay message="Loading..." />}
      {/* Sidebar Navigation */}
      <Sidebar
        activeTab={effectiveTab}
        setActiveTab={setActiveTab}
        isMobileOpen={isMobileSidebarOpen}
        setIsMobileOpen={setIsMobileSidebarOpen}
      />

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0 lg:pl-64">
        {/* Top Header */}
        <TopHeader
          onToggleMobileSidebar={() => setIsMobileSidebarOpen(!isMobileSidebarOpen)}
        />

        {/* Dynamic Main Body */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto animate-fade-in">
          {effectiveTab === 'dashboard' && <LiveDashboard onNavigate={setActiveTab} />}
          {effectiveTab === 'attendance' && <AttendancePage onNavigate={setActiveTab} />}
          {effectiveTab === 'rosters' && <RosterManagement />}
          {effectiveTab === 'employees' && <EmployeeManagement />}
          {effectiveTab === 'leave' && <LeaveApprovalDesk />}
          {effectiveTab === 'outduty' && <OfficeOutDutyDesk />}
          {effectiveTab === 'overtime' && <OvertimeApprovalDesk />}
          {effectiveTab === 'reports' && <ReportsAndAnalytics />}
          {effectiveTab === 'announcements' && <Announcements />}
          {effectiveTab === 'holidays' && <HolidayManagement readOnly />}
          {effectiveTab === 'superadmin_admins' && <AdminManagement />}
          {effectiveTab === 'superadmin_geofence' && <GeofenceCalibration onNavigate={setActiveTab} />}
          {effectiveTab === 'superadmin_holidays' && <HolidayManagement />}
          {effectiveTab === 'superadmin_override' && <GlobalOverrides />}
          {effectiveTab === 'superadmin_audit' && <SystemAuditLogs />}
        </main>

        {/* Global Bottom Footer on Every Page */}
        <footer className="mt-auto py-4 px-6 text-center text-xs font-medium text-slate-500 border-t border-slate-200 bg-white/70 shadow-xs">
          Designed and Developed by IT Team, TJB
        </footer>
      </div>
    </div>
  );
};
