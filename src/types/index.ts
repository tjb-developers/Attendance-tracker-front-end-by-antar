export type UserRole = 'super_admin' | 'admin' | 'office_admin' | 'employee';

export type UserStatus = 'active' | 'suspended' | 'inactive';

export type SessionStatus =
  | 'not_checked_in'
  | 'working'
  | 'on_break'
  | 'on_official_work'
  | 'checked_out'
  | 'incomplete'
  | 'finalized';

export type IntervalType =
  | 'working'
  | 'tea_break'
  | 'automatic_break'
  | 'official_work'
  | 'location_unverified';

export type ApprovalStatus = 'pending' | 'approved' | 'rejected' | 'not_applicable';

export type LeaveCategory = 'CL' | 'PL' | 'EL';

export type LeaveType =
  | LeaveCategory
  | 'casual_leave'
  | 'earned_leave'
  | 'medical_leave'
  | 'emergency_leave'
  | 'Casual Leave'
  | 'Earned Leave'
  | 'Medical Leave'
  | 'Emergency Leave';

export interface EmployeeLeaveEntitlement {
  entitlement_id?: string;
  id?: string;
  emp_id: string;
  leave_category: LeaveCategory;
  period_type: 'monthly' | 'annual';
  period_year: number;
  period_month?: number | null;
  allocated_days: number;
  used_days?: number;
  remaining_days?: number;
  is_applicable: boolean;
}

export interface Office {
  id: string;
  office_name: string;
  name?: string;
  office_code?: string; // Short form or acronym e.g. TJB for Tripura Jal Board
  code?: string;
  address?: string;
  locality?: string;
  office_locality?: string;
  city?: string;
  office_city?: string;
  state?: string;
  office_state?: string;
  pin?: string;
  office_pin?: string | number;
  latitude: number;
  office_lat?: number;
  longitude: number;
  office_long?: number;
  radius_meters: number;
  geofence_radius?: number;
  time_zone?: string;
  working_days?: number[]; // 1 to 7 (Mon=1, Sun=7)
  standard_break_allowance_minutes: number;
  break_allowance?: number;
  break_allowence?: number;
  break_start_time?: string | null;
  break_end_time?: string | null;
  break_grace_period_minutes: number;
  grace_period?: number;
  office_grace_period?: number;
  shift_start_time?: string; // e.g. "10:00 AM"
  office_start_time?: string;
  shift_end_time?: string;   // e.g. "05:30 PM"
  office_end_time?: string;
  created_at?: string;
  updated_at?: string;
}

export interface Profile {
  id: string;
  email: string;
  full_name: string;
  role: UserRole;
  status: UserStatus;
  office_id?: string;
  created_at?: string;
  updated_at?: string;
}

export interface Employee {
  id: string;
  employee_code: string;
  full_name: string;
  designation: string;
  email: string;
  mobile_number: string;
  office_id: string;
  profile_photo_url?: string;
  date_of_birth?: string;
  residential_address?: string;
  created_by?: string;
  status?: UserStatus;
  role?: UserRole;
  created_at: string;
  updated_at?: string;
}

export interface AttendanceSession {
  id: string;
  employee_id: string;
  emp_id?: string;
  office_id: string;
  attendance_date: string; // YYYY-MM-DD
  attendance_status?: 'in_progress' | 'present' | 'absent' | string;
  check_in?: boolean;
  check_out?: boolean;
  check_in_time: string | null;   // ISO timestamp
  check_out_time?: string | null;
  check_in_at?: string | null;
  check_out_at?: string | null;
  active_status: SessionStatus | 'absent' | 'on_leave' | 'official_holiday' | 'weekly_off';
  office_working_minutes: number;
  actual_break_minutes: number;
  break_duration?: number;
  office_visit_duration?: number;
  regular_work_duration?: number;
  total_work_duration?: number;
  total_overtime_duration?: number;
  approved_official_work_minutes: number;
  pending_official_work_minutes: number;
  confirmed_working_minutes: number;
  day_type?: string;
  check_in_latitude: number;
  check_in_longitude: number;
  check_in_distance_meters: number;
  check_out_latitude?: number | null;
  check_out_longitude?: number | null;
  check_out_distance_meters?: number | null;
  is_finalized: boolean;
  persisted_attendance?: boolean;
  created_at?: string;
  updated_at?: string;
  // Joined or augmented fields
  employee?: Employee;
  intervals?: AttendanceInterval[];
}

