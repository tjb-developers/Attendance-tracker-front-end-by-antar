/**
 * REST API Client for Tripura Jal Board Attendance System
 * Connects directly to the backend REST API endpoints defined in .env
 */

const STORAGE_KEY_AUTH_TOKEN = 'tjb_auth_token';

let activeRequests = 0;
let suppressGlobalLoader = false;
const loadingListeners = new Set<(isBusy: boolean) => void>();

export function subscribeApiLoading(listener: (isBusy: boolean) => void): () => void {
  loadingListeners.add(listener);
  listener(activeRequests > 0);
  return () => {
    loadingListeners.delete(listener);
  };
}

export function setSuppressGlobalLoader(val: boolean) {
  suppressGlobalLoader = val;
}

function notifyLoading() {
  const busy = activeRequests > 0;
  loadingListeners.forEach((fn) => fn(busy));
}

export function getApiBaseUrl(): string {
  const envUrl = (import.meta as any).env?.VITE_API_BASE_URL;
  let raw = envUrl
    ? String(envUrl).trim().replace(/\/+$/, '')
    : 'https://attendancetrackerbackend.tripurajalboard.com/api/v1';

  // Prevent Mixed Content blocks when the web app is served over HTTPS
  if (
    typeof window !== 'undefined' &&
    window.location?.protocol === 'https:' &&
    raw.startsWith('http://') &&
    !raw.startsWith('http://localhost') &&
    !raw.startsWith('http://127.0.0.1')
  ) {
    raw = `https://${raw.slice('http://'.length)}`;
  }

  return raw.endsWith('/api/v1') ? raw : `${raw}/api/v1`;
}

export function getAuthToken(): string | null {
  try {
    return sessionStorage.getItem(STORAGE_KEY_AUTH_TOKEN) || localStorage.getItem(STORAGE_KEY_AUTH_TOKEN);
  } catch {
    return null;
  }
}

export function setAuthToken(token: string) {
  try {
    sessionStorage.setItem(STORAGE_KEY_AUTH_TOKEN, token);
    localStorage.setItem(STORAGE_KEY_AUTH_TOKEN, token);
  } catch {}
}

export function clearAuthToken() {
  try {
    sessionStorage.removeItem(STORAGE_KEY_AUTH_TOKEN);
    localStorage.removeItem(STORAGE_KEY_AUTH_TOKEN);
    localStorage.removeItem('tjb_auth_user');
  } catch {}
}

export function getStoredUser(): any | null {
  return null;
}

export function setStoredUser(_user: any) {}

/**
 * Universal JSON Fetch Wrapper with automatic token attachment
 */
export async function apiRequest<T = any>(
  endpoint: string,
  options: RequestInit = {}
): Promise<{ data: T | null; error: string | null; status: number }> {
  const baseUrl = getApiBaseUrl();
  const cleanEndpoint = endpoint.startsWith('/') ? endpoint : `/${endpoint}`;
  const url = `${baseUrl}${cleanEndpoint}`;

  const token = getAuthToken();
  const isFormData = typeof FormData !== 'undefined' && options.body instanceof FormData;
  const hasBody = options.body !== undefined && options.body !== null;
  const headers: Record<string, string> = {
    ...(hasBody && !isFormData ? { 'Content-Type': 'application/json' } : {}),
    Accept: 'application/json',
    ...(options.headers as Record<string, string>),
  };

  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  const method = (options.method || 'GET').toUpperCase();
  const trackLoading = !suppressGlobalLoader && method !== 'GET';
  if (trackLoading) {
    activeRequests++;
    notifyLoading();
  }

  try {
    const res = await fetch(url, {
      ...options,
      headers,
    });

    const status = res.status;
    let data = null;
    try {
      data = await res.json();
    } catch {
      data = null;
    }

    if (!res.ok) {
      const errMsg = data?.message || data?.error || `HTTP ${res.status}: ${res.statusText}`;
      return { data, error: errMsg, status };
    }

    return { data, error: null, status };
  } catch (err: any) {
    return {
      data: null,
      error: err?.message || 'Failed to reach Backend API server. Please ensure the backend server is running.',
      status: 0,
    };
  } finally {
    if (trackLoading) {
      activeRequests = Math.max(0, activeRequests - 1);
      notifyLoading();
    }
  }
}

