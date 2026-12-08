import React, { createContext, useContext, useState, useEffect, useMemo, useRef, ReactNode } from 'react';
import { appAlert } from '../components/common/AppDialog';
import {
  AdminUser,
  AttendanceCorrection,
  AttendanceSession,
  AuditLog,
  Employee,
  LeaveRequest,
  Office,
  OfficialDutyRequest,
  UserRole,
  Holiday,
  Announcement,
} from '../types';
import {
  authApi,
  officesApi,
  adminsApi,
  employeesApi,
  attendanceApi,
  leavesApi,
  holidaysApi,
  announcementsApi,
  auditLogsApi,
  setAuthToken,
  clearAuthToken,
  getAuthToken,
  setSuppressGlobalLoader,
} from '../services/apiClient';

export interface CreateAccountResult {
  success: boolean;
  otpRequired?: boolean;
  emailVerified?: boolean;
  otpSent?: boolean;
  otpExpiresAt?: string | null;
  otpError?: string | null;
  email?: string;
}

interface AppContextType {
  currentUser: AdminUser | null;
  currentRole: UserRole;
  isSuperAdmin: boolean;
  selectedOfficeId: string; // 'all' or specific office UUID
  setSelectedOfficeId: (id: string) => void;
  offices: Office[];
  admins: AdminUser[];
  employees: Employee[];
  sessions: AttendanceSession[];
  leaveRequests: LeaveRequest[];
  officialDutyRequests: OfficialDutyRequest[];
  corrections: AttendanceCorrection[];
  auditLogs: AuditLog[];
  holidays: Holiday[];
  announcements: Announcement[];
  isLoading: boolean;
  lastUpdated: Date;
  refreshData: (force?: boolean) => Promise<void>;

  // Auth
  login: (
    email: string,
    password?: string,
    role?: 'admin' | 'super_admin'
  ) => Promise<{ success: boolean; error?: string; requiresOtp?: boolean; email?: string }>;
  logout: () => void;

  // Actions connecting to real backend REST APIs
  addEmployee: (
    emp: Omit<Employee, 'id' | 'created_at'> &
      Record<string, any> & { photoFile?: File | null; password?: string }
  ) => Promise<CreateAccountResult>;
  updateEmployee: (
    id: string,
    emp: Partial<Employee> & Record<string, any> & { photoFile?: File | null }
  ) => Promise<boolean>;
  toggleEmployeeStatus: (id: string) => Promise<boolean>;

  addAdmin: (
    admin: Omit<AdminUser, 'id' | 'created_at'> & {
      employee_code?: string;
      office_id?: string;
      emp_official_id?: string;
      emp_phone?: string;
      emp_locality?: string;
      emp_city?: string;
      emp_state?: string;
      emp_pin?: number | null;
      emp_DOB?: string | null;
      emp_DOJ?: string | null;
      emp_photo_url?: string | null;
      photoFile?: File | null;
      password?: string;
      otp?: string;
      verification_token?: string;
    }
  ) => Promise<CreateAccountResult>;
  updateAdmin: (id: string, admin: Partial<AdminUser> & { photoFile?: File | null }) => Promise<boolean>;
  toggleAdminStatus: (id: string) => Promise<boolean>;

  addOffice: (officeData: Omit<Office, 'id' | 'created_at'>) => Promise<boolean>;
  deleteOffice: (officeId: string) => Promise<boolean>;

  addHoliday: (holidayData: Omit<Holiday, 'id' | 'created_at'>) => Promise<boolean>;
  updateHoliday: (id: string, holidayData: Partial<Holiday>) => Promise<boolean>;
  deleteHoliday: (id: string) => Promise<boolean>;

  addAnnouncement: (
    announcementData: Omit<Announcement, 'id' | 'created_at'> & { pdfFile?: File | null }
  ) => Promise<boolean>;
  updateAnnouncement: (
    id: string,
    announcementData: Partial<Announcement> & { pdfFile?: File | null }
  ) => Promise<boolean>;
  deleteAnnouncement: (id: string) => Promise<boolean>;

  updateProfile: (profileData: {
    full_name: string;
    emp_phone?: string;
    emp_locality?: string;
    emp_city?: string;
    emp_state?: string;
    emp_pin?: number | null;
    emp_DOB?: string | null;
    photoFile?: File | null;
    photoPreviewUrl?: string | null;
  }) => Promise<boolean>;

  updateOfficeCalibration: (
    officeId: string,
    data: {
      office_name?: string;
      name?: string;
      office_code?: string;
      code?: string;
      address?: string;
      locality?: string;
      office_locality?: string;
      city?: string;
      office_city?: string;
      state?: string;
      office_state?: string;
      pin?: string | number;
      office_pin?: string | number;
      latitude?: number;
      office_lat?: number;
      longitude?: number;
      office_long?: number;
      radius_meters?: number;
      geofence_radius?: number;
      standard_break_allowance_minutes?: number;
      break_allowance?: number;
      break_allowence?: number;
      break_start_time?: string | null;
      break_end_time?: string | null;
      break_grace_period_minutes?: number;
      grace_period?: number;
      office_grace_period?: number;
      shift_start_time?: string;
      office_start_time?: string;
      shift_end_time?: string;
      office_end_time?: string;
    }
  ) => Promise<boolean>;

  approveLeave: (leaveId: string) => Promise<boolean>;
  rejectLeave: (leaveId: string, rejectionReason: string) => Promise<boolean>;
  cancelLeave: (leaveId: string, reason?: string) => Promise<boolean>;

  approveOfficialDuty: (dutyId: string, remarks?: string) => Promise<boolean>;
  rejectOfficialDuty: (dutyId: string, rejectionReason: string) => Promise<boolean>;

  approveCorrection: (corrId: string, remarks?: string) => Promise<boolean>;
  rejectCorrection: (corrId: string, rejectionReason: string) => Promise<boolean>;

  overrideAttendanceSession: (
    sessionId: string | null,
    overrides: {
      employee_id?: string;
      office_id?: string;
      attendance_date?: string;
      check_in_time?: string | null;
      check_out_time?: string | null;
      active_status?: AttendanceSession['active_status'] | 'absent' | 'on_leave';
      status?: 'working' | 'on_break' | 'on_official_work' | 'checked_out' | 'absent' | 'on_leave';
      leave_type?: string;
      leave_reason?: string;
      office_working_minutes?: number;
      approved_official_work_minutes?: number;
      confirmed_working_minutes?: number;
      actual_break_minutes?: number;
      admin_remarks: string;
    }
  ) => Promise<boolean>;

  // Filtered views based on selected office
  filteredEmployees: Employee[];
  filteredSessions: AttendanceSession[];
  fetchSessionsByDate: (dateIso: string) => Promise<AttendanceSession[]>;
  filteredLeaveRequests: LeaveRequest[];
  filteredOfficialDutyRequests: OfficialDutyRequest[];
  filteredCorrections: AttendanceCorrection[];
  excessBreakEmployees: { session: AttendanceSession; employee: Employee; excessMinutes: number }[];
}

const AppContext = createContext<AppContextType | undefined>(undefined);

// Convert any time string into an unambiguous ISO-8601 timestamptz string for PostgreSQL
function toIst24HourHHMM(val: any, defaultH = 10, defaultM = 0): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  if (!val) {
    return `${pad(defaultH)}:${pad(defaultM)}`;
  }
  const s = String(val).trim();
  if (s.includes('T')) {
    const d = new Date(s);
    if (!isNaN(d.getTime())) {
      return d.toLocaleTimeString('en-GB', {
        timeZone: 'Asia/Kolkata',
        hour12: false,
        hour: '2-digit',
        minute: '2-digit',
      });
    }
  }
  const match = s.match(/^(\d{1,2})(?::(\d{2}))?(?::(\d{2}))?\s*(AM|PM)?$/i);
  if (match) {
    let h = parseInt(match[1], 10);
    const m = match[2] ? parseInt(match[2], 10) : 0;
    const modifier = match[4] ? match[4].toUpperCase() : null;
    if (modifier === 'PM' && h < 12) h += 12;
    if (modifier === 'AM' && h === 12) h = 0;
    return `${pad(h)}:${pad(m)}`;
  }
  return `${pad(defaultH)}:${pad(defaultM)}`;
}