export interface AttendanceInterval {
  id: string;
  session_id: string;
  employee_id: string;
  interval_type: IntervalType;
  start_time: string;
  end_time?: string | null;
  duration_minutes?: number | null;
  is_automatic: boolean;
  approval_status: ApprovalStatus;
  notes?: string | null;
  created_at?: string;
}

export type LeaveStatus = 'pending' | 'approved' | 'rejected' | 'cancelled';

export interface LeaveRequest {
  id: string;
  emp_id?: string;
  emp_name?: string;
  employee_code?: string;
  employee_id: string;
  office_id: string;
  leave_type: LeaveCategory | LeaveType;
  leave_applied_date?: string;
  leave_start_from?: string;
  leave_end_on?: string;
  leave_dates?: string[] | null;
  no_of_leave?: number;
  leave_reason?: string;
  leave_status?: LeaveStatus;
  review_reason?: string | null;
  start_date: string; // YYYY-MM-DD
  end_date: string;   // YYYY-MM-DD
  total_days: number;
  reason: string;
  status: ApprovalStatus | LeaveStatus;
  reviewed_by?: string | null;
  reviewed_at?: string | null;
  admin_remarks?: string | null;
  created_at: string;
  // Joined
  employee?: Employee;
  reviewer_name?: string;
}

export interface OfficialDutyRequest {
  id: string;
  employee_id: string;
  office_id: string;
  session_id?: string;
  attendance_date: string;
  reason: string;
  destination?: string | null;
  expected_return_time?: string | null;
  start_time: string;
  end_time?: string | null;
  duration_minutes?: number | null;
  approval_status: ApprovalStatus;
  reviewed_by?: string | null;
  reviewed_at?: string | null;
  admin_remarks?: string | null;
  evidence_latitude?: number | null;
  evidence_longitude?: number | null;
  created_at?: string;
  // Joined
  employee?: Employee;
  reviewer_name?: string;
}

export interface AttendanceCorrection {
  id: string;
  session_id: string;
  employee_id: string;
  original_check_in: string;
  requested_check_in: string;
  original_check_out?: string | null;
  requested_check_out?: string | null;
  reason: string;
  status: ApprovalStatus;
  reviewed_by?: string | null;
  reviewed_at?: string | null;
  admin_remarks?: string | null;
  created_at: string;
  // Joined
  employee?: Employee;
}

export interface AuditLog {
  id: string;
  user_id?: string | null;
  user_name?: string | null;
  user_email?: string | null;
  action: string;
  entity: string;
  entity_id?: string | null;
  payload?: any;
  ip_address?: string | null;
  created_at: string;
}

export interface AdminUser {
  id: string;
  email: string;
  full_name: string;
  role: 'super_admin' | 'admin' | 'office_admin';
  status: UserStatus;
  assigned_office_ids: string[]; // empty means all offices (multi-office)
  created_at: string;
  last_login?: string;
}

export type HolidayType = 'gazetted' | 'restricted' | 'state_declared' | 'local_festival';

export interface Holiday {
  id: string;
  holiday_id?: string;
  holiday_name: string;
  holiday_reason?: string | null;
  holiday_date: string; // YYYY-MM-DD
  holiday_month?: string | null;
  holiday_day?: string | null;
  holiday_year?: number | null;
  'no._of_holiday_current_year'?: number | null;
  end_date?: string | null; // For multi-day holidays e.g. Durga Puja
  year: number; // e.g. 2026
  holiday_type: HolidayType;
  office_id?: string | null; // null or 'all' for all offices
  office_ids?: string[];
  offices_count?: number;
  description?: string | null;
  created_by?: string;
  created_at: string;
  updated_at?: string;
}

export type AnnouncementType = 'text' | 'pdf' | 'both';
export type AnnouncementTargetType = 'all' | 'office' | 'employee';