// =============================================================================
// TYPED API SERVICE REPOSITORIES
// =============================================================================

export const authApi = {
  login: (payload: { email: string; password?: string }) =>
    apiRequest('/auth/login', { method: 'POST', body: JSON.stringify(payload) }),
  register: (payload: {
    emp_name: string;
    email: string;
    password?: string;
    role?: 'employee' | 'admin' | 'super_admin' | string;
    emp_phone?: string;
  }) =>
    apiRequest('/auth/register', { method: 'POST', body: JSON.stringify(payload) }),
  getMe: () => apiRequest('/auth/me', { method: 'GET' }),
  logout: () => apiRequest('/auth/logout', { method: 'POST' }),
  sendRegisterOtp: (payload: {
    email: string;
    emp_name?: string;
    role?: 'admin' | 'employee';
  }) =>
    apiRequest('/auth/register/send-otp', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  resendRegisterOtp: (email: string) =>
    apiRequest('/auth/register/resend-otp', {
      method: 'POST',
      body: JSON.stringify({ email }),
    }),
  verifyRegisterOtp: (email: string, otp: string) =>
    apiRequest('/auth/register/verify-otp', {
      method: 'POST',
      body: JSON.stringify({ email, otp }),
    }),
  forgotPasswordSendOtp: (email: string) =>
    apiRequest('/auth/forgot-password', {
      method: 'POST',
      body: JSON.stringify({ email }),
    }),
  forgotPasswordVerifyOtp: (email: string, otp: string) =>
    apiRequest('/auth/forgot-password/verify-otp', {
      method: 'POST',
      body: JSON.stringify({ email, otp }),
    }),
  resetPassword: (payload: {
    email: string;
    new_password: string;
    reset_token?: string;
    otp?: string;
  }) =>
    apiRequest('/auth/reset-password', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  getMailerStatus: () => apiRequest('/auth/mailer/status', { method: 'GET' }),
};

export const officesApi = {
  getAll: () => apiRequest('/offices', { method: 'GET' }),
  getById: (id: string) => apiRequest(`/offices/${id}`, { method: 'GET' }),
  create: (payload: any) =>
    apiRequest('/offices', { method: 'POST', body: JSON.stringify(payload) }),
  update: (id: string, payload: any) =>
    apiRequest(`/offices/${id}`, { method: 'PUT', body: JSON.stringify(payload) }),
  delete: (id: string) =>
    apiRequest(`/offices/${id}`, { method: 'DELETE' }),
  updateCalibration: (id: string, payload: any) =>
    apiRequest(`/offices/${id}/calibration`, { method: 'PUT', body: JSON.stringify(payload) }),
  getBreakSchedule: (id: string, onDate?: string) => {
    const q = onDate ? `?date=${encodeURIComponent(onDate)}` : '';
    return apiRequest(`/offices/${id}/break-schedule${q}`, { method: 'GET' });
  },
};

export const adminsApi = {
  getAll: () => apiRequest('/admins', { method: 'GET' }),
  create: (payload: any) => apiRequest('/admins', { method: 'POST', body: JSON.stringify(payload) }),
  update: (id: string, payload: any) =>
    apiRequest(`/admins/${id}`, {
      method: 'PUT',
      body: payload instanceof FormData ? payload : JSON.stringify(payload),
    }),
  toggleStatus: (id: string, status: string) =>
    apiRequest(`/admins/${id}/status`, { method: 'PATCH', body: JSON.stringify({ status }) }),
};

export const employeesApi = {
  getAll: (params?: { office_id?: string; search?: string; status?: string }) => {
    const q = new URLSearchParams();
    if (params?.office_id && params.office_id !== 'all') q.set('office_id', params.office_id);
    if (params?.search) q.set('search', params.search);
    if (params?.status) q.set('status', params.status);
    return apiRequest(`/employees?${q.toString()}`, { method: 'GET' });
  },
  create: (payload: any) =>
    apiRequest('/employees', {
      method: 'POST',
      body: payload instanceof FormData ? payload : JSON.stringify(payload),
    }),
  update: (id: string, payload: any) =>
    apiRequest(`/employees/${id}`, {
      method: 'PUT',
      body: payload instanceof FormData ? payload : JSON.stringify(payload),
    }),
  toggleStatus: (id: string, status: string) =>
    apiRequest(`/employees/${id}/status`, { method: 'PATCH', body: JSON.stringify({ status }) }),
  getLeaveEntitlements: (empId: string, params?: { year?: number; month?: number }) => {
    const q = new URLSearchParams();
    if (params?.year !== undefined) q.set('year', String(params.year));
    if (params?.month !== undefined) q.set('month', String(params.month));
    const qs = q.toString();
    return apiRequest(`/employees/${empId}/leave-entitlements${qs ? `?${qs}` : ''}`, {
      method: 'GET',
    });
  },
  setLeaveEntitlements: (empId: string, leave_entitlements: any[]) =>
    apiRequest(`/employees/${empId}/leave-entitlements`, {
      method: 'PUT',
      body: JSON.stringify({ leave_entitlements }),
    }),
  deleteLeaveEntitlement: (empId: string, entitlementId: string) =>
    apiRequest(`/employees/${empId}/leave-entitlements/${entitlementId}`, {
      method: 'DELETE',
    }),
};

export const attendanceApi = {
  getAllSessions: (params?: {
    office_id?: string;
    emp_id?: string;
    date?: string;
    from?: string;
    to?: string;
    status?: string;
  }) => {
    const q = new URLSearchParams();
    if (params?.office_id && params.office_id !== 'all') q.set('office_id', params.office_id);
    if (params?.emp_id) q.set('emp_id', params.emp_id);
    if (params?.date) q.set('date', params.date);
    if (params?.from) q.set('from', params.from);
    if (params?.to) q.set('to', params.to);
    if (params?.status && params.status !== 'all') q.set('status', params.status);
    const qs = q.toString();
    return apiRequest(`/attendance/sessions${qs ? `?${qs}` : ''}`, { method: 'GET' });
  },
  upsertOverride: (payload: any) =>
    apiRequest('/attendance/override', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  getCalendar: (empId: string, from: string, to: string) => {
    const q = new URLSearchParams({ from, to });
    return apiRequest(`/attendance/calendar/${empId}?${q.toString()}`, { method: 'GET' });
  },
  getOvertimeQueue: (params?: {
    office_id?: string;
    status?: 'pending' | 'approved' | 'rejected' | 'all';
  }) => {
    const q = new URLSearchParams();
    if (params?.office_id && params.office_id !== 'all') q.set('office_id', params.office_id);
    if (params?.status) q.set('status', params.status);
    const qs = q.toString();
    return apiRequest(`/attendance/overtime${qs ? `?${qs}` : ''}`, { method: 'GET' });
  },
  reviewOvertime: (
    overtimeId: string,
    decision: 'approved' | 'rejected',
    reason?: string
  ) =>
    apiRequest(`/attendance/overtime/${overtimeId}/review`, {
      method: 'PATCH',
      body: JSON.stringify({
        decision,
        ...(decision === 'rejected' ? { reason } : {}),
      }),
    }),
  getRosters: (params?: {
    emp_id?: string;
    office_id?: string;
    from?: string;
    to?: string;
  }) => {
    const q = new URLSearchParams();
    if (params?.emp_id) q.set('emp_id', params.emp_id);
    if (params?.office_id && params.office_id !== 'all') q.set('office_id', params.office_id);
    if (params?.from) q.set('from', params.from);
    if (params?.to) q.set('to', params.to);
    const qs = q.toString();
    return apiRequest(`/attendance/rosters${qs ? `?${qs}` : ''}`, { method: 'GET' });
  },
  setRoster: (payload: {
    emp_id: string;
    office_id?: string;
    duty_date: string;
    start_time: string;
    end_time: string;
    grace_minutes?: number;
    break_start_time?: string;
    break_end_time?: string;
    day_type?: 'working_day' | 'official_holiday' | 'weekly_off';
    notes?: string;
  }) =>
    apiRequest('/attendance/rosters', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  deleteRoster: (rosterId: string) =>
    apiRequest(`/attendance/rosters/${rosterId}`, { method: 'DELETE' }),
  getSpecialDates: (params?: { office_id?: string; from?: string; to?: string }) => {
    const q = new URLSearchParams();
    if (params?.office_id && params.office_id !== 'all') q.set('office_id', params.office_id);
    if (params?.from) q.set('from', params.from);
    if (params?.to) q.set('to', params.to);
    const qs = q.toString();
    return apiRequest(`/attendance/special-dates${qs ? `?${qs}` : ''}`, { method: 'GET' });
  },
  setSpecialDate: (payload: {
    office_id: string;
    event_date: string;
    event_name: string;
    overtime_enabled?: boolean;
    notes?: string;
  }) =>
    apiRequest('/attendance/special-dates', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  deleteSpecialDate: (specialDateId: string) =>
    apiRequest(`/attendance/special-dates/${specialDateId}`, { method: 'DELETE' }),
  markAbsent: (payload?: { target_date?: string; office_id?: string }) =>
    apiRequest('/attendance/mark-absent', {
      method: 'POST',
      body: JSON.stringify(payload || {}),
    }),
  getFieldWorkQueue: (params?: {
    office_id?: string;
    status?: 'pending' | 'approved' | 'rejected' | 'all';
  }) => {
    const q = new URLSearchParams();
    if (params?.office_id && params.office_id !== 'all') q.set('office_id', params.office_id);
    if (params?.status) q.set('status', params.status);
    const qs = q.toString();
    return apiRequest(`/attendance/field-work${qs ? `?${qs}` : ''}`, { method: 'GET' });
  },
  reviewFieldWork: (
    attendanceId: string,
    decision: 'approved' | 'rejected',
    reason?: string
  ) =>
    apiRequest(`/attendance/field-work/${attendanceId}/review`, {
      method: 'PATCH',
      body: JSON.stringify({
        decision,
        ...(decision === 'rejected' ? { reason } : {}),
      }),
    }),
};

export const leavesApi = {
  getAll: (params?: {
    office_id?: string;
    emp_id?: string;
    status?: 'pending' | 'approved' | 'rejected' | 'cancelled' | 'all';
    from?: string;
    to?: string;
  }) => {
    const q = new URLSearchParams();
    if (params?.office_id && params.office_id !== 'all') q.set('office_id', params.office_id);
    if (params?.emp_id) q.set('emp_id', params.emp_id);
    if (params?.status && params.status !== 'all') q.set('status', params.status);
    if (params?.from) q.set('from', params.from);
    if (params?.to) q.set('to', params.to);
    const qs = q.toString();
    return apiRequest(`/leaves${qs ? `?${qs}` : ''}`, { method: 'GET' });
  },
  apply: (payload: {
    leave_type: 'CL' | 'PL' | 'EL';
    leave_start_from: string;
    leave_end_on: string;
    no_of_leave?: number;
    leave_reason: string;
  }) =>
    apiRequest('/leaves', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  review: (leaveId: string, decision: 'approved' | 'rejected', reason?: string) =>
    apiRequest(`/leaves/${leaveId}/review`, {
      method: 'PATCH',
      body: JSON.stringify({
        decision,
        ...(decision === 'rejected' ? { reason } : {}),
      }),
    }),
  cancel: (leaveId: string, reason?: string) =>
    apiRequest(`/leaves/${leaveId}/cancel`, {
      method: 'PATCH',
      body: JSON.stringify({ ...(reason ? { reason } : {}) }),
    }),
};

export const officialDutiesApi = {
  getAll: (params?: { office_id?: string; status?: string }) => {
    const q = new URLSearchParams();
    if (params?.office_id && params.office_id !== 'all') q.set('office_id', params.office_id);
    if (params?.status) q.set('status', params.status);
    return apiRequest(`/official-duties?${q.toString()}`, { method: 'GET' });
  },
  approve: (id: string, remarks?: string) =>
    apiRequest(`/official-duties/${id}/approve`, { method: 'POST', body: JSON.stringify({ remarks }) }),
  reject: (id: string, rejection_reason: string) =>
    apiRequest(`/official-duties/${id}/reject`, { method: 'POST', body: JSON.stringify({ rejection_reason }) }),
};

export const correctionsApi = {
  getAll: (params?: { office_id?: string; status?: string }) => {
    const q = new URLSearchParams();
    if (params?.office_id && params.office_id !== 'all') q.set('office_id', params.office_id);
    if (params?.status) q.set('status', params.status);
    return apiRequest(`/corrections?${q.toString()}`, { method: 'GET' });
  },
  approve: (id: string, remarks?: string) =>
    apiRequest(`/corrections/${id}/approve`, { method: 'POST', body: JSON.stringify({ remarks }) }),
  reject: (id: string, rejection_reason: string) =>
    apiRequest(`/corrections/${id}/reject`, { method: 'POST', body: JSON.stringify({ rejection_reason }) }),
};

export const holidaysApi = {
  getAll: (params?: { year?: number; month?: string | number; office_id?: string }) => {
    const q = new URLSearchParams();
    if (params?.year) q.set('year', String(params.year));
    if (params?.month && params.month !== 'all') q.set('month', String(params.month));
    if (params?.office_id && params.office_id !== 'all') q.set('office_id', params.office_id);
    return apiRequest(`/holidays?${q.toString()}`, { method: 'GET' });
  },
  create: (payload: any) =>
    apiRequest('/holidays', { method: 'POST', body: JSON.stringify(payload) }),
  update: (id: string, payload: any) =>
    apiRequest(`/holidays/${id}`, { method: 'PUT', body: JSON.stringify(payload) }),
  delete: (id: string) =>
    apiRequest(`/holidays/${id}`, { method: 'DELETE' }),
};

export const reportsApi = {
  getAttendance: (params?: {
    office_id?: string;
    timeframe?: 'week' | 'month' | 'year' | string;
    from?: string;
    to?: string;
    date?: string;
  }) => {
    const q = new URLSearchParams();
    if (params?.office_id && params.office_id !== 'all') q.set('office_id', params.office_id);
    else if (params?.office_id === 'all') q.set('office_id', 'all');
    if (params?.timeframe) q.set('timeframe', params.timeframe);
    if (params?.from) q.set('from', params.from);
    if (params?.to) q.set('to', params.to);
    if (params?.date) q.set('date', params.date);
    return apiRequest(`/reports/attendance?${q.toString()}`, { method: 'GET' });
  },
};

export const auditLogsApi = {
  getAll: (params?: { action?: string; entity?: string; limit?: number }) => {
    const q = new URLSearchParams();
    if (params?.action) q.set('action', params.action);
    if (params?.entity) q.set('entity', params.entity);
    if (params?.limit) q.set('limit', String(params.limit));
    return apiRequest(`/audit-logs?${q.toString()}`, { method: 'GET' });
  },
};

export const announcementsApi = {
  getAll: (params?: { office_id?: string }) => {
    const q = new URLSearchParams();
    if (params?.office_id && params.office_id !== 'all') q.set('office_id', params.office_id);
    const qs = q.toString();
    return apiRequest(`/announcements${qs ? `?${qs}` : ''}`, { method: 'GET' });
  },
  getById: (id: string) =>
    apiRequest(`/announcements/${id}`, { method: 'GET' }),
  create: (payload: any) =>
    apiRequest('/announcements', {
      method: 'POST',
      body: payload instanceof FormData ? payload : JSON.stringify(payload),
    }),
  update: (id: string, payload: any) =>
    apiRequest(`/announcements/${id}`, {
      method: 'PATCH',
      body: payload instanceof FormData ? payload : JSON.stringify(payload),
    }),
  delete: (id: string) =>
    apiRequest(`/announcements/${id}`, { method: 'DELETE' }),
};