function to12HourDisplay(val: any, defaultH = 10, defaultM = 0, defaultAmPm = 'AM'): string {
  if (!val) {
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${pad(defaultH)}:${pad(defaultM)} ${defaultAmPm}`;
  }
  const s = String(val).trim();
  if (s.includes('T')) {
    const d = new Date(s);
    if (!isNaN(d.getTime())) {
      const istTime = d.toLocaleTimeString('en-GB', {
        timeZone: 'Asia/Kolkata',
        hour12: false,
        hour: '2-digit',
        minute: '2-digit',
      });
      const [hStr, mStr] = istTime.split(':');
      let h = parseInt(hStr, 10) || 0;
      const m = parseInt(mStr, 10) || 0;
      const ampm = h >= 12 ? 'PM' : 'AM';
      h = h % 12;
      h = h ? h : 12;
      const pad = (n: number) => String(n).padStart(2, '0');
      return `${pad(h)}:${pad(m)} ${ampm}`;
    }
  }
  const match = s.match(/^(\d{1,2})(?::(\d{2}))?(?::(\d{2}))?\s*(AM|PM)?$/i);
  if (match) {
    let h = parseInt(match[1], 10);
    const m = match[2] ? parseInt(match[2], 10) : 0;
    let ampm = match[4]?.toUpperCase();
    if (!ampm) {
      ampm = h >= 12 ? 'PM' : 'AM';
      h = h % 12;
      h = h ? h : 12;
    }
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${pad(h)}:${pad(m)} ${ampm}`;
  }
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(defaultH)}:${pad(defaultM)} ${defaultAmPm}`;
}

export const AppProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const [currentUser, setCurrentUser] = useState<AdminUser | null>(null);

  // Pure API-backed State (NO local storage persistence)
  const [offices, setOffices] = useState<Office[]>([]);
  const [admins, setAdmins] = useState<AdminUser[]>([]);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [sessions, setSessions] = useState<AttendanceSession[]>([]);
  const [leaveRequests, setLeaveRequests] = useState<LeaveRequest[]>([]);
  const [officialDutyRequests, setOfficialDutyRequests] = useState<OfficialDutyRequest[]>([]);
  const [corrections, setCorrections] = useState<AttendanceCorrection[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);
  const [holidays, setHolidays] = useState<Holiday[]>([]);
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);

  const [selectedOfficeId, setSelectedOfficeId] = useState<string>('all');
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [lastUpdated, setLastUpdated] = useState<Date>(new Date());
  const lastRefreshAtRef = useRef<number>(0);
  const inFlightRefreshRef = useRef<Promise<void> | null>(null);

  const isSuperAdmin = currentUser?.role === 'super_admin';
  const currentRole = currentUser?.role || 'admin';

  const MONTH_NAMES = [
    'January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December',
  ];

  const normalizeHoliday = (h: any): Holiday => {
    const yearNum = Number(h.holiday_year ?? h.year ?? new Date().getFullYear());
    let monthName = h.holiday_month ? String(h.holiday_month).trim() : '';
    let dayStr = h.holiday_day ? String(h.holiday_day).trim() : '';
    let dateStr = h.holiday_date ? String(h.holiday_date).trim() : '';

    if (!dateStr && yearNum && monthName && dayStr) {
      const mIdx = MONTH_NAMES.findIndex((m) => m.toLowerCase() === monthName.toLowerCase());
      const mNum = mIdx >= 0 ? mIdx + 1 : parseInt(monthName, 10) || 1;
      const dNum = parseInt(dayStr, 10) || 1;
      dateStr = `${yearNum}-${String(mNum).padStart(2, '0')}-${String(dNum).padStart(2, '0')}`;
    } else if (dateStr) {
      const parsed = new Date(`${dateStr}T00:00:00`);
      if (!isNaN(parsed.getTime())) {
        if (!monthName) monthName = MONTH_NAMES[parsed.getMonth()];
        if (!dayStr) dayStr = String(parsed.getDate());
      }
    }

    const reason = h.holiday_reason || h.holiday_name || 'Holiday';
    let rawOfficeIds: any[] = [];
    if (Array.isArray(h.office_ids)) {
      rawOfficeIds = h.office_ids;
    } else if (typeof h.office_ids === 'string' && h.office_ids.trim()) {
      try {
        const parsedIds = JSON.parse(h.office_ids);
        rawOfficeIds = Array.isArray(parsedIds) ? parsedIds : h.office_ids.split(',');
      } catch {
        rawOfficeIds = h.office_ids.split(',');
      }
    } else if (Array.isArray(h.offices)) {
      rawOfficeIds = h.offices;
    } else if (h.office_id) {
      rawOfficeIds = [h.office_id];
    } else if (h.emp_official_id) {
      rawOfficeIds = [h.emp_official_id];
    }
    const normalizedOfficeIds: string[] = Array.from(
      new Set(
        rawOfficeIds
          .map((item) =>
            typeof item === 'string'
              ? item.trim()
              : item?.office_id || item?.id || ''
          )
          .filter(Boolean)
      )
    );

    return {
      ...h,
      id: h.id || h.holiday_id || `hol-${Math.random().toString(36).slice(2)}`,
      holiday_id: h.holiday_id || h.id,
      holiday_name: reason,
      holiday_reason: reason,
      holiday_date: dateStr || `${yearNum}-01-01`,
      holiday_month: monthName || 'January',
      holiday_day: dayStr || '1',
      holiday_year: yearNum,
      year: yearNum,
      'no._of_holiday_current_year': h['no._of_holiday_current_year'] ?? null,
      holiday_type: (h.holiday_type || 'gazetted') as any,
      office_id: h.office_id ?? normalizedOfficeIds[0] ?? null,
      office_ids: normalizedOfficeIds,
      offices_count: h.offices_count ?? normalizedOfficeIds.length,
      description: h.description ?? null,
      created_at: h.created_at || new Date().toISOString(),
    };
  };

  // Helper to safely extract arrays from both raw arrays and { success, data } envelopes
  const extractArray = <T,>(payload: any): T[] => {
    if (Array.isArray(payload)) return payload;
    if (Array.isArray(payload?.data)) return payload.data;
    if (Array.isArray(payload?.announcements)) return payload.announcements;
    if (Array.isArray(payload?.items)) return payload.items;
    if (Array.isArray(payload?.rows)) return payload.rows;
    if (Array.isArray(payload?.results)) return payload.results;
    if (Array.isArray(payload?.offices)) return payload.offices;
    if (Array.isArray(payload?.holidays)) return payload.holidays;
    if (Array.isArray(payload?.leaves)) return payload.leaves;
    if (Array.isArray(payload?.rosters)) return payload.rosters;
    if (Array.isArray(payload?.special_dates)) return payload.special_dates;
    if (Array.isArray(payload?.leave_entitlements)) return payload.leave_entitlements;
    if (Array.isArray(payload?.overtime)) return payload.overtime;
    if (Array.isArray(payload?.days)) return payload.days;
    if (Array.isArray(payload?.logs)) return payload.logs;
    if (Array.isArray(payload?.audit_logs)) return payload.audit_logs;
    if (Array.isArray(payload?.data?.announcements)) return payload.data.announcements;
    if (Array.isArray(payload?.data?.items)) return payload.data.items;
    if (Array.isArray(payload?.data?.rows)) return payload.data.rows;
    const firstArray =
      payload && typeof payload === 'object'
        ? Object.values(payload).find(Array.isArray)
        : undefined;
    if (Array.isArray(firstArray)) return firstArray as T[];
    return [];
  };

  // Normalize office objects from PostgreSQL / backend RPCs (office_lat -> latitude, office_id -> id, etc.)
  const normalizeOffice = (o: any): Office => {
    const lat = Number(o.latitude ?? o.office_lat ?? 0);
    const lng = Number(o.longitude ?? o.office_long ?? 0);
    const radius = Number(o.radius_meters ?? o.geofence_radius ?? 100);
    const loc = o.locality || o.office_locality || '';
    const city = o.city || o.office_city || '';
    const state = o.state || o.office_state || '';
    const pin = o.pin ?? o.office_pin ?? '';
    const address =
      o.address ||
      [loc, city, state, pin].filter(Boolean).join(', ') ||
      loc ||
      '';

    return {
      ...o,
      id: o.id || o.office_id || o.office_code || `off-${Math.random().toString(36).slice(2)}`,
      office_name: o.office_name || o.name || 'Unnamed Office',
      office_code: o.office_code || o.code || '',
      locality: loc,
      office_locality: loc,
      city,
      office_city: city,
      state,
      office_state: state,
      pin: pin !== undefined && pin !== null ? String(pin) : '',
      office_pin: pin !== undefined && pin !== null ? String(pin) : '',
      address,
      latitude: isNaN(lat) ? 0 : lat,
      office_lat: isNaN(lat) ? 0 : lat,
      longitude: isNaN(lng) ? 0 : lng,
      office_long: isNaN(lng) ? 0 : lng,
      radius_meters: isNaN(radius) ? 100 : radius,
      geofence_radius: isNaN(radius) ? 100 : radius,
      shift_start_time: to12HourDisplay(o.shift_start_time || o.office_start_time, 10, 0, 'AM'),
      office_start_time: to12HourDisplay(o.shift_start_time || o.office_start_time, 10, 0, 'AM'),
      shift_end_time: to12HourDisplay(o.shift_end_time || o.office_end_time, 5, 30, 'PM'),
      office_end_time: to12HourDisplay(o.shift_end_time || o.office_end_time, 5, 30, 'PM'),
      break_start_time: o.break_start_time ? to12HourDisplay(o.break_start_time, 1, 0, 'PM') : null,
      break_end_time: o.break_end_time ? to12HourDisplay(o.break_end_time, 2, 0, 'PM') : null,
      standard_break_allowance_minutes: 60,
      break_allowance: 60,
      break_allowence: 60,
      break_grace_period_minutes: Number(
        o.break_grace_period_minutes ?? o.grace_period ?? o.office_grace_period ?? 15
      ),
      grace_period: Number(
        o.grace_period ?? o.office_grace_period ?? o.break_grace_period_minutes ?? 15
      ),
      office_grace_period: Number(
        o.office_grace_period ?? o.grace_period ?? o.break_grace_period_minutes ?? 15
      ),
      time_zone: o.time_zone || 'Asia/Kolkata',
      working_days: Array.isArray(o.working_days) ? o.working_days : [1, 2, 3, 4, 5, 6],
      created_at: o.created_at || new Date().toISOString(),
    };
  };

  const normalizeSession = (s: any, staffList: Employee[] = []): AttendanceSession => {
    const empId = s.employee_id || s.emp_id || '';
    const emp = staffList.find((e) => e.id === empId);
    const checkIn = s.check_in_time || s.check_in_at || null;
    const checkOut = s.check_out_time || s.check_out_at || null;
    const rawStatus = String(
      s.active_status || s.attendance_status || s.attendance_stauts || s.status || ''
    ).toLowerCase();

    let activeStatus: any = rawStatus || 'absent';
    const isBreakOpen = Boolean(s.on_break || (s.break_start_at && !s.break_end_at));
    const isVisitOpen = Boolean(s.on_official_work || (s.office_visit_start_at && !s.office_visit_end_at));
    if (rawStatus === 'absent') {
      activeStatus = 'absent';
    } else if (checkIn) {
      activeStatus = checkOut
        ? 'checked_out'
        : isBreakOpen
          ? 'on_break'
          : isVisitOpen
            ? 'on_official_work'
            : 'working';
    } else if (rawStatus === 'in_progress') {
      activeStatus = isBreakOpen ? 'on_break' : isVisitOpen ? 'on_official_work' : 'working';
    } else if (rawStatus === 'present' || rawStatus === 'weekly_off_worked' || rawStatus === 'holiday_worked') {
      activeStatus = checkOut ? 'checked_out' : isBreakOpen ? 'on_break' : isVisitOpen ? 'on_official_work' : 'working';
    } else if (
      rawStatus === 'not_checked_in' ||
      rawStatus === 'scheduled' ||
      rawStatus === 'not_joined'
    ) {
      activeStatus = 'absent';
    } else if (rawStatus === 'on_leave' || rawStatus === 'official_holiday' || rawStatus === 'weekly_off') {
      activeStatus = rawStatus;
    }

    const regularMins = Number(
      s.confirmed_working_minutes ?? s.regular_work_duration ?? s.total_work_duration ?? 0
    );
    const activeMins = Number(
      s.active_working_minutes ?? s.total_work_duration ?? s.regular_work_duration ?? 0
    );

    return {
      ...s,
      id: s.id || s.attendance_id || `${empId}-${s.attendance_date || s.day || 'today'}`,
      employee_id: empId,
      emp_id: empId,
      office_id: s.office_id || s.actual_office_id || emp?.office_id || '',
      attendance_date: s.attendance_date || s.day || new Date().toLocaleDateString('en-CA'),
      attendance_status: rawStatus || undefined,
      check_in: Boolean(s.check_in ?? checkIn),
      check_out: Boolean(s.check_out ?? checkOut),
      check_in_time: checkIn,
      check_out_time: checkOut,
      check_in_at: checkIn,
      check_out_at: checkOut,
      active_status: activeStatus,
      active_working_minutes: isNaN(activeMins) ? 0 : activeMins,
      office_working_minutes: Number(s.office_working_minutes ?? regularMins) || 0,
      actual_break_minutes: Number(s.actual_break_minutes ?? s.break_duration ?? s.break_minutes ?? 0) || 0,
      break_duration: Number(s.break_duration ?? s.actual_break_minutes ?? s.break_minutes ?? 0) || 0,
      office_visit_duration: Number(s.office_visit_duration ?? s.approved_official_work_minutes ?? s.pending_official_work_minutes ?? 0) || 0,
      regular_work_duration: Number(s.regular_work_duration ?? regularMins) || 0,
      total_work_duration: Number(s.total_work_duration ?? regularMins) || 0,
      unapproved_official_work_minutes: Number(s.unapproved_official_work_minutes ?? s.office_visit_duration ?? 0) || 0,
      pending_official_work_minutes: Number(s.pending_official_work_minutes ?? s.office_visit_duration ?? 0) || 0,
      approved_official_work_minutes: Number(s.approved_official_work_minutes ?? 0) || 0,
      confirmed_working_minutes: isNaN(regularMins) ? 0 : regularMins,
      check_in_distance_meters: s.check_in_distance_meters ?? null,
      check_in_latitude: s.check_in_latitude ?? null,
      check_in_longitude: s.check_in_longitude ?? null,
      total_overtime_duration: Number(s.total_overtime_duration ?? 0) || 0,
      pending_overtime_minutes: Number(s.pending_overtime_minutes ?? 0) || 0,
      approved_overtime_minutes: Number(s.approved_overtime_minutes ?? 0) || 0,
      day_type: s.day_type,
      has_approved_leave: Boolean(s.has_approved_leave),
      is_inside_geofence: s.is_inside_geofence ?? true,
      persisted_attendance: s.persisted_attendance ?? true,
    } as AttendanceSession;
  };

  const normalizeLeave = (l: any, staffList: Employee[] = []): LeaveRequest => {
    const empId = l.emp_id || l.employee_id || '';
    const emp = staffList.find((e) => e.id === empId);
    const startDate = l.leave_start_from || l.start_date || '';
    const endDate = l.leave_end_on || l.end_date || startDate;
    const rawStatus = String(l.leave_status || l.status || 'pending').toLowerCase() as any;
    const totalDays = Number(l.no_of_leave ?? l.total_days ?? 1) || 1;
    const reasonText = l.leave_reason ?? l.reason ?? '';
    const reviewReason = l.review_reason ?? l.admin_remarks ?? null;
    return {
      ...l,
      id: l.id || l.leave_id || '',
      emp_id: empId,
      employee_id: empId,
      emp_name: l.emp_name || emp?.full_name || '',
      employee_code: l.employee_code || emp?.employee_code || '',
      office_id: l.office_id || emp?.office_id || '',
      leave_type: l.leave_type || 'CL',
      leave_applied_date: l.leave_applied_date || l.created_at || new Date().toISOString(),
      leave_start_from: startDate,
      leave_end_on: endDate,
      leave_dates: Array.isArray(l.leave_dates) ? l.leave_dates : null,
      start_date: startDate,
      end_date: endDate,
      no_of_leave: totalDays,
      total_days: totalDays,
      leave_reason: reasonText,
      reason: reasonText,
      leave_status: rawStatus,
      status: rawStatus,
      review_reason: reviewReason,
      admin_remarks: reviewReason,
      reviewed_at: l.reviewed_at ?? null,
      created_at: l.created_at || l.leave_applied_date || new Date().toISOString(),
    };
  };

  const normalizeOfficialDuty = (d: any, staffList: Employee[] = []): OfficialDutyRequest => {
    const empId = d.employee_id || d.emp_id || '';
    const emp = staffList.find((e) => e.id === empId);
    return {
      ...d,
      id: d.id || d.duty_id || d.official_duty_id || '',
      employee_id: empId,
      office_id: d.office_id || emp?.office_id || '',
      attendance_date: d.attendance_date || d.duty_date || new Date().toLocaleDateString('en-CA'),
      start_time: d.start_time || d.duty_start_time || null,
      end_time: d.end_time || d.duty_end_time || null,
      duration_minutes: Number(d.duration_minutes ?? d.duration ?? 0) || 0,
      destination: d.destination || d.location || 'Field Work',
      reason: d.reason || d.purpose || d.remarks || 'Official field visit',
      approval_status: (d.approval_status || d.status || 'pending') as any,
      admin_remarks: d.admin_remarks || d.remarks || d.rejection_reason || null,
      evidence_latitude: d.evidence_latitude ?? d.lat ?? null,
      evidence_longitude: d.evidence_longitude ?? d.lng ?? null,
    } as OfficialDutyRequest;
  };

  const normalizeUser = (u: any): AdminUser & Record<string, any> => ({
    ...u,
    id: u.id || u.user_id || u.emp_id || u.sub || 'usr-default',
    email: u.email || u.emp_email || '',
    full_name: u.full_name || u.emp_name || u.name || 'Administrator',
    emp_photo_url: u.emp_photo_url || u.photo_url || null,
    assigned_office_name: u.office_name || u.assigned_office_name || u.office?.office_name || '',
    assigned_office_code: u.office_code || u.assigned_office_code || u.office?.office_code || '',
    role: (u.role || u.user_role || 'admin') as any,
    status: (u.status || u.user_status || 'active') as any,
    assigned_office_ids: Array.from(
      new Set(
        (Array.isArray(u.assigned_office_ids)
          ? u.assigned_office_ids
          : u.office_id
            ? [u.office_id]
            : u.emp_official_id
              ? [u.emp_official_id]
              : u.office?.office_id
                ? [u.office.office_id]
                : u.office?.id
                  ? [u.office.id]
                  : []
        ).filter(Boolean)
      )
    ),
    created_at: u.created_at || new Date().toISOString(),
  });

  // Fetch all live data strictly from backend REST APIs
  const refreshData = async (force = true): Promise<void> => {
    if (!force && Date.now() - lastRefreshAtRef.current < 10000) {
      return;
    }
    if (inFlightRefreshRef.current) {
      return inFlightRefreshRef.current;
    }

    const run = (async () => {
    try {
      const todayIso = new Date().toLocaleDateString('en-CA');

      // Fetch independent resources in parallel to avoid sequential network waterfalls
      const [
        offRes,
        adminRes,
        empRes,
        sessRes,
        fwRes,
        leaveRes,
        holRes,
        annRes,
        auditRes,
      ] = await Promise.all([
        officesApi.getAll(),
        adminsApi.getAll(),
        employeesApi.getAll({ office_id: selectedOfficeId }),
        attendanceApi.getAllSessions({ office_id: selectedOfficeId, date: todayIso }),
        attendanceApi.getFieldWorkQueue({ office_id: selectedOfficeId, status: 'all' }),
        leavesApi.getAll({ office_id: selectedOfficeId }),
        holidaysApi.getAll({ office_id: selectedOfficeId }),
        announcementsApi.getAll({ office_id: selectedOfficeId }),
        isSuperAdmin
          ? auditLogsApi.getAll({ limit: 200 })
          : Promise.resolve({ data: null, error: null, status: 200 }),
      ]);

      // 1. Process offices
      const newOffices = extractArray<any>(offRes.data).map(normalizeOffice);
      setOffices(newOffices);

      // 2. Process admins
      const newAdmins = extractArray<AdminUser>(adminRes.data);
      setAdmins(newAdmins);

      // Create lookup sets of admin emails & IDs to strictly filter them out from employees
      const adminEmails = new Set(
        newAdmins.map((a) => (a.email || '').toLowerCase().trim()).filter(Boolean)
      );
      const adminIds = new Set(newAdmins.map((a) => a.id).filter(Boolean));

      // 3. Process employees for active office
      const rawEmps = extractArray<Employee>(empRes.data);

      // STRICT FILTER: Super Admin and Admins must NEVER be counted or listed as employees
      const staffOnly = rawEmps.filter((emp) => {
        const role = ((emp as any).role || '').toLowerCase();
        if (role === 'admin' || role === 'super_admin' || role === 'office_admin') {
          return false;
        }
        const email = (emp.email || '').toLowerCase().trim();
        if (
          email === 'superadmin@gov.in' ||
          email.startsWith('superadmin@') ||
          email.startsWith('admin@') ||
          adminEmails.has(email)
        ) {
          return false;
        }
        if (adminIds.has(emp.id)) {
          return false;
        }
        const name = (emp.full_name || '').toLowerCase().trim();
        if (
          name === 'super admin' ||
          name === 'administrator' ||
          name === 'system administrator' ||
          name.includes('super admin')
        ) {
          return false;
        }
        return true;
      });
      setEmployees(staffOnly);

      // 4. Process today's live attendance sessions (with GET /attendance/calendar today fallback)
      let newSessions = extractArray<any>(sessRes.data)
        .map((s) => normalizeSession(s, staffOnly))
        .filter((s) => !s.attendance_date || s.attendance_date.slice(0, 10) === todayIso);
      if (sessRes.error && staffOnly.length > 0) {
        const todayIso = new Date().toLocaleDateString('en-CA');
        const targetStaff =
          selectedOfficeId === 'all'
            ? staffOnly
            : staffOnly.filter((e) => e.office_id === selectedOfficeId);
        const calendarSessions: AttendanceSession[] = [];
        const batchSize = 8;
        for (let i = 0; i < targetStaff.length; i += batchSize) {
          const batch = targetStaff.slice(i, i + batchSize);
          const results = await Promise.all(
            batch.map((emp) =>
              attendanceApi
                .getCalendar(emp.id, todayIso, todayIso)
                .then((r) => ({ emp, r }))
                .catch(() => null)
            )
          );
          for (const item of results) {
            if (!item || item.r.error || !Array.isArray(item.r.data?.days)) continue;
            const dayRow = item.r.data.days[0];
            if (!dayRow) continue;
            calendarSessions.push(
              normalizeSession(
                {
                  ...dayRow,
                  emp_id: item.emp.id,
                  office_id: dayRow.actual_office_id || dayRow.office_id || item.emp.office_id,
                },
                staffOnly
              )
            );
          }
        }
        if (calendarSessions.length > 0) {
          newSessions = calendarSessions;
        }
      }
      setSessions(newSessions);

      // 6b. Process Field Work / Office Visit queue
      if (!fwRes.error && fwRes.data) {
        const fwRows = extractArray<any>(fwRes.data).map((d) => ({
          ...normalizeOfficialDuty(d, staffOnly),
          id: d.attendance_id || d.id || '',
          session_id: d.attendance_id || d.session_id || d.id,
          approval_status: (d.office_visit_review_status || d.approval_status || 'pending') as any,
          duration_minutes: Number(d.office_visit_duration ?? d.duration_minutes ?? 0),
          start_time: d.office_visit_start_at || d.start_time || d.check_in_at || '',
          end_time: d.office_visit_end_at || d.end_time || null,
          reason:
            d.reason ||
            [d.office_visit_start_reason, d.office_visit_end_reason]
              .filter(Boolean)
              .join(' — ') ||
            'Field Work / Office Visit',
          admin_remarks: d.office_visit_rejection_reason || d.admin_remarks || null,
        }));
        setOfficialDutyRequests(fwRows);
      } else {
        // Fallback: derive from today's attendance sessions
        const derivedFieldVisits: OfficialDutyRequest[] = newSessions
          .filter((s: any) =>
            Boolean(
              s.office_visit_start_at ||
                s.office_visit_end_at ||
                Number(s.office_visit_duration ?? 0) > 0 ||
                Number(s.approved_official_work_minutes ?? 0) > 0 ||
                Number(s.pending_official_work_minutes ?? 0) > 0
            )
          )
          .map((s: any) => ({
            id: s.id,
            session_id: s.id,
            employee_id: s.employee_id,
            office_id: s.office_id,
            attendance_date: s.attendance_date,
            reason:
              [s.office_visit_start_reason, s.office_visit_end_reason]
                .filter(Boolean)
                .join(' — ') || 'Field Work / Office Visit',
            destination: 'Field Visit',
            start_time: s.office_visit_start_at || s.check_in_time || s.created_at || '',
            end_time: s.office_visit_end_at || null,
            duration_minutes: Number(
              s.office_visit_duration ??
                s.approved_official_work_minutes ??
                s.pending_official_work_minutes ??
                0
            ),
            approval_status: (s.office_visit_review_status ||
              (Number(s.approved_official_work_minutes ?? 0) > 0 ? 'approved' : 'pending')) as any,
            admin_remarks: s.office_visit_rejection_reason || s.admin_remarks || null,
            evidence_latitude: s.office_visit_start_lat ?? s.check_in_latitude ?? null,
            evidence_longitude: s.office_visit_start_long ?? s.check_in_longitude ?? null,
            created_at: s.created_at || new Date().toISOString(),
          }));
        setOfficialDutyRequests(derivedFieldVisits);
      }

      // 5. Process leave requests
      const newLeaves = extractArray<any>(leaveRes.data).map((l) => normalizeLeave(l, staffOnly));
      setLeaveRequests(newLeaves);

      // 6. Process holidays
      const newHolidays = extractArray<any>(holRes.data).map(normalizeHoliday);
      setHolidays(newHolidays);

      // 7. Process announcements (Admin & Super Admin)
      if (annRes.data) {
        const cleanPdf = (v: any): string | null => {
          if (typeof v !== 'string') return null;
          const t = v.trim();
          return t && t.toLowerCase() !== 'null' && t.toLowerCase() !== 'undefined' ? t : null;
        };
        const normalizeAnnouncement = (a: any): Announcement => {
          const textVal = a.content ?? a.announcement_text ?? a.text ?? a.description ?? null;
          const pdfVal =
            cleanPdf(a.pdf_url) ??
            cleanPdf(a.announcement_PDF) ??
            cleanPdf(a.announcement_pdf) ??
            cleanPdf(a.pdf_base64);
          const hasText = Boolean(textVal && String(textVal).trim());
          const hasPdf = Boolean(pdfVal);
          return {
            ...a,
            id: a.id || a.announcement_id || '',
            title: a.title ?? a.announcement_title ?? '',
            announcement_title: a.announcement_title ?? a.title ?? '',
            content: hasText ? String(textVal) : null,
            announcement_text: hasText ? String(textVal) : null,
            pdf_url: pdfVal,
            announcement_PDF: pdfVal,
            pdf_base64: pdfVal,
            type: hasText && hasPdf ? 'both' : hasPdf ? 'pdf' : 'text',
            office_id: a.office_id ?? null,
            created_at: a.created_at || new Date().toISOString(),
          };
        };
        setAnnouncements(extractArray<any>(annRes.data).map(normalizeAnnouncement));
      }

      // 8. Process audit logs (Super Admin only)
      if (isSuperAdmin) {
        if (auditRes.data) {
          setAuditLogs(extractArray<AuditLog>(auditRes.data));
        }
      } else {
        setAuditLogs([]);
      }

      lastRefreshAtRef.current = Date.now();
      setLastUpdated(new Date());
    } catch (err) {
      console.warn('[AppContext] API synchronization notice:', err);
    } finally {
      inFlightRefreshRef.current = null;
    }
    })();

    inFlightRefreshRef.current = run;
    return run;
  };

  // On mount: wipe legacy localStorage mock data and authenticate via Bearer token with backend /auth/me
  const fetchSessionsByDate = async (dateIso: string): Promise<AttendanceSession[]> => {
    const sessRes = await attendanceApi.getAllSessions({
      office_id: selectedOfficeId,
      date: dateIso,
    });
    let list = extractArray<any>(sessRes.data)
      .map((s) => normalizeSession(s, employees))
      .filter((s) => !s.attendance_date || s.attendance_date.slice(0, 10) === dateIso);
    if ((sessRes.error || list.length === 0) && employees.length > 0) {
      const targetStaff =
        selectedOfficeId === 'all'
          ? employees
          : employees.filter((e) => e.office_id === selectedOfficeId);
      const calendarSessions: AttendanceSession[] = [];
      const batchSize = 8;
      for (let i = 0; i < targetStaff.length; i += batchSize) {
        const batch = targetStaff.slice(i, i + batchSize);
        const results = await Promise.all(
          batch.map((emp) =>
            attendanceApi
              .getCalendar(emp.id, dateIso, dateIso)
              .then((r) => ({ emp, r }))
              .catch(() => null)
          )
        );
        for (const item of results) {
          if (!item || item.r.error || !Array.isArray(item.r.data?.days)) continue;
          const dayRow = item.r.data.days[0];
          if (!dayRow) continue;
          calendarSessions.push(
            normalizeSession(
              {
                ...dayRow,
                emp_id: item.emp.id,
                office_id: dayRow.actual_office_id || dayRow.office_id || item.emp.office_id,
              },
              employees
            )
          );
        }
      }
      if (calendarSessions.length > 0) {
        list = calendarSessions;
      }
    }
    if (selectedOfficeId === 'all') return list;
    const empOfficeMap = new Map(employees.map((e) => [e.id, e.office_id]));
    return list.filter(
      (s) => s.office_id === selectedOfficeId || empOfficeMap.get(s.employee_id) === selectedOfficeId
    );
  };

  useEffect(() => {
    // Clean up any legacy localStorage mock keys
    [
      'tjb_offices',
      'tjb_admins',
      'tjb_employees',
      'tjb_sessions',
      'tjb_leaves',
      'tjb_duties',
      'tjb_corrections',
      'tjb_audit_logs',
      'tjb_holidays',
      'tjb_auth_user',
    ].forEach((k) => {
      try {
        localStorage.removeItem(k);
      } catch {}
    });

    const token = getAuthToken();
    if (token) {
      authApi
        .getMe()
        .then((res) => {
          const raw = res.data?.user || res.data?.data?.user || res.data?.data;
          if (raw) {
            const user = normalizeUser(raw);
            if (user.role === ('employee' as any)) {
              clearAuthToken();
              setCurrentUser(null);
            } else {
              setCurrentUser(user);
              if (user.role === 'admin' && user.assigned_office_ids?.length > 1) {
                setSelectedOfficeId('all');
              } else if (user.role === 'admin' && user.assigned_office_ids?.length === 1) {
                setSelectedOfficeId(user.assigned_office_ids[0]);
              } else {
                setSelectedOfficeId('all');
              }
            }
          } else {
            clearAuthToken();
            setCurrentUser(null);
          }
        })
        .catch(() => {
          clearAuthToken();
          setCurrentUser(null);
        })
        .finally(() => {
          setIsLoading(false);
        });
    } else {
      setIsLoading(false);
    }
  }, []);

  // When authenticated user or office filter changes, refresh live data from backend
  useEffect(() => {
    if (currentUser) {
      refreshData();
    }
  }, [currentUser, selectedOfficeId]);

  // Periodic ticker for live attendance sync (silent background refresh)
  useEffect(() => {
    if (!currentUser) return;
    const interval = setInterval(() => {
      setSuppressGlobalLoader(true);
      refreshData().finally(() => setSuppressGlobalLoader(false));
    }, 25000);
    return () => clearInterval(interval);
  }, [currentUser, selectedOfficeId]);

  // Real Login directly via backend REST API
  const login = async (
    email: string,
    password?: string,
    requestedRole?: 'admin' | 'super_admin'
  ): Promise<{ success: boolean; error?: string; requiresOtp?: boolean; email?: string }> => {
    const trimmed = email.trim();

    try {
      // Authenticate directly against backend REST API
      const res = await authApi.login({ email: trimmed, password });

      if (
        res.status === 403 &&
        (res.data?.requires_otp_verification || res.data?.code === 'EMAIL_NOT_VERIFIED')
      ) {
        return {
          success: false,
          requiresOtp: true,
          email: res.data?.email || trimmed,
          error:
            res.error ||
            'Email verification required. Please enter the OTP sent to your email.',
        };
      }

      if (res.error || !res.data) {
        return {
          success: false,
          error: res.error || 'Invalid email or password. Please verify your credentials.',
        };
      }

      if (res.data?.success && res.data?.user) {
        const rawUser = res.data.user;
        const user = normalizeUser({
          ...rawUser,
          role: rawUser.role || requestedRole || 'admin',
        });

        if (user.role === ('employee' as any)) {
          return {
            success: false,
            error: 'Access Denied: The Web Portal is strictly for Administrators. Employees must use the Mobile App.',
          };
        }

        const token = res.data.token;
        if (token) {
          setAuthToken(token);
        }
        setCurrentUser(user);

        if (user.role === 'admin' && user.assigned_office_ids?.length > 1) {
          setSelectedOfficeId('all');
        } else if (user.role === 'admin' && user.assigned_office_ids?.length === 1) {
          setSelectedOfficeId(user.assigned_office_ids[0]);
        } else {
          setSelectedOfficeId('all');
        }

        return { success: true };
      }

      return {
        success: false,
        error: res.error || 'Authentication failed. Please check your credentials.',
      };
    } catch (err: any) {
      return {
        success: false,
        error: err?.message || 'Failed to reach authentication server.',
      };
    }
  };

  // Logout
  const logout = () => {
    authApi.logout().catch(() => {});
    clearAuthToken();
    setCurrentUser(null);
    setOffices([]);
    setAdmins([]);
    setEmployees([]);
    setSessions([]);
    setLeaveRequests([]);
    setOfficialDutyRequests([]);
    setCorrections([]);
    setHolidays([]);
    setAuditLogs([]);
  };

  // ===========================================================================
  // REAL API ACTIONS (NO LOCAL STORAGE CACHING)
  // ===========================================================================

  const addEmployee = async (
    empData: Omit<Employee, 'id' | 'created_at'> &
      Record<string, any> & { photoFile?: File | null; password?: string }
  ): Promise<CreateAccountResult> => {
    const empCode = (empData.employee_code || '').trim().toUpperCase();
    const phone = (empData.emp_phone || empData.mobile_number || '').trim() || null;
    const locality = empData.emp_locality?.trim() || null;
    const city = empData.emp_city?.trim() || null;
    const state = empData.emp_state?.trim() || null;
    const fullAddress =
      empData.residential_address?.trim() ||
      [locality, city, state, empData.emp_pin].filter(Boolean).join(', ') ||
      null;
    const targetOfficeId = empData.emp_official_id || empData.office_id;

    const jsonPayload = {
      full_name: empData.full_name.trim(),
      emp_name: empData.full_name.trim(),
      email: empData.email.trim().toLowerCase(),
      emp_email: empData.email.trim().toLowerCase(),
      emp_desig: (empData.emp_desig || empData.designation || '').trim() || null,
      designation: (empData.emp_desig || empData.designation || '').trim() || undefined,
      mobile_number: phone,
      emp_phone: phone,
      employee_code: empCode,
      office_id: targetOfficeId,
      emp_official_id: targetOfficeId,
      emp_locality: locality,
      emp_city: city,
      emp_state: state,
      emp_pin: empData.emp_pin ?? null,
      residential_address: fullAddress,
      date_of_birth: empData.emp_DOB || empData.date_of_birth || null,
      emp_DOB: empData.emp_DOB || empData.date_of_birth || null,
      emp_DOJ: empData.emp_DOJ || null,
      emp_photo_url: empData.emp_photo_url?.trim() || null,
      password: empData.password?.trim() || undefined,
      role: 'employee',
      ...(empData.otp ? { otp: empData.otp } : {}),
      ...(empData.verification_token ? { verification_token: empData.verification_token } : {}),
      ...(Array.isArray(empData.leave_entitlements) && empData.leave_entitlements.length > 0
        ? { leave_entitlements: empData.leave_entitlements }
        : {}),
    };

    let requestBody: any = jsonPayload;
    if (empData.photoFile) {
      const fd = new FormData();
      Object.entries(jsonPayload).forEach(([key, val]) => {
        if (val !== undefined && val !== null && val !== '') {
          fd.append(key, Array.isArray(val) ? JSON.stringify(val) : String(val));
        }
      });
      fd.append('photo', empData.photoFile, empData.photoFile.name);
      requestBody = fd;
    }

    const res = await employeesApi.create(requestBody);

    if (res.error) {
      appAlert(`Failed to add employee: ${res.error}`);
      return { success: false };
    }

    await refreshData();
    return {
      success: true,
      otpRequired: Boolean(res.data?.otp_required),
      emailVerified: Boolean(res.data?.email_verified),
      otpSent: res.data?.otp_sent !== false,
      otpExpiresAt: res.data?.otp_expires_at ?? null,
      otpError: res.data?.otp_error ?? null,
      email: jsonPayload.email,
    };
  };

  const updateEmployee = async (
    id: string,
    empData: Partial<Employee> & Record<string, any> & { photoFile?: File | null }
  ): Promise<boolean> => {
    let requestBody: any = empData;
    if (empData.photoFile) {
      const { photoFile, ...rest } = empData;
      const fd = new FormData();
      Object.entries(rest).forEach(([key, val]) => {
        if (val !== undefined && val !== null && val !== '') {
          fd.append(key, Array.isArray(val) ? JSON.stringify(val) : String(val));
        }
      });
      fd.append('photo', photoFile, photoFile.name);
      requestBody = fd;
    }

    const res = await employeesApi.update(id, requestBody);
    if (res.error) {
      appAlert(`Failed to update employee: ${res.error}`);
      return false;
    }
    await refreshData();
    return true;
  };

  const toggleEmployeeStatus = async (id: string): Promise<boolean> => {
    const emp = employees.find((e) => e.id === id);
    const nextStatus = emp?.status === 'active' ? 'inactive' : 'active';
    const res = await employeesApi.toggleStatus(id, nextStatus);
    if (res.error) {
      appAlert(`Failed to update employee status: ${res.error}`);
      return false;
    }
    await refreshData();
    return true;
  };

  const addAdmin = async (
    adminData: Omit<AdminUser, 'id' | 'created_at'> & {
      employee_code?: string;
      office_id?: string;
      emp_official_id?: string;
      emp_phone?: string;
      emp_locality?: string;
      emp_city?: string;
      emp_state?: string;
      emp_pin?: number | null;
      emp_DOB?: string | null;
      emp_DOJ?: string | null;
      emp_photo_url?: string | null;
      photoFile?: File | null;
      password?: string;
      otp?: string;
      verification_token?: string;
    }
  ): Promise<CreateAccountResult> => {
    const targetOfficeId =
      adminData.emp_official_id ||
      adminData.office_id ||
      (Array.isArray(adminData.assigned_office_ids) ? adminData.assigned_office_ids[0] : '') ||
      '';
    const empCode = (adminData.employee_code || '').trim().toUpperCase();
    const initialPassword = adminData.password?.trim() || '';
    const phone = adminData.emp_phone?.trim() || null;
    const locality = adminData.emp_locality?.trim() || null;
    const city = adminData.emp_city?.trim() || null;
    const state = adminData.emp_state?.trim() || null;
    const fullAddress = [locality, city, state, adminData.emp_pin].filter(Boolean).join(', ') || undefined;

    const jsonPayload = {
      full_name: adminData.full_name.trim(),
      emp_name: adminData.full_name.trim(),
      email: adminData.email.trim().toLowerCase(),
      emp_email: adminData.email.trim().toLowerCase(),
      password: initialPassword,
      initial_password: initialPassword,
      role: 'admin',
      office_id: targetOfficeId || undefined,
      emp_official_id: targetOfficeId || undefined,
      assigned_office_ids:
        Array.isArray(adminData.assigned_office_ids) && adminData.assigned_office_ids.length > 0
          ? adminData.assigned_office_ids
          : targetOfficeId
            ? [targetOfficeId]
            : [],
      employee_code: empCode,
      mobile_number: phone,
      emp_phone: phone,
      emp_locality: locality,
      emp_city: city,
      emp_state: state,
      emp_pin: adminData.emp_pin ?? null,
      residential_address: fullAddress,
      date_of_birth: adminData.emp_DOB || null,
      emp_DOB: adminData.emp_DOB || null,
      emp_DOJ: adminData.emp_DOJ || null,
      emp_photo_url: adminData.emp_photo_url?.trim() || null,
      designation: 'Office Admin',
      ...(adminData.otp ? { otp: adminData.otp } : {}),
      ...(adminData.verification_token ? { verification_token: adminData.verification_token } : {}),
    };

    let requestBody: any = jsonPayload;
    if (adminData.photoFile) {
      const fd = new FormData();
      Object.entries(jsonPayload).forEach(([key, val]) => {
        if (val !== undefined && val !== null && val !== '') {
          fd.append(key, Array.isArray(val) ? JSON.stringify(val) : String(val));
        }
      });
      fd.append('photo', adminData.photoFile, adminData.photoFile.name);
      requestBody = fd;
    }

    const res = await employeesApi.create(requestBody);

    if (res.error) {
      appAlert(`Failed to create admin: ${res.error}`);
      return { success: false };
    }

    await refreshData();
    return {
      success: true,
      otpRequired: Boolean(res.data?.otp_required),
      emailVerified: Boolean(res.data?.email_verified),
      otpSent: res.data?.otp_sent !== false,
      otpExpiresAt: res.data?.otp_expires_at ?? null,
      otpError: res.data?.otp_error ?? null,
      email: jsonPayload.email,
    };
  };

  const updateAdmin = async (
    id: string,
    adminData: Partial<AdminUser> & { photoFile?: File | null }
  ): Promise<boolean> => {
    let requestBody: any = adminData;
    if (adminData.photoFile) {
      const { photoFile, ...rest } = adminData;
      const fd = new FormData();
      Object.entries(rest).forEach(([key, val]) => {
        if (val !== undefined && val !== null && val !== '') {
          fd.append(key, Array.isArray(val) ? JSON.stringify(val) : String(val));
        }
      });
      fd.append('photo', photoFile, photoFile.name);
      requestBody = fd;
    }
    const res = await adminsApi.update(id, requestBody);
    if (res.error) {
      appAlert(`Failed to update admin: ${res.error}`);
      return false;
    }
    await refreshData();
    return true;
  };

  const toggleAdminStatus = async (id: string): Promise<boolean> => {
    const admin = admins.find((a) => a.id === id);
    const nextStatus = admin?.status === 'active' ? 'inactive' : 'active';
    const res = await adminsApi.toggleStatus(id, nextStatus);
    if (res.error) {
      appAlert(`Failed to update admin status: ${res.error}`);
      return false;
    }
    await refreshData();
    return true;
  };

  const to24HourHHMM = (raw?: string | null, fallback = '13:00'): string => {
    if (!raw) return fallback;
    const trimmed = String(raw).trim();
    if (!trimmed) return fallback;
    const m24 = trimmed.match(/^(\d{1,2}):(\d{2})(?::\d{2})?$/);
    if (m24 && !/[ap]m/i.test(trimmed)) {
      const h = parseInt(m24[1], 10);
      const min = parseInt(m24[2], 10);
      if (h >= 0 && h <= 23 && min >= 0 && min <= 59) {
        return `${String(h).padStart(2, '0')}:${String(min).padStart(2, '0')}`;
      }
    }
    const m12 = trimmed.match(/^(\d{1,2}):(\d{2})\s*([ap]m)$/i);
    if (m12) {
      let h = parseInt(m12[1], 10) % 12;
      const min = parseInt(m12[2], 10);
      if (m12[3].toUpperCase() === 'PM') h += 12;
      if (min >= 0 && min <= 59) {
        return `${String(h).padStart(2, '0')}:${String(min).padStart(2, '0')}`;
      }
    }
    return fallback;
  };

  const addOffice = async (officeData: any): Promise<boolean> => {
    const rawPin = officeData.office_pin || officeData.pin;
    const cleanPayload = {
      office_name: (officeData.office_name || officeData.name || '').trim(),
      name: (officeData.office_name || officeData.name || '').trim(),
      office_code: (officeData.office_code || officeData.code || '').trim().toUpperCase(),
      code: (officeData.office_code || officeData.code || '').trim().toUpperCase(),
      office_locality: (officeData.office_locality || officeData.locality || '').trim(),
      office_city: (officeData.office_city || officeData.city || '').trim(),
      office_state: (officeData.office_state || officeData.state || '').trim(),
      office_pin: rawPin !== undefined && rawPin !== null && String(rawPin).trim() !== ''
        ? parseInt(String(rawPin).replace(/\D/g, ''), 10)
        : undefined,
      latitude: Number(officeData.latitude ?? officeData.office_lat),
      office_lat: Number(officeData.latitude ?? officeData.office_lat),
      longitude: Number(officeData.longitude ?? officeData.office_long),
      office_long: Number(officeData.longitude ?? officeData.office_long),
      geofence_radius: Number(officeData.geofence_radius ?? officeData.radius_meters ?? 100),
      radius_meters: Number(officeData.radius_meters ?? officeData.geofence_radius ?? 100),
      office_start_time: toIst24HourHHMM(officeData.office_start_time || officeData.shift_start_time, 10, 0),
      shift_start_time: to12HourDisplay(officeData.shift_start_time || officeData.office_start_time, 10, 0, 'AM'),
      office_end_time: toIst24HourHHMM(officeData.office_end_time || officeData.shift_end_time, 17, 30),
      shift_end_time: to12HourDisplay(officeData.shift_end_time || officeData.office_end_time, 5, 30, 'PM'),
      break_allowence: 60,
      standard_break_allowance_minutes: 60,
      break_start_time: to24HourHHMM(officeData.break_start_time, '13:00'),
      break_end_time: to24HourHHMM(officeData.break_end_time, '14:00'),
      office_grace_period: Number(officeData.office_grace_period ?? officeData.grace_period ?? officeData.break_grace_period_minutes ?? 15),
      break_grace_period_minutes: Number(officeData.break_grace_period_minutes ?? officeData.grace_period ?? 15),
      address: (officeData.address || `${officeData.office_locality || ''}, ${officeData.office_city || ''}, ${officeData.office_state || ''} - ${rawPin || ''}`).trim(),
    };

    const res = await officesApi.create(cleanPayload);
    if (res.error) {
      appAlert(`Failed to create office: ${res.error}`);
      return false;
    }
    await refreshData();
    return true;
  };

  const deleteOffice = async (officeId: string): Promise<boolean> => {
    const res = await officesApi.delete(officeId);
    if (res.error) {
      appAlert(`Failed to delete office: ${res.error}`);
      return false;
    }
    await refreshData();
    return true;
  };

  const updateOfficeCalibration = async (
    officeId: string,
    data: any
  ): Promise<boolean> => {
    const rawPin = data.office_pin || data.pin;
    const cleanPayload = {
      office_name: (data.office_name || data.name || '').trim(),
      name: (data.office_name || data.name || '').trim(),
      office_code: (data.office_code || data.code || '').trim().toUpperCase(),
      code: (data.office_code || data.code || '').trim().toUpperCase(),
      office_locality: (data.office_locality || data.locality || '').trim(),
      office_city: (data.office_city || data.city || '').trim(),
      office_state: (data.office_state || data.state || '').trim(),
      office_pin: rawPin !== undefined && rawPin !== null && String(rawPin).trim() !== ''
        ? parseInt(String(rawPin).replace(/\D/g, ''), 10)
        : undefined,
      latitude: Number(data.latitude ?? data.office_lat),
      office_lat: Number(data.latitude ?? data.office_lat),
      longitude: Number(data.longitude ?? data.office_long),
      office_long: Number(data.longitude ?? data.office_long),
      geofence_radius: Number(data.geofence_radius ?? data.radius_meters ?? 100),
      radius_meters: Number(data.radius_meters ?? data.geofence_radius ?? 100),
      office_start_time: toIst24HourHHMM(data.office_start_time || data.shift_start_time, 10, 0),
      shift_start_time: to12HourDisplay(data.shift_start_time || data.office_start_time, 10, 0, 'AM'),
      office_end_time: toIst24HourHHMM(data.office_end_time || data.shift_end_time, 17, 30),
      shift_end_time: to12HourDisplay(data.shift_end_time || data.office_end_time, 5, 30, 'PM'),
      break_allowence: 60,
      standard_break_allowance_minutes: 60,
      ...(data.break_start_time && data.break_end_time
        ? {
            break_start_time: to24HourHHMM(data.break_start_time, '13:00'),
            break_end_time: to24HourHHMM(data.break_end_time, '14:00'),
          }
        : {}),
      office_grace_period: Number(data.office_grace_period ?? data.grace_period ?? data.break_grace_period_minutes ?? 15),
      break_grace_period_minutes: Number(data.break_grace_period_minutes ?? data.grace_period ?? 15),
      address: (data.address || `${data.office_locality || ''}, ${data.office_city || ''}, ${data.office_state || ''} - ${rawPin || ''}`).trim(),
    };

    const res = await officesApi.updateCalibration(officeId, cleanPayload);
    if (res.error) {
      appAlert(`Failed to update office calibration: ${res.error}`);
      return false;
    }
    await refreshData();
    return true;
  };

  const buildHolidayPayload = (holidayData: Partial<Holiday>) => {
    const dateStr = (holidayData.holiday_date || '').trim();
    const reasonVal = (holidayData.holiday_reason || holidayData.holiday_name || '').trim();
    const officeIds = Array.isArray(holidayData.office_ids)
      ? Array.from(new Set(holidayData.office_ids.filter(Boolean)))
      : holidayData.office_id
        ? [holidayData.office_id]
        : [];

    return {
      holiday_date: dateStr,
      holiday_reason: reasonVal,
      office_ids: officeIds,
    };
  };

  const addHoliday = async (holidayData: Omit<Holiday, 'id' | 'created_at'>): Promise<boolean> => {
    const res = await holidaysApi.create(buildHolidayPayload(holidayData));
    if (res.error) {
      appAlert(`Failed to add holiday: ${res.error}`);
      return false;
    }
    await refreshData();
    return true;
  };

  const updateHoliday = async (id: string, holidayData: Partial<Holiday>): Promise<boolean> => {
    const res = await holidaysApi.update(id, buildHolidayPayload(holidayData));
    if (res.error) {
      appAlert(`Failed to update holiday: ${res.error}`);
      return false;
    }
    await refreshData();
    return true;
  };

  const deleteHoliday = async (id: string): Promise<boolean> => {
    const res = await holidaysApi.delete(id);
    if (res.error) {
      appAlert(`Failed to remove holiday: ${res.error}`);
      return false;
    }
    await refreshData();
    return true;
  };

  const addAnnouncement = async (
    announcementData: Omit<Announcement, 'id' | 'created_at'> & { pdfFile?: File | null }
  ): Promise<boolean> => {
    const titleVal = (announcementData.announcement_title || announcementData.title || '').trim();
    const textVal = announcementData.announcement_text ?? announcementData.content ?? null;
    const rawPdfVal =
      announcementData.announcement_PDF ??
      announcementData.pdf_url ??
      announcementData.pdf_base64 ??
      null;
    const pdfValStr = rawPdfVal ? String(rawPdfVal).trim() : '';
    const cleanPdfVal =
      pdfValStr &&
      pdfValStr.toLowerCase() !== 'null' &&
      pdfValStr.toLowerCase() !== 'undefined'
        ? pdfValStr
        : null;
    const targetType =
      announcementData.target_type ||
      (Array.isArray(announcementData.emp_ids) && announcementData.emp_ids.length > 0
        ? 'employee'
        : 'office');
    const empIds = Array.isArray(announcementData.emp_ids)
      ? announcementData.emp_ids.filter(Boolean)
      : announcementData.emp_id
        ? [announcementData.emp_id]
        : [];
    const targetScope =
      announcementData.target_scope ||
      (targetType === 'employee' ? 'employees' : targetType === 'all' ? 'all_employees' : 'office');
    const firstTargetEmp = empIds.length > 0 ? employees.find((e) => e.id === empIds[0]) : undefined;
    const rawOfficeId = announcementData.office_id;
    const validOfficeId =
      rawOfficeId && rawOfficeId !== 'all'
        ? rawOfficeId
        : firstTargetEmp?.office_id || offices[0]?.id || '';

    if (!validOfficeId) {
      appAlert('Please select a valid target office.');
      return false;
    }
    if (targetType === 'employee' && empIds.length === 0) {
      appAlert('Please select at least one target employee.');
      return false;
    }

    let requestBody: any;
    if (announcementData.pdfFile) {
      const fd = new FormData();
      fd.append('title', titleVal);
      fd.append('announcement_title', titleVal);
      if (textVal && String(textVal).trim()) {
        fd.append('text', String(textVal).trim());
        fd.append('announcement_text', String(textVal).trim());
      }
      fd.append('office_id', validOfficeId);
      fd.append('target_scope', targetScope);
      fd.append('target_type', targetType);
      if (targetType === 'employee') {
        fd.append('target_emp_ids', JSON.stringify(empIds));
        fd.append('emp_ids', JSON.stringify(empIds));
        if (empIds[0]) fd.append('emp_id', empIds[0]);
      }
      fd.append('pdf', announcementData.pdfFile, announcementData.pdfFile.name);
      requestBody = fd;
    } else {
      requestBody = {
        title: titleVal,
        announcement_title: titleVal,
        text: textVal ? String(textVal).trim() : null,
        announcement_text: textVal ? String(textVal).trim() : null,
        ...(cleanPdfVal ? { announcement_PDF: cleanPdfVal } : {}),
        office_id: validOfficeId,
        target_scope: targetScope,
        target_type: targetType,
        ...(targetType === 'employee'
          ? { target_emp_ids: empIds, emp_ids: empIds, emp_id: empIds[0] || null }
          : {}),
      };
    }

    const res = await announcementsApi.create(requestBody);
    if (res.error) {
      appAlert(`Failed to publish announcement: ${res.error}`);
      return false;
    }
    await refreshData();
    return true;
  };

  const updateAnnouncement = async (
    id: string,
    announcementData: Partial<Announcement> & { pdfFile?: File | null }
  ): Promise<boolean> => {
    const targetType = announcementData.target_type;
    const empIds = Array.isArray(announcementData.emp_ids)
      ? announcementData.emp_ids.filter(Boolean)
      : announcementData.emp_id
        ? [announcementData.emp_id]
        : [];

    let requestBody: any;
    if (announcementData.pdfFile) {
      const fd = new FormData();
      const titleVal = announcementData.announcement_title ?? announcementData.title;
      if (titleVal !== undefined) {
        fd.append('title', String(titleVal).trim());
        fd.append('announcement_title', String(titleVal).trim());
      }
      const textVal = announcementData.announcement_text ?? announcementData.content;
      if (textVal !== undefined && textVal !== null && String(textVal).trim()) {
        fd.append('message', String(textVal).trim());
        fd.append('announcement_text', String(textVal).trim());
      }
      if (targetType) fd.append('target_type', targetType);
      if (targetType === 'office' && announcementData.office_id) {
        fd.append('office_id', announcementData.office_id);
      } else if (targetType === 'employee' && empIds.length > 0) {
        fd.append('emp_ids', JSON.stringify(empIds));
        fd.append('emp_id', empIds[0]);
      } else if (!targetType && announcementData.office_id) {
        fd.append('office_id', announcementData.office_id);
      }
      fd.append('pdf', announcementData.pdfFile, announcementData.pdfFile.name);
      requestBody = fd;
    } else {
      const payload: Record<string, any> = {};
      const titleVal = announcementData.announcement_title ?? announcementData.title;
      if (titleVal !== undefined) {
        payload.title = String(titleVal).trim();
        payload.announcement_title = String(titleVal).trim();
      }

      if (announcementData.announcement_text !== undefined || announcementData.content !== undefined) {
        const textVal = announcementData.announcement_text ?? announcementData.content;
        payload.message = textVal ? String(textVal).trim() : null;
        payload.announcement_text = textVal ? String(textVal).trim() : null;
      }

      if (
        announcementData.announcement_PDF !== undefined ||
        announcementData.pdf_url !== undefined ||
        announcementData.pdf_base64 !== undefined
      ) {
        const pdfVal =
          announcementData.announcement_PDF ??
          announcementData.pdf_url ??
          announcementData.pdf_base64;
        payload.announcement_PDF = pdfVal ? String(pdfVal).trim() : null;
      }

      if (targetType !== undefined) {
        payload.target_type = targetType;
        payload.office_id = targetType === 'office' ? announcementData.office_id || null : null;
        if (targetType === 'employee') {
          payload.emp_ids = empIds;
          payload.emp_id = empIds[0] || null;
        }
      } else if (announcementData.office_id !== undefined) {
        payload.office_id = announcementData.office_id;
      }
      requestBody = payload;
    }

    const res = await announcementsApi.update(id, requestBody);
    if (res.error) {
      appAlert(`Failed to update announcement: ${res.error}`);
      return false;
    }
    await refreshData();
    return true;
  };

  const deleteAnnouncement = async (id: string): Promise<boolean> => {
    const res = await announcementsApi.delete(id);
    if (res.error) {
      appAlert(`Failed to delete announcement: ${res.error}`);
      return false;
    }
    await refreshData();
    return true;
  };

  const updateProfile = async (profileData: {
    full_name: string;
    emp_phone?: string;
    emp_locality?: string;
    emp_city?: string;
    emp_state?: string;
    emp_pin?: number | null;
    emp_DOB?: string | null;
    photoFile?: File | null;
    photoPreviewUrl?: string | null;
  }): Promise<boolean> => {
    if (!currentUser || isSuperAdmin) return false;
    const payload = {
      full_name: profileData.full_name.trim(),
      emp_name: profileData.full_name.trim(),
      mobile_number: profileData.emp_phone?.trim() || null,
      emp_phone: profileData.emp_phone?.trim() || null,
      emp_locality: profileData.emp_locality?.trim() || null,
      emp_city: profileData.emp_city?.trim() || null,
      emp_state: profileData.emp_state?.trim() || null,
      emp_pin: profileData.emp_pin ?? null,
      date_of_birth: profileData.emp_DOB || null,
      emp_DOB: profileData.emp_DOB || null,
    };

    let requestBody: any = payload;
    if (profileData.photoFile) {
      const fd = new FormData();
      Object.entries(payload).forEach(([key, val]) => {
        if (val !== undefined && val !== null && val !== '') {
          fd.append(key, String(val));
        }
      });
      fd.append('photo', profileData.photoFile, profileData.photoFile.name);
      requestBody = fd;
    }

    const res = await employeesApi.update(currentUser.id, requestBody);
    if (res.error) {
      appAlert(`Failed to update profile: ${res.error}`);
      return false;
    }

    const resData = res.data as any;
    const updatedPhotoUrl =
      resData?.employee?.emp_photo_url ||
      resData?.user?.emp_photo_url ||
      resData?.emp_photo_url ||
      profileData.photoPreviewUrl ||
      undefined;

    setCurrentUser((prev) =>
      prev
        ? {
            ...prev,
            ...payload,
            full_name: payload.full_name,
            ...(updatedPhotoUrl ? { emp_photo_url: updatedPhotoUrl } : {}),
          }
        : prev
    );
    return true;
  };

  const approveLeave = async (leaveId: string): Promise<boolean> => {
    const res = await leavesApi.review(leaveId, 'approved');
    if (res.error) {
      appAlert(`Failed to approve leave: ${res.error}`);
      return false;
    }
    await refreshData();
    return true;
  };

  const rejectLeave = async (leaveId: string, rejectionReason: string): Promise<boolean> => {
    if (!rejectionReason.trim()) {
      appAlert('Rejection reason is mandatory.');
      return false;
    }
    const res = await leavesApi.review(leaveId, 'rejected', rejectionReason.trim());
    if (res.error) {
      appAlert(`Failed to reject leave: ${res.error}`);
      return false;
    }
    await refreshData();
    return true;
  };

  const cancelLeave = async (leaveId: string, reason?: string): Promise<boolean> => {
    const res = await leavesApi.cancel(leaveId, reason?.trim() || undefined);
    if (res.error) {
      appAlert(`Failed to cancel leave: ${res.error}`);
      return false;
    }
    await refreshData();
    return true;
  };

  const approveOfficialDuty = async (dutyId: string, _remarks?: string): Promise<boolean> => {
    const res = await attendanceApi.reviewFieldWork(dutyId, 'approved');
    if (res.error) {
      appAlert(`Failed to verify field work: ${res.error}`);
      return false;
    }
    await refreshData();
    return true;
  };

  const rejectOfficialDuty = async (dutyId: string, rejectionReason: string): Promise<boolean> => {
    if (!rejectionReason.trim()) {
      appAlert('Rejection reason is mandatory.');
      return false;
    }
    const res = await attendanceApi.reviewFieldWork(dutyId, 'rejected', rejectionReason.trim());
    if (res.error) {
      appAlert(`Failed to reject field work: ${res.error}`);
      return false;
    }
    await refreshData();
    return true;
  };

  const approveCorrection = async (_corrId: string, _remarks?: string): Promise<boolean> => {
    appAlert('Correction approval endpoint is not enabled on this backend.');
    return false;
  };

  const rejectCorrection = async (_corrId: string, _rejectionReason: string): Promise<boolean> => {
    appAlert('Correction approval endpoint is not enabled on this backend.');
    return false;
  };

  const overrideAttendanceSession = async (
    _sessionId: string | null,
    overrides: {
      employee_id?: string;
      office_id?: string;
      attendance_date?: string;
      check_in_time?: string | null;
      check_out_time?: string | null;
      active_status?: AttendanceSession['active_status'] | 'absent' | 'on_leave';
      status?: 'working' | 'on_break' | 'on_official_work' | 'checked_out' | 'absent' | 'on_leave';
      leave_type?: string;
      leave_reason?: string;
      office_working_minutes?: number;
      approved_official_work_minutes?: number;
      confirmed_working_minutes?: number;
      actual_break_minutes?: number;
      admin_remarks: string;
    }
  ): Promise<boolean> => {
    const res = await attendanceApi.upsertOverride(overrides);
    if (res.error) {
      appAlert(`Failed to override attendance record: ${res.error}`);
      return false;
    }
    await refreshData();
    return true;
  };

  // Filtered views based on selected office
  const filteredEmployees = useMemo(() => {
    if (selectedOfficeId === 'all') {
      if (!isSuperAdmin && currentUser?.assigned_office_ids?.length) {
        return employees.filter((e) =>
          currentUser.assigned_office_ids.includes((e as any).emp_official_id || e.office_id)
        );
      }
      return employees;
    }
    return employees.filter(
      (e) => ((e as any).emp_official_id || e.office_id) === selectedOfficeId
    );
  }, [employees, selectedOfficeId, isSuperAdmin, currentUser]);

  const filteredSessions = useMemo(() => {
    const staffEmpIds = new Set(filteredEmployees.map((e) => e.id));
    const base = selectedOfficeId === 'all' ? sessions : sessions.filter((s) => s.office_id === selectedOfficeId);
    return base.filter((s) => staffEmpIds.has(s.employee_id));
  }, [sessions, selectedOfficeId, filteredEmployees]);

  const filteredLeaveRequests = useMemo(() => {
    const staffEmpIds = new Set(filteredEmployees.map((e) => e.id));
    const base = selectedOfficeId === 'all' ? leaveRequests : leaveRequests.filter((l) => l.office_id === selectedOfficeId);
    return base.filter((l) => staffEmpIds.has(l.employee_id));
  }, [leaveRequests, selectedOfficeId, filteredEmployees]);

  const filteredOfficialDutyRequests = useMemo(() => {
    const staffEmpIds = new Set(filteredEmployees.map((e) => e.id));
    const base = selectedOfficeId === 'all' ? officialDutyRequests : officialDutyRequests.filter((d) => d.office_id === selectedOfficeId);
    return base.filter((d) => staffEmpIds.has(d.employee_id));
  }, [officialDutyRequests, selectedOfficeId, filteredEmployees]);

  const filteredCorrections = useMemo(() => {
    const staffEmpIds = new Set(filteredEmployees.map((e) => e.id));
    return corrections.filter((c) => staffEmpIds.has(c.employee_id));
  }, [corrections, filteredEmployees]);

  // Excess break detection (> 75 mins) - strictly for staff employees
  const excessBreakEmployees = useMemo(() => {
    const list: { session: AttendanceSession; employee: Employee; excessMinutes: number }[] = [];
    filteredSessions.forEach((sess) => {
      if (sess.actual_break_minutes > 75) {
        const emp = employees.find((e) => e.id === sess.employee_id);
        if (emp) {
          list.push({
            session: sess,
            employee: emp,
            excessMinutes: sess.actual_break_minutes - 75,
          });
        }
      }
    });
    return list;
  }, [filteredSessions, employees]);

  return (
    <AppContext.Provider
      value={{
        currentUser,
        currentRole,
        isSuperAdmin,
        selectedOfficeId,
        setSelectedOfficeId,
        offices,
        admins,
        employees,
        sessions,
        leaveRequests,
        officialDutyRequests,
        corrections,
        auditLogs,
        holidays,
        announcements,
        isLoading,
        lastUpdated,
        refreshData,
        login,
        logout,
        addEmployee,
        updateEmployee,
        toggleEmployeeStatus,
        addAdmin,
        updateAdmin,
        toggleAdminStatus,
        addOffice,
        deleteOffice,
        addHoliday,
        updateHoliday,
        deleteHoliday,
        addAnnouncement,
        updateAnnouncement,
        deleteAnnouncement,
        updateProfile,
        updateOfficeCalibration,
        approveLeave,
        rejectLeave,
        cancelLeave,
        approveOfficialDuty,
        rejectOfficialDuty,
        approveCorrection,
        rejectCorrection,
        overrideAttendanceSession,
        filteredEmployees,
        filteredSessions,
        fetchSessionsByDate,
        filteredLeaveRequests,
        filteredOfficialDutyRequests,
        filteredCorrections,
        excessBreakEmployees,
      }}
    >
      {children}
    </AppContext.Provider>
  );
};

export const useApp = () => {
  const context = useContext(AppContext);
  if (!context) {
    throw new Error('useApp must be used within an AppProvider');
  }
  return context;
};