export interface Announcement {
  id: string;
  title: string;
  announcement_title?: string;
  type: AnnouncementType;
  content?: string | null; // Text body
  announcement_text?: string | null;
  pdf_base64?: string | null; // Base64 or data URI
  announcement_PDF?: string | null; // URL or PDF payload
  pdf_url?: string | null;
  file_name?: string | null;
  is_compressed?: boolean;
  original_size_bytes?: number | null;
  compressed_size_bytes?: number | null;
  target_type?: AnnouncementTargetType;
  target_scope?: 'office' | 'all_employees' | 'employees';
  office_id?: string | null;
  emp_id?: string | null;
  emp_ids?: string[];
  target_emp_ids?: string[];
  created_by?: string;
  created_by_role?: UserRole;
  created_at: string;
}

export type CalendarDayStatus =
  | 'not_joined'
  | 'weekly_off_worked'
  | 'holiday_worked'
  | 'in_progress'
  | 'present'
  | 'official_holiday'
  | 'weekly_off'
  | 'on_leave'
  | 'scheduled'
  | 'absent';

export interface AttendanceCalendarDay {
  day: string;
  attendance_id: string | null;
  actual_office_id: string | null;
  check_in_at: string | null;
  check_out_at: string | null;
  break_start_at?: string | null;
  break_end_at?: string | null;
  break_duration?: number | null;
  office_visit_start_at?: string | null;
  office_visit_end_at?: string | null;
  office_visit_duration?: number | null;
  office_visit_start_reason?: string | null;
  office_visit_end_reason?: string | null;
  check_in_overtime_reason?: string | null;
  schedule_break_start_at?: string | null;
  schedule_break_end_at?: string | null;
  credited_work_minutes?: number | null;
  overtime_review_complete?: boolean;
  overtime_details?: Array<{
    overtime_id: string;
    type: string;
    minutes: number;
    status: OvertimeQueueStatus;
    reason?: string | null;
    rejection_reason?: string | null;
  }>;
  late_duration?: number | null;
  early_exit_duration?: number | null;
  regular_work_duration: number;
  total_work_duration: number;
  total_overtime_duration: number;
  office_id: string;
  day_type: string;
  pending_overtime_minutes: number;
  approved_overtime_minutes: number;
  rejected_overtime_minutes: number;
  has_approved_leave: boolean;
  status: CalendarDayStatus;
  persisted_attendance: boolean;
}

export interface AttendanceCalendarSummary {
  calendar_days: number;
  weekly_off_days: number;
  weekly_off_worked_days: number;
  official_holidays: number;
  holiday_worked_days: number;
  present_days: number;
  absent_days: number;
  leave_days: number;
  total_work_minutes: number;
  regular_work_minutes: number;
  calculated_overtime_minutes: number;
  pending_overtime_minutes: number;
  approved_overtime_minutes: number;
  rejected_overtime_minutes?: number;
  credited_work_minutes?: number;
}

export interface AttendanceCalendarResponse {
  success: boolean;
  employee_id: string;
  from: string;
  to: string;
  days: AttendanceCalendarDay[];
  summary: AttendanceCalendarSummary;
}

export type OvertimeQueueStatus = 'pending' | 'approved' | 'rejected';

export interface OvertimeQueueItem {
  overtime_id: string;
  attendance_id: string;
  emp_id: string;
  office_id: string;
  attendance_date: string;
  overtime_type: string;
  overtime_start_time: string;
  overtime_end_time: string;
  overtime_duration: number;
  overtime_status: OvertimeQueueStatus;
  created_at: string;
  approved_by: string | null;
  approved_at: string | null;
  rejection_reason: string | null;
  overtime_reason?: string | null;
  office_visit_start_reason?: string | null;
  office_visit_end_reason?: string | null;
}

export type OvertimeEntry = OvertimeQueueItem;

export interface EmployeeRoster {
  roster_id?: string;
  id?: string;
  emp_id: string;
  office_id?: string;
  duty_date: string;
  start_time: string;
  end_time: string;
  grace_minutes?: number | null;
  break_start_time?: string | null;
  break_end_time?: string | null;
  day_type?: 'working_day' | 'official_holiday' | 'weekly_off';
  notes?: string | null;
  created_at?: string;
  updated_at?: string;
}

export interface SpecialAttendanceDate {
  special_date_id?: string;
  id?: string;
  office_id: string;
  event_date: string;
  event_name: string;
  overtime_enabled: boolean;
  notes?: string | null;
  created_at?: string;
  updated_at?: string;
}


