import React, { useState, useEffect } from 'react';
import { useApp } from '../../context/AppContext';
import {
  Building2,
  MapPin,
  Compass,
  Clock,
  Save,
  Plus,
  Users,
  CheckCircle2,
  AlertTriangle,
  X,
  LocateFixed,
  Info,
  Shield,
  ShieldCheck,
  ArrowUpRight,
} from 'lucide-react';
import { Office } from '../../types';
import { ActiveTab } from '../layout/Sidebar';
import { ClockTimePicker, parseTimeToParts, buildTimeOutputs } from '../common/ClockTimePicker';
import { appAlert } from '../common/AppDialog';
import { officesApi } from '../../services/apiClient';

const parseTimeToMinutes = (timeStr?: string | null): number | null => {
  if (!timeStr) return null;
  const trimmed = String(timeStr).trim();
  if (!trimmed) return null;
  const match24 = trimmed.match(/^(\d{1,2}):(\d{2})(?::\d{2})?$/);
  if (match24 && !/[ap]m/i.test(trimmed)) {
    const h = parseInt(match24[1], 10);
    const m = parseInt(match24[2], 10);
    if (h >= 0 && h <= 23 && m >= 0 && m <= 59) return h * 60 + m;
  }
  const parts = parseTimeToParts(trimmed, 0, 0, 'AM');
  const hNum = parseInt(String(parts.hour), 10) || 0;
  const mNum = parseInt(String(parts.minute), 10) || 0;
  let h24 = hNum % 12;
  if (parts.ampm === 'PM') h24 += 12;
  return h24 * 60 + mNum;
};

const formatMinutesTo12h = (totalMins: number): string => {
  const wrapped = ((totalMins % 1440) + 1440) % 1440;
  const h24 = Math.floor(wrapped / 60);
  const m = wrapped % 60;
  const ampm: 'AM' | 'PM' = h24 >= 12 ? 'PM' : 'AM';
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${String(h12).padStart(2, '0')}:${String(m).padStart(2, '0')} ${ampm}`;
};

const toDisplay12h = (timeStr?: string | null, fallback = '01:00 PM'): string => {
  const mins = parseTimeToMinutes(timeStr);
  return mins !== null ? formatMinutesTo12h(mins) : fallback;
};

interface GeofenceCalibrationProps {
  onNavigate?: (tab: ActiveTab) => void;
}

export const GeofenceCalibration: React.FC<GeofenceCalibrationProps> = ({ onNavigate }) => {
  const {
    offices,
    employees,
    admins,
    updateOfficeCalibration,
    addOffice,
    isSuperAdmin,
    setSelectedOfficeId: setGlobalOfficeId,
  } = useApp();

  const getOfficeAdminCount = (officeId: string) =>
    admins.filter(
      (a) =>
        a.role !== 'super_admin' &&
        ((Array.isArray(a.assigned_office_ids) && a.assigned_office_ids.includes(officeId)) ||
          (a as any).office_id === officeId ||
          (a as any).emp_official_id === officeId)
    ).length;

  const getOfficeEmployeeCount = (officeId: string) =>
    employees.filter(
      (e) => e.office_id === officeId || (e as any).emp_official_id === officeId
    ).length;

  const [selectedOfficeId, setSelectedOfficeId] = useState<string>('');
  const [isEditingOffice, setIsEditingOffice] = useState<boolean>(false);
  const activeOffice = offices.find((o) => o.id === selectedOfficeId) || null;

  // Active office form state (Separate fields)
  const [officeName, setOfficeName] = useState(activeOffice?.office_name || '');
  const [officeCode, setOfficeCode] = useState(activeOffice?.office_code || '');
  const [officeLocality, setOfficeLocality] = useState(activeOffice?.locality || activeOffice?.office_locality || '');
  const [officeCity, setOfficeCity] = useState(activeOffice?.city || activeOffice?.office_city || '');
  const [officeState, setOfficeState] = useState(activeOffice?.state || activeOffice?.office_state || '');
  const [officePin, setOfficePin] = useState(activeOffice?.pin || activeOffice?.office_pin || '');
  const [latitude, setLatitude] = useState(Number(activeOffice?.latitude ?? activeOffice?.office_lat ?? 0));
  const [longitude, setLongitude] = useState(Number(activeOffice?.longitude ?? activeOffice?.office_long ?? 0));
  const [radiusMeters, setRadiusMeters] = useState(activeOffice?.radius_meters || activeOffice?.geofence_radius || 100);
  const [officeStartTime, setOfficeStartTime] = useState(activeOffice?.office_start_time || activeOffice?.shift_start_time || '10:00 AM');
  const [officeStartTimeIso, setOfficeStartTimeIso] = useState<string>('');
  const [officeEndTime, setOfficeEndTime] = useState(activeOffice?.office_end_time || activeOffice?.shift_end_time || '05:30 PM');
  const [officeEndTimeIso, setOfficeEndTimeIso] = useState<string>('');
  const [breakAllowance, setBreakAllowance] = useState(60);
  const [breakStartTime, setBreakStartTime] = useState(toDisplay12h(activeOffice?.break_start_time, '01:00 PM'));
  const [breakEndTime, setBreakEndTime] = useState(toDisplay12h(activeOffice?.break_end_time, '02:00 PM'));
  const [breakScheduleInfo, setBreakScheduleInfo] = useState<{
    configured: boolean;
    break_start_time: string | null;
    break_end_time: string | null;
  } | null>(null);
  const [gracePeriod, setGracePeriod] = useState(activeOffice?.grace_period || activeOffice?.break_grace_period_minutes || 15);

  const [saveSuccess, setSaveSuccess] = useState(false);
  const [registrationPopup, setRegistrationPopup] = useState<{
    officeName: string;
    officeCode: string;
    location: string;
  } | null>(null);

  // Add Office Modal State (Separate fields)
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [newOfficeName, setNewOfficeName] = useState('');
  const [newOfficeCode, setNewOfficeCode] = useState('');
  const [newOfficeLocality, setNewOfficeLocality] = useState('');
  const [newOfficeCity, setNewOfficeCity] = useState('');
  const [newOfficeState, setNewOfficeState] = useState('');
  const [newOfficePin, setNewOfficePin] = useState('');
  const [newLatitude, setNewLatitude] = useState<string>('');
  const [newLongitude, setNewLongitude] = useState<string>('');
  const [newRadiusMeters, setNewRadiusMeters] = useState<number>(100);
  const [newOfficeStartTime, setNewOfficeStartTime] = useState('10:00 AM');
  const [newOfficeStartTimeIso, setNewOfficeStartTimeIso] = useState<string>('');
  const [newOfficeEndTime, setNewOfficeEndTime] = useState('05:30 PM');
  const [newOfficeEndTimeIso, setNewOfficeEndTimeIso] = useState<string>('');
  const [newBreakAllowance, setNewBreakAllowance] = useState(60);
  const [newBreakStartTime, setNewBreakStartTime] = useState('01:00 PM');
  const [newBreakEndTime, setNewBreakEndTime] = useState('02:00 PM');
  const [newGracePeriod, setNewGracePeriod] = useState(15);
  const [isCreatingOffice, setIsCreatingOffice] = useState(false);
  const [isEmployeesModalOpen, setIsEmployeesModalOpen] = useState(false);
  const [isAdminsModalOpen, setIsAdminsModalOpen] = useState(false);

  // Field validation error states
  const [modalErrors, setModalErrors] = useState<Record<string, string>>({});
  const [mainErrors, setMainErrors] = useState<Record<string, string>>({});

  // GPS Geolocation States
  const [isLocatingModal, setIsLocatingModal] = useState(false);
  const [gpsModalStatus, setGpsModalStatus] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  const [isLocatingMain, setIsLocatingMain] = useState(false);
  const [gpsMainStatus, setGpsMainStatus] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  const fetchCurrentLocation = (
    onSuccess: (lat: number, lng: number, accuracy: number) => void,
    setStatus: (val: { type: 'success' | 'error'; message: string } | null) => void,
    setLoading: (val: boolean) => void
  ) => {
    if (!navigator.geolocation) {
      setStatus({ type: 'error', message: 'Geolocation is not supported by your browser.' });
      return;
    }

    setLoading(true);
    setStatus(null);

    navigator.geolocation.getCurrentPosition(
      (position) => {
        setLoading(false);
        const lat = Number(position.coords.latitude.toFixed(6));
        const lng = Number(position.coords.longitude.toFixed(6));
        const acc = Math.round(position.coords.accuracy);

        onSuccess(lat, lng, acc);
        setStatus({
          type: 'success',
          message: `Location captured: Lat ${lat}, Lng ${lng} (Accuracy: ±${acc}m)`,
        });
      },
      (error) => {
        setLoading(false);
        let msg = 'Failed to retrieve location.';
        switch (error.code) {
          case error.PERMISSION_DENIED:
            msg = 'Location permission was denied. Please allow location access in your browser.';
            break;
          case error.POSITION_UNAVAILABLE:
            msg = 'GPS signal or location information is currently unavailable.';
            break;
          case error.TIMEOUT:
            msg = 'Location request timed out. Please try again.';
            break;
        }
        setStatus({ type: 'error', message: msg });
      },
      {
        enableHighAccuracy: true,
        timeout: 10000,
        maximumAge: 0,
      }
    );
  };

  const handleFetchCurrentLocationForModal = () => {
    fetchCurrentLocation(
      (lat, lng) => {
        setNewLatitude(String(lat));
        setNewLongitude(String(lng));
      },
      setGpsModalStatus,
      setIsLocatingModal
    );
  };

  const handleFetchCurrentLocationForMain = () => {
    fetchCurrentLocation(
      (lat, lng) => {
        setLatitude(lat);
        setLongitude(lng);
      },
      setGpsMainStatus,
      setIsLocatingMain
    );
  };

  // Sync state whenever offices change (only when NOT actively editing the form)
  useEffect(() => {
    if (isEditingOffice) return;
    if (selectedOfficeId && offices.length > 0) {
      const current = offices.find((o) => o.id === selectedOfficeId);
      if (current) {
        setOfficeName(current.office_name);
        setOfficeCode(current.office_code || '');
        setOfficeLocality(current.locality || current.office_locality || '');
        setOfficeCity(current.city || current.office_city || '');
        setOfficeState(current.state || current.office_state || '');
        setOfficePin(current.pin || current.office_pin || '');
        setLatitude(Number(current.latitude ?? current.office_lat ?? 0));
        setLongitude(Number(current.longitude ?? current.office_long ?? 0));
        setRadiusMeters(current.radius_meters || current.geofence_radius || 100);
        setOfficeStartTime(current.office_start_time || current.shift_start_time || '10:00 AM');
        setOfficeStartTimeIso('');
        setOfficeEndTime(current.office_end_time || current.shift_end_time || '05:30 PM');
        setOfficeEndTimeIso('');
        setBreakAllowance(60);
        setBreakStartTime(toDisplay12h(current.break_start_time, '01:00 PM'));
        setBreakEndTime(toDisplay12h(current.break_end_time, '02:00 PM'));
        setGracePeriod(current.grace_period || current.break_grace_period_minutes || 15);
      } else {
        setSelectedOfficeId('');
        setIsEditingOffice(false);
      }
    }
  }, [offices, selectedOfficeId, isEditingOffice]);

  // Fetch office break schedule whenever selected office changes (and not actively editing)
  useEffect(() => {
    if (!selectedOfficeId || isEditingOffice) return;
    let cancelled = false;
    officesApi
      .getBreakSchedule(selectedOfficeId)
      .then((res) => {
        const payload = res?.data;
        if (cancelled || !payload) return;
        const bs12 = payload.break_start_time ? toDisplay12h(payload.break_start_time) : null;
        const be12 = payload.break_end_time ? toDisplay12h(payload.break_end_time) : null;
        setBreakScheduleInfo({
          configured: Boolean(payload.configured),
          break_start_time: bs12,
          break_end_time: be12,
        });
        if (bs12) setBreakStartTime(bs12);
        if (be12) setBreakEndTime(be12);
      })
      .catch(() => {
        if (!cancelled) setBreakScheduleInfo(null);
      });
    return () => {
      cancelled = true;
    };
  }, [selectedOfficeId, isEditingOffice]);

  const handleOfficeSelect = (id: string) => {
    setSelectedOfficeId(id);
    setIsEditingOffice(false);
    const off = offices.find((o) => o.id === id);
    if (off) {
      setOfficeName(off.office_name);
      setOfficeCode(off.office_code || '');
      setOfficeLocality(off.locality || off.office_locality || '');
      setOfficeCity(off.city || off.office_city || '');
      setOfficeState(off.state || off.office_state || '');
      setOfficePin(off.pin || off.office_pin || '');
      setLatitude(Number(off.latitude ?? off.office_lat ?? 0));
      setLongitude(Number(off.longitude ?? off.office_long ?? 0));
      setRadiusMeters(off.radius_meters || off.geofence_radius || 100);
      setOfficeStartTime(off.office_start_time || off.shift_start_time || '10:00 AM');
      setOfficeStartTimeIso('');
      setOfficeEndTime(off.office_end_time || off.shift_end_time || '05:30 PM');
      setOfficeEndTimeIso('');
      setBreakAllowance(60);
      setBreakStartTime(toDisplay12h(off.break_start_time, '01:00 PM'));
      setBreakEndTime(toDisplay12h(off.break_end_time, '02:00 PM'));
      setGracePeriod(off.grace_period || off.break_grace_period_minutes || 15);
      setSaveSuccess(false);
    }
  };

  // Comprehensive field validation helper
  const validateOfficeInputs = (data: {
    name: string;
    code: string;
    locality: string;
    city: string;
    state: string;
    pin: string;
    lat: string | number;
    lng: string | number;
    radius: string | number;
    startTime: string;
    endTime: string;
    breakStartTime: string;
    breakEndTime: string;
    breakMin: string | number;
    graceMin: string | number;
  }) => {
    const errs: Record<string, string> = {};

    if (!data.name.trim()) {
      errs.name = 'Office Official Name is required.';
    } else if (data.name.trim().length < 2) {
      errs.name = 'Office Name must be at least 2 characters.';
    }

    if (!data.code.trim()) {
      errs.code = 'Office Code is required (e.g. TJB).';
    } else if (data.code.trim().length < 2) {
      errs.code = 'Office Code should be at least 2 characters (e.g. TJB).';
    }

    if (!data.locality.trim()) {
      errs.locality = 'Office Locality is required.';
    } else if (data.locality.trim().length < 2) {
      errs.locality = 'Locality must be at least 2 characters.';
    }

    if (!data.city.trim()) {
      errs.city = 'Office City is required.';
    } else if (data.city.trim().length < 2) {
      errs.city = 'City must be at least 2 characters.';
    }

    if (!data.state.trim()) {
      errs.state = 'Office State is required.';
    } else if (data.state.trim().length < 2) {
      errs.state = 'State must be at least 2 characters.';
    }

    // Strict 6-digit PIN validation
    const pinStr = String(data.pin).trim();
    if (!pinStr) {
      errs.pin = 'Office Area PIN is required.';
    } else if (!/^\d{6}$/.test(pinStr)) {
      errs.pin = 'PIN must be exactly a 6-digit number (e.g. 799001).';
    }

    const latNum = typeof data.lat === 'number' ? data.lat : parseFloat(data.lat);
    if (isNaN(latNum) || latNum < -90 || latNum > 90) {
      errs.lat = 'Valid Latitude between -90.0 and 90.0 is required.';
    }

    const lngNum = typeof data.lng === 'number' ? data.lng : parseFloat(data.lng);
    if (isNaN(lngNum) || lngNum < -180 || lngNum > 180) {
      errs.lng = 'Valid Longitude between -180.0 and 180.0 is required.';
    }

    const radNum = typeof data.radius === 'number' ? data.radius : parseInt(String(data.radius), 10);
    if (isNaN(radNum) || radNum < 10 || radNum > 50000) {
      errs.radius = 'Geofence radius must be between 10m and 50,000m.';
    }

    if (!data.startTime.trim()) {
      errs.startTime = 'Office Start Time is required (e.g. 10:00 AM).';
    }

    if (!data.endTime.trim()) {
      errs.endTime = 'Office End Time is required (e.g. 05:30 PM).';
    }

    const shiftStartMins = parseTimeToMinutes(data.startTime);
    const shiftEndMins = parseTimeToMinutes(data.endTime);
    const bStartMins = parseTimeToMinutes(data.breakStartTime);
    const bEndMins = parseTimeToMinutes(data.breakEndTime);

    if (bStartMins === null) {
      errs.breakWindow = 'Break Start Time is required.';
    } else if (bEndMins === null) {
      errs.breakWindow = 'Break End Time is required.';
    } else if (bEndMins - bStartMins !== 60) {
      errs.breakWindow = 'Break window must span exactly 60 minutes (e.g. 01:00 PM to 02:00 PM).';
    } else if (
      shiftStartMins !== null &&
      shiftEndMins !== null &&
      shiftEndMins > shiftStartMins &&
      (bStartMins < shiftStartMins || bEndMins > shiftEndMins)
    ) {
      errs.breakWindow = 'Break window must fall inside the office shift hours.';
    }

    const gNum = typeof data.graceMin === 'number' ? data.graceMin : parseInt(String(data.graceMin), 10);
    if (isNaN(gNum) || gNum < 0 || gNum > 120) {
      errs.graceMin = 'Grace period must be between 0 and 120 minutes.';
    }

    return errs;
  };

  const handleSaveCalibration = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeOffice) return;

    const errors = validateOfficeInputs({
      name: officeName,
      code: officeCode,
      locality: officeLocality,
      city: officeCity,
      state: officeState,
      pin: String(officePin),
      lat: latitude,
      lng: longitude,
      radius: radiusMeters,
      startTime: officeStartTime,
      endTime: officeEndTime,
      breakStartTime,
      breakEndTime,
      breakMin: 60,
      graceMin: gracePeriod,
    });

    if (Object.keys(errors).length > 0) {
      setMainErrors(errors);
      const firstMsg = Object.values(errors)[0];
      appAlert(firstMsg, 'Validation Error');
      return;
    }
    setMainErrors({});

    const formattedAddress = [officeLocality, officeCity, officeState, String(officePin)].filter(Boolean).join(', ') || activeOffice.address;

    const startParts = parseTimeToParts(officeStartTime, 10, 0, 'AM');
    const computedStart = buildTimeOutputs(startParts.hour, startParts.minute, startParts.ampm);

    const endParts = parseTimeToParts(officeEndTime, 5, 30, 'PM');
    const computedEnd = buildTimeOutputs(endParts.hour, endParts.minute, endParts.ampm);

    const ok = await updateOfficeCalibration(activeOffice.id, {
      office_name: officeName.trim(),
      name: officeName.trim(),
      office_code: officeCode.trim().toUpperCase(),
      code: officeCode.trim().toUpperCase(),
      address: formattedAddress,
      locality: officeLocality.trim(),
      office_locality: officeLocality.trim(),
      city: officeCity.trim(),
      office_city: officeCity.trim(),
      state: officeState.trim(),
      office_state: officeState.trim(),
      pin: String(officePin).trim(),
      office_pin: String(officePin).trim(),
      latitude: Number(latitude),
      office_lat: Number(latitude),
      longitude: Number(longitude),
      office_long: Number(longitude),
      radius_meters: Number(radiusMeters),
      geofence_radius: Number(radiusMeters),
      office_start_time: officeStartTimeIso || computedStart.isoTimestamp,
      shift_start_time: computedStart.display12h,
      office_end_time: officeEndTimeIso || computedEnd.isoTimestamp,
      shift_end_time: computedEnd.display12h,
      standard_break_allowance_minutes: 60,
      break_allowance: 60,
      break_allowence: 60,
      break_start_time: breakStartTime,
      break_end_time: breakEndTime,
      break_grace_period_minutes: Number(gracePeriod),
      grace_period: Number(gracePeriod),
      office_grace_period: Number(gracePeriod),
    });

    if (ok) {
      setBreakScheduleInfo({
        configured: true,
        break_start_time: breakStartTime,
        break_end_time: breakEndTime,
      });
      setIsEditingOffice(false);
      setSaveSuccess(true);
      setTimeout(() => setSaveSuccess(false), 4000);
    }
  };

  const handleCreateOffice = async (e: React.FormEvent) => {
    e.preventDefault();

    const errors = validateOfficeInputs({
      name: newOfficeName,
      code: newOfficeCode,
      locality: newOfficeLocality,
      city: newOfficeCity,
      state: newOfficeState,
      pin: newOfficePin,
      lat: newLatitude,
      lng: newLongitude,
      radius: newRadiusMeters,
      startTime: newOfficeStartTime,
      endTime: newOfficeEndTime,
      breakStartTime: newBreakStartTime,
      breakEndTime: newBreakEndTime,
      breakMin: 60,
      graceMin: newGracePeriod,
    });

    if (Object.keys(errors).length > 0) {
      setModalErrors(errors);
      const firstMsg = Object.values(errors)[0];
      appAlert(firstMsg, 'Validation Error');
      return;
    }
    setModalErrors({});

    const lat = parseFloat(newLatitude);
    const lng = parseFloat(newLongitude);
    const formattedAddress = `${newOfficeLocality.trim()}, ${newOfficeCity.trim()}, ${newOfficeState.trim()} - ${newOfficePin.trim()}`;

    const startParts = parseTimeToParts(newOfficeStartTime, 10, 0, 'AM');
    const computedStart = buildTimeOutputs(startParts.hour, startParts.minute, startParts.ampm);

    const endParts = parseTimeToParts(newOfficeEndTime, 5, 30, 'PM');
    const computedEnd = buildTimeOutputs(endParts.hour, endParts.minute, endParts.ampm);

    setIsCreatingOffice(true);
    const success = await addOffice({
      office_name: newOfficeName.trim(),
      name: newOfficeName.trim(),
      office_code: newOfficeCode.trim().toUpperCase(),
      code: newOfficeCode.trim().toUpperCase(),
      address: formattedAddress,
      locality: newOfficeLocality.trim(),
      office_locality: newOfficeLocality.trim(),
      city: newOfficeCity.trim(),
      office_city: newOfficeCity.trim(),
      state: newOfficeState.trim(),
      office_state: newOfficeState.trim(),
      pin: newOfficePin.trim(),
      office_pin: newOfficePin.trim(),
      latitude: lat,
      office_lat: lat,
      longitude: lng,
      office_long: lng,
      radius_meters: Number(newRadiusMeters) || 100,
      geofence_radius: Number(newRadiusMeters) || 100,
      time_zone: 'Asia/Kolkata',
      working_days: [1, 2, 3, 4, 5, 6],
      standard_break_allowance_minutes: 60,
      break_allowance: 60,
      break_allowence: 60,
      break_start_time: newBreakStartTime,
      break_end_time: newBreakEndTime,
      break_grace_period_minutes: Number(newGracePeriod) || 15,
      grace_period: Number(newGracePeriod) || 15,
      office_grace_period: Number(newGracePeriod) || 15,
      shift_start_time: computedStart.display12h,
      office_start_time: newOfficeStartTimeIso || computedStart.isoTimestamp,
      shift_end_time: computedEnd.display12h,
      office_end_time: newOfficeEndTimeIso || computedEnd.isoTimestamp,
    });
    setIsCreatingOffice(false);

    if (success) {
      const createdName = newOfficeName.trim();
      const createdCode = newOfficeCode.trim().toUpperCase();
      const createdLocation = `${newOfficeCity.trim()}, ${newOfficeState.trim()}`;

      setIsAddModalOpen(false);
      setNewOfficeName('');
      setNewOfficeCode('');
      setNewOfficeLocality('');
      setNewOfficeCity('');
      setNewOfficeState('');
      setNewOfficePin('');
      setNewLatitude('');
      setNewLongitude('');
      setNewRadiusMeters(100);
      setNewOfficeStartTime('10:00 AM');
      setNewOfficeStartTimeIso('');
      setNewOfficeEndTime('05:30 PM');
      setNewOfficeEndTimeIso('');
      setNewBreakStartTime('01:00 PM');
      setNewBreakEndTime('02:00 PM');
      setModalErrors({});
      setRegistrationPopup({
        officeName: createdName,
        officeCode: createdCode,
        location: createdLocation,
      });
    }
  };

  if (!isSuperAdmin) {
    return (
      <div className="p-8 text-center bg-white rounded-2xl border border-slate-200">
        <Shield className="w-12 h-12 text-rose-500 mx-auto mb-3" />
        <h3 className="text-lg font-bold text-slate-900">Restricted Super Admin Area</h3>
        <p className="text-xs text-slate-500 mt-1">
          Only Super Administrators hold system authority to create offices and calibrate GPS geofences.
        </p>
      </div>
    );
  }

  const excessBreakThreshold = Number(breakAllowance) + Number(gracePeriod);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-xl sm:text-2xl font-extrabold text-slate-900 tracking-tight">
              Office & Geofence Calibration Desk
            </h2>
            <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold uppercase bg-indigo-100 text-indigo-900">
              Super Admin Authority
            </span>
          </div>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
            Register multiple office divisions, configure distinct locality addresses, geofence radius boundaries, and working timings.
          </p>
        </div>

        {/* Action: Add Office Button */}
        <button
          onClick={() => setIsAddModalOpen(true)}
          className="inline-flex items-center gap-2 px-4 py-2.5 bg-blue-600 hover:bg-blue-700 active:bg-blue-800 text-white font-bold rounded-xl text-xs sm:text-sm shadow-md hover:shadow-lg transition cursor-pointer self-start sm:self-auto"
        >
          <Plus className="w-4 h-4" />
          <span>Add New Office / Division</span>
        </button>
      </div>

      {/* Total Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4">
        <div className="p-4 bg-gradient-to-br from-indigo-50/80 via-white to-white rounded-2xl border border-indigo-200/80 shadow-xs flex items-center justify-between gap-3">
          <div className="flex items-center gap-3.5">
            <div className="p-2.5 rounded-xl bg-indigo-100 text-indigo-700 flex-shrink-0">
              <Building2 className="w-5 h-5" />
            </div>
            <div>
              <p className="text-[10px] font-bold uppercase tracking-wider text-indigo-700">
                Total Registered Offices
              </p>
              <p className="text-2xl font-extrabold text-slate-900">{offices.length}</p>
              <p className="text-[10px] text-slate-500">Active divisions with geofence calibration</p>
            </div>
          </div>
        </div>

        <div className="p-4 bg-gradient-to-br from-blue-50/80 via-white to-white rounded-2xl border border-blue-200/80 shadow-xs flex items-center justify-between gap-3">
          <div className="flex items-center gap-3.5">
            <div className="p-2.5 rounded-xl bg-blue-100 text-blue-700 flex-shrink-0">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <p className="text-[10px] font-bold uppercase tracking-wider text-blue-700">
                Total Office Admins
              </p>
              <p className="text-2xl font-extrabold text-slate-900">
                {admins.filter((a) => a.role !== 'super_admin').length}
              </p>
              <p className="text-[10px] text-slate-500">Administrators managing offices</p>
            </div>
          </div>
        </div>

        <div className="p-4 bg-gradient-to-br from-emerald-50/80 via-white to-white rounded-2xl border border-emerald-200/80 shadow-xs flex items-center justify-between gap-3">
          <div className="flex items-center gap-3.5">
            <div className="p-2.5 rounded-xl bg-emerald-100 text-emerald-700 flex-shrink-0">
              <Users className="w-5 h-5" />
            </div>
            <div>
              <p className="text-[10px] font-bold uppercase tracking-wider text-emerald-700">
                Total Employees Across Offices
              </p>
              <p className="text-2xl font-extrabold text-slate-900">{employees.length}</p>
              <p className="text-[10px] text-slate-500">Enrolled personnel assigned to offices</p>
            </div>
          </div>
        </div>
      </div>

      {/* Multi-Office Overview Cards */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-5">
        <div className="flex items-center justify-between mb-3 pb-2 border-b border-slate-100">
          <div className="flex items-center gap-2">
            <Building2 className="w-4 h-4 text-blue-600" />
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-900">
              Registered Office Jurisdictions ({offices.length})
            </h3>
          </div>
          <span className="text-[11px] text-slate-500">
            Click an office card to view details &amp; calibrate settings
          </span>
        </div>

        {offices.length === 0 ? (
          <div className="text-center py-8 px-4 bg-slate-50 rounded-xl border border-dashed border-slate-300">
            <Building2 className="w-10 h-10 text-slate-400 mx-auto mb-2" />
            <h4 className="text-sm font-bold text-slate-800">No Offices Registered Yet</h4>
            <p className="text-xs text-slate-500 max-w-md mx-auto mt-1 mb-4">
              Register your organization's primary office or branch divisions to calibrate GPS geofence boundaries and policy timings.
            </p>
            <button
              onClick={() => setIsAddModalOpen(true)}
              className="inline-flex items-center gap-2 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-xl text-xs transition cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Add First Office</span>
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {offices.map((off) => {
              const isSelected = off.id === selectedOfficeId;
              const displayLoc = off.locality || off.office_locality || '';
              const displayCity = off.city || off.office_city || '';
              const displayAddress = [displayLoc, displayCity].filter(Boolean).join(', ') || off.address;
              const adminCount = getOfficeAdminCount(off.id);
              const empCount = getOfficeEmployeeCount(off.id);

              return (
                <div
                  key={off.id}
                  onClick={() => handleOfficeSelect(off.id)}
                  className={`p-3.5 rounded-xl border transition-all cursor-pointer relative group ${isSelected
                    ? 'border-indigo-600 bg-indigo-50/40 ring-2 ring-indigo-500/20 shadow-sm'
                    : 'border-slate-200 hover:border-blue-400 bg-white hover:bg-slate-50'
                    }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <h4 className="text-xs font-bold text-slate-900 truncate">
                          {off.office_name}
                        </h4>
                        {off.office_code && (
                          <span className="px-1.5 py-0.5 rounded text-[10px] font-extrabold uppercase font-mono bg-blue-100 text-blue-800 border border-blue-200 flex-shrink-0">
                            {off.office_code}
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-slate-500 truncate mt-0.5">
                        {displayAddress}
                      </p>
                    </div>
                    {isSelected && (
                      <span className="p-1 rounded-full bg-indigo-600 text-white flex-shrink-0">
                        <CheckCircle2 className="w-3 h-3" />
                      </span>
                    )}
                  </div>

                  <div className="mt-2.5 pt-2 border-t border-slate-100/80 flex flex-wrap items-center justify-between gap-2 text-[10px] font-mono text-slate-600">
                    <span className="flex items-center gap-1">
                      <MapPin className="w-3 h-3 text-indigo-500" />
                      {Number(off.latitude ?? off.office_lat ?? 0).toFixed(4)}, {Number(off.longitude ?? off.office_long ?? 0).toFixed(4)}
                    </span>
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-blue-50 text-blue-800 border border-blue-200 font-bold">
                        <ShieldCheck className="w-3 h-3 text-blue-600" />
                        {adminCount} {adminCount === 1 ? 'Admin' : 'Admins'}
                      </span>
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200 font-bold">
                        <Users className="w-3 h-3 text-emerald-600" />
                        {empCount} {empCount === 1 ? 'Employee' : 'Employees'}
                      </span>
                      <span className="px-1.5 py-0.5 rounded bg-slate-100 font-bold text-slate-700">
                        {off.radius_meters || off.geofence_radius || 100}m
                      </span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {saveSuccess && (
        <div className="p-4 bg-emerald-50 border border-emerald-200 text-emerald-900 rounded-xl flex items-center gap-2.5 text-xs font-bold animate-fade-in">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 flex-shrink-0" />
          <span>
            Office calibration updated successfully! Mobile application geofence and break thresholds are now calibrated for {officeName}.
          </span>
        </div>
      )}

      {/* Selected Office Details / Edit Calibration Popup Modal (Matching Admin View Modal) */}
      {activeOffice && (
        <div
          className="fixed inset-0 z-50 !mt-0 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs"
          onClick={() => {
            setSelectedOfficeId('');
            setIsEditingOffice(false);
          }}
        >
          <div
            className="bg-white rounded-2xl shadow-2xl border border-slate-200 max-w-6xl w-full max-h-[94vh] flex flex-col overflow-hidden animate-fade-in"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Dark Header matching Admin View Card */}
            <div className="px-6 py-4 bg-gradient-to-r from-slate-900 to-indigo-950 text-white flex items-center justify-between gap-4 flex-shrink-0">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-xl bg-indigo-600 flex items-center justify-center font-extrabold text-sm flex-shrink-0 shadow-xs">
                  <Building2 className="w-5 h-5 text-white" />
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h3 className="font-bold text-base truncate">
                      {isEditingOffice ? `Edit / Calibrate — ${activeOffice.office_name}` : activeOffice.office_name}
                    </h3>
                    {activeOffice.office_code && (
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase font-mono bg-indigo-500/20 text-indigo-200 border border-indigo-400/40">
                        {activeOffice.office_code}
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-indigo-200 truncate">
                    {isEditingOffice
                      ? 'Update office details, GPS geofence boundary, and 60-minute break window'
                      : 'Registered Office Details & Policy Configuration'}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => {
                  setSelectedOfficeId('');
                  setIsEditingOffice(false);
                }}
                className="text-slate-300 hover:text-white p-1 rounded-lg cursor-pointer"
                title="Close Office Details"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {!isEditingOffice ? (
              <>
                {/* Body */}
                <div className="p-6 space-y-4 text-xs overflow-y-auto flex-1">
                  {/* Clickable Registered Admins & Employees Summary Cards */}
                  {(() => {
                    const officeEmpCount = getOfficeEmployeeCount(activeOffice.id);
                    const officeAdminCount = getOfficeAdminCount(activeOffice.id);
                    return (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <button
                          type="button"
                          onClick={() => setIsAdminsModalOpen(true)}
                          className="p-3.5 bg-slate-50 hover:bg-indigo-50/60 rounded-xl border border-slate-200/80 hover:border-indigo-300 flex items-center justify-between gap-3 text-left transition cursor-pointer group"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <div className="w-10 h-10 rounded-xl bg-indigo-100 text-indigo-700 flex items-center justify-center flex-shrink-0">
                              <ShieldCheck className="w-5 h-5" />
                            </div>
                            <div className="min-w-0">
                              <span className="text-[10px] font-bold uppercase text-slate-400 block">
                                Registered Admins
                              </span>
                              <p className="font-extrabold text-slate-900 text-base font-mono">
                                {officeAdminCount}
                              </p>
                            </div>
                          </div>
                          <span className="inline-flex items-center gap-1 text-[11px] font-bold text-indigo-600 group-hover:translate-x-0.5 transition-transform">
                            <span>View All</span>
                            <ArrowUpRight className="w-3.5 h-3.5" />
                          </span>
                        </button>

                        <button
                          type="button"
                          onClick={() => setIsEmployeesModalOpen(true)}
                          className="p-3.5 bg-slate-50 hover:bg-emerald-50/60 rounded-xl border border-slate-200/80 hover:border-emerald-300 flex items-center justify-between gap-3 text-left transition cursor-pointer group"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <div className="w-10 h-10 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center flex-shrink-0">
                              <Users className="w-5 h-5" />
                            </div>
                            <div className="min-w-0">
                              <span className="text-[10px] font-bold uppercase text-slate-400 block">
                                Registered Employees
                              </span>
                              <p className="font-extrabold text-slate-900 text-base font-mono">
                                {officeEmpCount}
                              </p>
                            </div>
                          </div>
                          <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700 group-hover:translate-x-0.5 transition-transform">
                            <span>View All</span>
                            <ArrowUpRight className="w-3.5 h-3.5" />
                          </span>
                        </button>
                      </div>
                    );
                  })()}

                  {/* Detail Cards */}
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                    {/* Location & Address */}
                    <div className="p-3.5 bg-slate-50 rounded-xl border border-slate-200/80 space-y-2">
                      <span className="text-[10px] font-bold uppercase text-slate-400 flex items-center gap-1.5">
                        <MapPin className="w-3.5 h-3.5 text-indigo-600" />
                        Location &amp; Address
                      </span>
                      <div className="space-y-1 text-slate-700">
                        <p><span className="font-semibold text-slate-500">Locality:</span> <span className="font-bold text-slate-900">{activeOffice.locality || activeOffice.office_locality || '—'}</span></p>
                        <p><span className="font-semibold text-slate-500">City:</span> <span className="font-bold text-slate-900">{activeOffice.city || activeOffice.office_city || '—'}</span></p>
                        <p><span className="font-semibold text-slate-500">State:</span> <span className="font-bold text-slate-900">{activeOffice.state || activeOffice.office_state || '—'}</span></p>
                        <p><span className="font-semibold text-slate-500">Area PIN:</span> <span className="font-mono font-bold text-slate-900">{activeOffice.pin || activeOffice.office_pin || '—'}</span></p>
                      </div>
                    </div>

                    {/* GPS Geofence */}
                    <div className="p-3.5 bg-slate-50 rounded-xl border border-slate-200/80 space-y-2">
                      <span className="text-[10px] font-bold uppercase text-slate-400 flex items-center gap-1.5">
                        <Compass className="w-3.5 h-3.5 text-blue-600" />
                        GPS Geofence Boundary
                      </span>
                      <div className="space-y-1 text-slate-700 font-mono">
                        <p><span className="font-sans font-semibold text-slate-500">Latitude:</span> <span className="font-bold text-slate-900">{Number(activeOffice.latitude ?? activeOffice.office_lat ?? 0).toFixed(6)}° N</span></p>
                        <p><span className="font-sans font-semibold text-slate-500">Longitude:</span> <span className="font-bold text-slate-900">{Number(activeOffice.longitude ?? activeOffice.office_long ?? 0).toFixed(6)}° E</span></p>
                        <p><span className="font-sans font-semibold text-slate-500">Radius:</span> <span className="font-bold text-blue-700">{activeOffice.radius_meters || activeOffice.geofence_radius || 100} meters</span></p>
                      </div>
                    </div>

                    {/* Timings & Break Policy */}
                    <div className="p-3.5 bg-slate-50 rounded-xl border border-slate-200/80 space-y-2">
                      <span className="text-[10px] font-bold uppercase text-slate-400 flex items-center gap-1.5">
                        <Clock className="w-3.5 h-3.5 text-emerald-600" />
                        Timings &amp; Break Policy
                      </span>
                      <div className="space-y-1 text-slate-700">
                        <p><span className="font-semibold text-slate-500">Start Time:</span> <span className="font-mono font-bold text-slate-900">{activeOffice.office_start_time || activeOffice.shift_start_time || '10:00 AM'}</span></p>
                        <p><span className="font-semibold text-slate-500">End Time:</span> <span className="font-mono font-bold text-slate-900">{activeOffice.office_end_time || activeOffice.shift_end_time || '05:30 PM'}</span></p>
                        <p>
                          <span className="font-semibold text-slate-500">Break Window:</span>{' '}
                          {breakScheduleInfo ? (
                            breakScheduleInfo.configured && breakScheduleInfo.break_start_time && breakScheduleInfo.break_end_time ? (
                              <span className="font-mono font-bold text-blue-700">
                                {breakScheduleInfo.break_start_time} – {breakScheduleInfo.break_end_time}
                              </span>
                            ) : (
                              <span className="text-amber-600 font-semibold">Not configured</span>
                            )
                          ) : activeOffice.break_start_time && activeOffice.break_end_time ? (
                            <span className="font-mono font-bold text-blue-700">
                              {activeOffice.break_start_time} – {activeOffice.break_end_time}
                            </span>
                          ) : (
                            <span className="text-amber-600 font-semibold">Not configured</span>
                          )}
                        </p>
                        <p><span className="font-semibold text-slate-500">Break Allowance:</span> <span className="font-mono font-bold text-slate-900">60 mins (Fixed)</span></p>
                        <p><span className="font-semibold text-slate-500">Grace Period:</span> <span className="font-mono font-bold text-slate-900">{activeOffice.grace_period ?? activeOffice.break_grace_period_minutes ?? 15} mins</span></p>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Footer matching Admin View Card */}
                <div className="px-6 py-3.5 bg-slate-50 border-t border-slate-100 flex items-center justify-end gap-2 flex-shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedOfficeId('');
                      setIsEditingOffice(false);
                    }}
                    className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 border border-slate-300 hover:bg-slate-100 cursor-pointer"
                  >
                    Close
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsEditingOffice(true)}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold bg-indigo-600 hover:bg-indigo-700 text-white shadow-sm cursor-pointer"
                  >
                    <Compass className="w-3.5 h-3.5" />
                    <span>Edit / Calibrate Office</span>
                  </button>
                </div>
              </>
            ) : (
              <form onSubmit={handleSaveCalibration} className="flex flex-col flex-1 min-h-0 overflow-hidden">
                <div className="p-6 space-y-5 overflow-y-auto flex-1">
                  {Object.keys(mainErrors).length > 0 && (
                    <div className="p-4 bg-rose-50 border border-rose-200 rounded-xl text-rose-800 text-xs font-semibold flex items-center gap-2.5">
                      <AlertTriangle className="w-4 h-4 text-rose-600 flex-shrink-0" />
                      <span>Please correct the errors in the highlighted fields below before saving.</span>
                    </div>
                  )}
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Section 1: Office Details & GPS Geofence */}
            <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-5 sm:p-6 space-y-4">
              <div className="flex items-center gap-2 pb-3 border-b border-slate-100">
                <div className="p-2 rounded-lg bg-indigo-50 text-indigo-600">
                  <MapPin className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="font-bold text-slate-900 text-sm">Geofence & Location Details</h3>
                  <p className="text-[11px] text-slate-500">Office address breakdown & GPS coordinates</p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-2">
                  <label className="block text-slate-700 font-bold uppercase tracking-wider text-[10px] mb-1">
                    Office Official Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={officeName}
                    onChange={(e) => {
                      setOfficeName(e.target.value);
                      if (mainErrors.name) setMainErrors((p) => { const n = { ...p }; delete n.name; return n; });
                    }}
                    placeholder="e.g. Headquarters Division"
                    className={`w-full px-3 py-2 bg-slate-50 border rounded-lg text-xs font-semibold focus:bg-white focus:ring-2 focus:ring-indigo-600 focus:outline-none ${mainErrors.name ? 'border-rose-500 bg-rose-50/30' : 'border-slate-300'
                      }`}
                  />
                  {mainErrors.name && (
                    <span className="text-[10px] text-rose-600 font-semibold mt-1 flex items-center gap-1">
                      <AlertTriangle className="w-3 h-3 flex-shrink-0" />
                      {mainErrors.name}
                    </span>
                  )}
                </div>

                <div>
                  <label className="block text-slate-700 font-bold uppercase tracking-wider text-[10px] mb-1">
                    Office Code *
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={10}
                    value={officeCode}
                    onChange={(e) => {
                      setOfficeCode(e.target.value.toUpperCase());
                      if (mainErrors.code) setMainErrors((p) => { const n = { ...p }; delete n.code; return n; });
                    }}
                    placeholder="e.g. TJB"
                    className={`w-full px-3 py-2 bg-slate-50 border rounded-lg text-xs font-bold uppercase font-mono tracking-wider focus:bg-white focus:ring-2 focus:ring-indigo-600 focus:outline-none ${mainErrors.code ? 'border-rose-500 bg-rose-50/30' : 'border-slate-300'
                      }`}
                  />
                  {mainErrors.code ? (
                    <span className="text-[10px] text-rose-600 font-semibold mt-1 flex items-center gap-1">
                      <AlertTriangle className="w-3 h-3 flex-shrink-0" />
                      {mainErrors.code}
                    </span>
                  ) : (
                    <span className="text-[10px] text-slate-400 mt-1 block">
                      Short form of the office name (e.g. <strong>HQ</strong>)
                    </span>
                  )}
                </div>
              </div>

              {/* Separate Address Fields */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-700 font-bold uppercase tracking-wider text-[10px] mb-1">
                    Office Locality *
                  </label>
                  <input
                    type="text"
                    required
                    value={officeLocality}
                    onChange={(e) => {
                      setOfficeLocality(e.target.value);
                      if (mainErrors.locality) setMainErrors((p) => { const n = { ...p }; delete n.locality; return n; });
                    }}
                    placeholder="e.g. Sakuntala Road / Sector 5"
                    className={`w-full px-3 py-2 bg-slate-50 border rounded-lg text-xs focus:bg-white focus:ring-2 focus:ring-indigo-600 focus:outline-none ${mainErrors.locality ? 'border-rose-500 bg-rose-50/30' : 'border-slate-300'
                      }`}
                  />
                  {mainErrors.locality && (
                    <span className="text-[10px] text-rose-600 font-semibold mt-1 flex items-center gap-1">
                      <AlertTriangle className="w-3 h-3 flex-shrink-0" />
                      {mainErrors.locality}
                    </span>
                  )}
                </div>

                <div>
                  <label className="block text-slate-700 font-bold uppercase tracking-wider text-[10px] mb-1">
                    Office City *
                  </label>
                  <input
                    type="text"
                    required
                    value={officeCity}
                    onChange={(e) => {
                      setOfficeCity(e.target.value);
                      if (mainErrors.city) setMainErrors((p) => { const n = { ...p }; delete n.city; return n; });
                    }}
                    placeholder="e.g. Agartala"
                    className={`w-full px-3 py-2 bg-slate-50 border rounded-lg text-xs focus:bg-white focus:ring-2 focus:ring-indigo-600 focus:outline-none ${mainErrors.city ? 'border-rose-500 bg-rose-50/30' : 'border-slate-300'
                      }`}
                  />
                  {mainErrors.city && (
                    <span className="text-[10px] text-rose-600 font-semibold mt-1 flex items-center gap-1">
                      <AlertTriangle className="w-3 h-3 flex-shrink-0" />
                      {mainErrors.city}
                    </span>
                  )}
                </div>

                <div>
                  <label className="block text-slate-700 font-bold uppercase tracking-wider text-[10px] mb-1">
                    Office State *
                  </label>
                  <input
                    type="text"
                    required
                    value={officeState}
                    onChange={(e) => {
                      setOfficeState(e.target.value);
                      if (mainErrors.state) setMainErrors((p) => { const n = { ...p }; delete n.state; return n; });
                    }}
                    placeholder="e.g. Tripura"
                    className={`w-full px-3 py-2 bg-slate-50 border rounded-lg text-xs focus:bg-white focus:ring-2 focus:ring-indigo-600 focus:outline-none ${mainErrors.state ? 'border-rose-500 bg-rose-50/30' : 'border-slate-300'
                      }`}
                  />
                  {mainErrors.state && (
                    <span className="text-[10px] text-rose-600 font-semibold mt-1 flex items-center gap-1">
                      <AlertTriangle className="w-3 h-3 flex-shrink-0" />
                      {mainErrors.state}
                    </span>
                  )}
                </div>

                <div>
                  <label className="block text-slate-700 font-bold uppercase tracking-wider text-[10px] mb-1">
                    Office Area PIN (6 Digits) *
                  </label>
                  <input
                    type="text"
                    inputMode="numeric"
                    required
                    maxLength={6}
                    value={officePin}
                    onChange={(e) => {
                      const val = e.target.value.replace(/\D/g, '').slice(0, 6);
                      setOfficePin(val);
                      if (mainErrors.pin) setMainErrors((p) => { const n = { ...p }; delete n.pin; return n; });
                    }}
                    placeholder="e.g. 799001"
                    className={`w-full px-3 py-2 bg-slate-50 border rounded-lg text-xs font-mono focus:bg-white focus:ring-2 focus:ring-indigo-600 focus:outline-none ${mainErrors.pin ? 'border-rose-500 bg-rose-50/30' : 'border-slate-300'
                      }`}
                  />
                  {mainErrors.pin ? (
                    <span className="text-[10px] text-rose-600 font-semibold mt-1 flex items-center gap-1">
                      <AlertTriangle className="w-3 h-3 flex-shrink-0" />
                      {mainErrors.pin}
                    </span>
                  ) : (
                    <span className="text-[10px] text-slate-400 mt-1 block">
                      Must be exactly 6 digits (e.g. <strong>799001</strong>)
                    </span>
                  )}
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="text-slate-700 font-bold uppercase tracking-wider text-[10px]">
                    Geofence Coordinates *
                  </label>
                  <button
                    type="button"
                    onClick={handleFetchCurrentLocationForMain}
                    disabled={isLocatingMain}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 rounded-lg text-[11px] font-bold transition cursor-pointer disabled:opacity-60"
                  >
                    <LocateFixed className={`w-3.5 h-3.5 text-indigo-600 ${isLocatingMain ? 'animate-spin' : ''}`} />
                    <span>{isLocatingMain ? 'Detecting GPS...' : 'Fetch Current GPS on Premises'}</span>
                  </button>
                </div>

                {gpsMainStatus && (
                  <div
                    className={`mb-2 p-2 rounded-lg text-[11px] flex items-center gap-1.5 font-medium ${gpsMainStatus.type === 'success'
                      ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                      : 'bg-rose-50 text-rose-800 border border-rose-200'
                      }`}
                  >
                    {gpsMainStatus.type === 'success' ? (
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 flex-shrink-0" />
                    ) : (
                      <AlertTriangle className="w-3.5 h-3.5 text-rose-600 flex-shrink-0" />
                    )}
                    <span>{gpsMainStatus.message}</span>
                  </div>
                )}

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-slate-600 font-medium text-[10px] mb-1">
                      Latitude (°N) *
                    </label>
                    <input
                      type="number"
                      step="0.000001"
                      required
                      value={latitude}
                      onChange={(e) => {
                        setLatitude(parseFloat(e.target.value));
                        if (mainErrors.lat) setMainErrors((p) => { const n = { ...p }; delete n.lat; return n; });
                      }}
                      placeholder="23.831500"
                      className={`w-full px-3 py-2 bg-slate-50 border rounded-lg font-mono text-xs focus:bg-white focus:ring-2 focus:ring-indigo-600 focus:outline-none ${mainErrors.lat ? 'border-rose-500 bg-rose-50/30' : 'border-slate-300'
                        }`}
                    />
                    {mainErrors.lat && (
                      <span className="text-[10px] text-rose-600 font-semibold mt-1 block">
                        {mainErrors.lat}
                      </span>
                    )}
                  </div>

                  <div>
                    <label className="block text-slate-600 font-medium text-[10px] mb-1">
                      Longitude (°E) *
                    </label>
                    <input
                      type="number"
                      step="0.000001"
                      required
                      value={longitude}
                      onChange={(e) => {
                        setLongitude(parseFloat(e.target.value));
                        if (mainErrors.lng) setMainErrors((p) => { const n = { ...p }; delete n.lng; return n; });
                      }}
                      placeholder="91.286800"
                      className={`w-full px-3 py-2 bg-slate-50 border rounded-lg font-mono text-xs focus:bg-white focus:ring-2 focus:ring-indigo-600 focus:outline-none ${mainErrors.lng ? 'border-rose-500 bg-rose-50/30' : 'border-slate-300'
                        }`}
                    />
                    {mainErrors.lng && (
                      <span className="text-[10px] text-rose-600 font-semibold mt-1 block">
                        {mainErrors.lng}
                      </span>
                    )}
                  </div>
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-slate-700 font-bold uppercase tracking-wider text-[10px]">
                    Geofence Radius (Meters) *
                  </label>
                  <span className="text-xs font-mono font-bold text-indigo-700 bg-indigo-50 px-2 py-0.5 rounded">
                    {radiusMeters} m
                  </span>
                </div>
                <input
                  type="range"
                  min="50"
                  max="500"
                  step="10"
                  value={radiusMeters}
                  onChange={(e) => {
                    setRadiusMeters(parseInt(e.target.value));
                    if (mainErrors.radius) setMainErrors((p) => { const n = { ...p }; delete n.radius; return n; });
                  }}
                  className="w-full accent-indigo-600 cursor-pointer"
                />
                <div className="flex justify-between text-[10px] text-slate-400 mt-0.5">
                  <span>50m (Strict)</span>
                  <span>100m (Default)</span>
                  <span>500m (Wide Campus)</span>
                </div>
                {mainErrors.radius && (
                  <span className="text-[10px] text-rose-600 font-semibold mt-1 block">
                    {mainErrors.radius}
                  </span>
                )}
              </div>

              {/* Geofence Status Box */}
              <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 text-[11px] text-slate-600 space-y-1">
                <div className="flex items-center gap-1.5 font-bold text-slate-800">
                  <Compass className="w-3.5 h-3.5 text-indigo-600" />
                  <span>Geofence Enforcement Status: ACTIVE</span>
                </div>
                <p>
                  Staff mobile devices farther than <strong>{radiusMeters} meters</strong> from ({latitude}, {longitude}) cannot check in or complete breaks.
                </p>
              </div>
            </div>

            {/* Section 2: Office Working Timings & Break Policy */}
            <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-5 sm:p-6 space-y-4">
              <div className="flex items-center gap-2 pb-3 border-b border-slate-100">
                <div className="p-2 rounded-lg bg-blue-50 text-blue-600">
                  <Clock className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="font-bold text-slate-900 text-sm">Office Timings & Break Policy</h3>
                  <p className="text-[11px] text-slate-500">Dedicated start/end timings and excess break thresholds</p>
                </div>
              </div>

              {/* Separate Office Start Time & End Time */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <ClockTimePicker
                  label="Office Start Time"
                  value={officeStartTime}
                  onChange={(display12h, iso) => {
                    setOfficeStartTime(display12h);
                    setOfficeStartTimeIso(iso);
                    if (mainErrors.startTime) setMainErrors((p) => { const n = { ...p }; delete n.startTime; return n; });
                  }}
                  required
                  error={mainErrors.startTime}
                  hint="Select hours, minutes, and AM/PM"
                />

                <ClockTimePicker
                  label="Office End Time"
                  value={officeEndTime}
                  onChange={(display12h, iso) => {
                    setOfficeEndTime(display12h);
                    setOfficeEndTimeIso(iso);
                    if (mainErrors.endTime) setMainErrors((p) => { const n = { ...p }; delete n.endTime; return n; });
                  }}
                  required
                  error={mainErrors.endTime}
                  hint="Select hours, minutes, and AM/PM"
                />
              </div>

              {/* Break Schedule (Fixed 60m) & Grace Period */}
              <div className="p-3 bg-blue-50/50 rounded-xl border border-blue-100 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-slate-800 font-bold uppercase tracking-wider text-[10px]">
                    Scheduled Break Window *
                  </span>
                  <span className="px-2 py-0.5 bg-blue-100 text-blue-800 rounded-full text-[10px] font-bold">
                    60 mins (Fixed)
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <ClockTimePicker
                    label="Break Start Time"
                    required
                    value={breakStartTime}
                    onChange={(display12h) => {
                      setBreakStartTime(display12h);
                      const mins = parseTimeToMinutes(display12h);
                      if (mins !== null) {
                        setBreakEndTime(formatMinutesTo12h(mins + 60));
                      }
                      if (mainErrors.breakWindow) setMainErrors((p) => { const n = { ...p }; delete n.breakWindow; return n; });
                    }}
                    error={mainErrors.breakWindow}
                  />
                  <ClockTimePicker
                    label="Break End Time"
                    required
                    value={breakEndTime}
                    onChange={(display12h) => {
                      setBreakEndTime(display12h);
                      if (mainErrors.breakWindow) setMainErrors((p) => { const n = { ...p }; delete n.breakWindow; return n; });
                    }}
                    error={mainErrors.breakWindow}
                  />
                </div>
                {mainErrors.breakWindow ? (
                  <span className="text-[10px] text-rose-600 font-semibold block">{mainErrors.breakWindow}</span>
                ) : (
                  <p className="text-[10px] text-slate-500">
                    Must span exactly 60 minutes inside the office shift window.
                  </p>
                )}

                <div>
                  <label className="block text-slate-800 font-bold uppercase tracking-wider text-[10px] mb-1">
                    Grace Period (Minutes) *
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      type="number"
                      min="0"
                      max="120"
                      required
                      value={gracePeriod}
                      onChange={(e) => {
                        setGracePeriod(parseInt(e.target.value) || 0);
                        if (mainErrors.graceMin) setMainErrors((p) => { const n = { ...p }; delete n.graceMin; return n; });
                      }}
                      className={`w-24 px-3 py-1.5 bg-white border rounded-lg text-xs font-bold text-slate-900 font-mono ${mainErrors.graceMin ? 'border-rose-500' : 'border-slate-300'
                        }`}
                    />
                    <span className="text-xs text-slate-600 font-medium">Minutes Buffer (Standard: 15 min)</span>
                  </div>
                  {mainErrors.graceMin ? (
                    <span className="text-[10px] text-rose-600 font-semibold mt-1 block">{mainErrors.graceMin}</span>
                  ) : (
                    <p className="text-[10px] text-slate-500 mt-1">
                      Buffer time before triggering excess break alert notifications.
                    </p>
                  )}
                </div>

                {/* Excess Break Calculation Pill */}
                <div className="pt-2 border-t border-blue-200/60 flex items-center justify-between">
                  <span className="text-xs font-bold text-amber-900">
                    Excess Break Alert Threshold:
                  </span>
                  <span className="text-xs font-mono font-extrabold text-amber-800 bg-amber-100 px-2 py-0.5 rounded border border-amber-300">
                    {excessBreakThreshold} minutes
                  </span>
                </div>
              </div>

              <div className="p-3 bg-amber-50/70 rounded-xl border border-amber-200 text-[11px] text-amber-900 flex items-start gap-2">
                <Info className="w-4 h-4 text-amber-600 flex-shrink-0 mt-0.5" />
                  <span>
                    <strong>Automatic Alert Rule:</strong> Any employee whose total break duration exceeds <strong>{excessBreakThreshold} minutes</strong> will immediately trigger the high-priority banner on the Live Attendance Dashboard.
                  </span>
                </div>
              </div>
            </div>
          </div>

                {/* Footer */}
                <div className="px-6 py-3.5 bg-slate-50 border-t border-slate-100 flex items-center justify-between gap-2 flex-shrink-0">
                  <button
                    type="button"
                    onClick={() => setIsEditingOffice(false)}
                    className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 border border-slate-300 hover:bg-slate-100 cursor-pointer"
                  >
                    Back to Details
                  </button>
                  <button
                    type="submit"
                    className="inline-flex items-center gap-2 px-5 py-2 bg-indigo-600 hover:bg-indigo-700 active:bg-indigo-800 text-white font-bold rounded-xl text-xs shadow-sm transition cursor-pointer"
                  >
                    <Save className="w-4 h-4" />
                    <span>Save &amp; Apply Calibration</span>
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL: ADD NEW OFFICE / DIVISION                                          */}
      {/* ========================================================================= */}
      {isAddModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-navy-950/60 backdrop-blur-xs">
          <div className="bg-white w-full max-w-2xl rounded-2xl shadow-2xl border border-slate-200 overflow-hidden flex flex-col max-h-[90vh]">
            {/* Modal Header */}
            <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between bg-slate-50">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-lg bg-blue-100 text-blue-700">
                  <Building2 className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-bold text-slate-900 text-sm sm:text-base">
                    Add New Office / Branch Division
                  </h3>
                  <p className="text-xs text-slate-500">
                    Register a new office branch with separate locality, timings, and geofence boundary
                  </p>
                </div>
              </div>
              <button
                onClick={() => setIsAddModalOpen(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-200/60 transition cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Body */}
            <form onSubmit={handleCreateOffice} className="p-6 overflow-y-auto space-y-4">
              {Object.keys(modalErrors).length > 0 && (
                <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-rose-800 text-xs font-semibold flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 text-rose-600 flex-shrink-0" />
                  <span>Please fix the highlighted errors below before registering this office.</span>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-2">
                  <label className="block text-slate-700 font-bold uppercase tracking-wider text-[10px] mb-1">
                    Office Official Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={newOfficeName}
                    onChange={(e) => {
                      setNewOfficeName(e.target.value);
                      if (modalErrors.name) setModalErrors((p) => { const n = { ...p }; delete n.name; return n; });
                    }}
                    placeholder="e.g. Headquarters Division"
                    className={`w-full px-3.5 py-2.5 bg-slate-50 border rounded-lg text-xs font-semibold focus:bg-white focus:ring-2 focus:ring-blue-600 focus:outline-none ${modalErrors.name ? 'border-rose-500 bg-rose-50/30' : 'border-slate-300'
                      }`}
                  />
                  {modalErrors.name && (
                    <span className="text-[10px] text-rose-600 font-semibold mt-1 flex items-center gap-1">
                      <AlertTriangle className="w-3 h-3 flex-shrink-0" />
                      {modalErrors.name}
                    </span>
                  )}
                </div>

                <div>
                  <label className="block text-slate-700 font-bold uppercase tracking-wider text-[10px] mb-1">
                    Office Code *
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={10}
                    value={newOfficeCode}
                    onChange={(e) => {
                      setNewOfficeCode(e.target.value.toUpperCase());
                      if (modalErrors.code) setModalErrors((p) => { const n = { ...p }; delete n.code; return n; });
                    }}
                    placeholder="e.g. TJB"
                    className={`w-full px-3.5 py-2.5 bg-slate-50 border rounded-lg text-xs font-bold uppercase font-mono tracking-wider focus:bg-white focus:ring-2 focus:ring-blue-600 focus:outline-none ${modalErrors.code ? 'border-rose-500 bg-rose-50/30' : 'border-slate-300'
                      }`}
                  />
                  {modalErrors.code ? (
                    <span className="text-[10px] text-rose-600 font-semibold mt-1 flex items-center gap-1">
                      <AlertTriangle className="w-3 h-3 flex-shrink-0" />
                      {modalErrors.code}
                    </span>
                  ) : (
                    <span className="text-[10px] text-slate-400 mt-1 block">
                      Short form of the office name (e.g. <strong>HQ</strong>)
                    </span>
                  )}
                </div>
              </div>

              {/* 4 Separate Address Fields: Locality, City, State, Area PIN */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-700 font-bold uppercase tracking-wider text-[10px] mb-1">
                    Office Locality *
                  </label>
                  <input
                    type="text"
                    required
                    value={newOfficeLocality}
                    onChange={(e) => {
                      setNewOfficeLocality(e.target.value);
                      if (modalErrors.locality) setModalErrors((p) => { const n = { ...p }; delete n.locality; return n; });
                    }}
                    placeholder="e.g. Sakuntala Road / Sector 4"
                    className={`w-full px-3 py-2 bg-slate-50 border rounded-lg text-xs focus:bg-white focus:ring-2 focus:ring-blue-600 focus:outline-none ${modalErrors.locality ? 'border-rose-500 bg-rose-50/30' : 'border-slate-300'
                      }`}
                  />
                  {modalErrors.locality && (
                    <span className="text-[10px] text-rose-600 font-semibold mt-1 flex items-center gap-1">
                      <AlertTriangle className="w-3 h-3 flex-shrink-0" />
                      {modalErrors.locality}
                    </span>
                  )}
                </div>

                <div>
                  <label className="block text-slate-700 font-bold uppercase tracking-wider text-[10px] mb-1">
                    Office City *
                  </label>
                  <input
                    type="text"
                    required
                    value={newOfficeCity}
                    onChange={(e) => {
                      setNewOfficeCity(e.target.value);
                      if (modalErrors.city) setModalErrors((p) => { const n = { ...p }; delete n.city; return n; });
                    }}
                    placeholder="e.g. Agartala"
                    className={`w-full px-3 py-2 bg-slate-50 border rounded-lg text-xs focus:bg-white focus:ring-2 focus:ring-blue-600 focus:outline-none ${modalErrors.city ? 'border-rose-500 bg-rose-50/30' : 'border-slate-300'
                      }`}
                  />
                  {modalErrors.city && (
                    <span className="text-[10px] text-rose-600 font-semibold mt-1 flex items-center gap-1">
                      <AlertTriangle className="w-3 h-3 flex-shrink-0" />
                      {modalErrors.city}
                    </span>
                  )}
                </div>

                <div>
                  <label className="block text-slate-700 font-bold uppercase tracking-wider text-[10px] mb-1">
                    Office State *
                  </label>
                  <input
                    type="text"
                    required
                    value={newOfficeState}
                    onChange={(e) => {
                      setNewOfficeState(e.target.value);
                      if (modalErrors.state) setModalErrors((p) => { const n = { ...p }; delete n.state; return n; });
                    }}
                    placeholder="e.g. Tripura"
                    className={`w-full px-3 py-2 bg-slate-50 border rounded-lg text-xs focus:bg-white focus:ring-2 focus:ring-blue-600 focus:outline-none ${modalErrors.state ? 'border-rose-500 bg-rose-50/30' : 'border-slate-300'
                      }`}
                  />
                  {modalErrors.state && (
                    <span className="text-[10px] text-rose-600 font-semibold mt-1 flex items-center gap-1">
                      <AlertTriangle className="w-3 h-3 flex-shrink-0" />
                      {modalErrors.state}
                    </span>
                  )}
                </div>

                <div>
                  <label className="block text-slate-700 font-bold uppercase tracking-wider text-[10px] mb-1">
                    Office Area PIN (6 Digits) *
                  </label>
                  <input
                    type="text"
                    inputMode="numeric"
                    required
                    maxLength={6}
                    value={newOfficePin}
                    onChange={(e) => {
                      const val = e.target.value.replace(/\D/g, '').slice(0, 6);
                      setNewOfficePin(val);
                      if (modalErrors.pin) setModalErrors((p) => { const n = { ...p }; delete n.pin; return n; });
                    }}
                    placeholder="e.g. 799001"
                    className={`w-full px-3 py-2 bg-slate-50 border rounded-lg text-xs font-mono focus:bg-white focus:ring-2 focus:ring-blue-600 focus:outline-none ${modalErrors.pin ? 'border-rose-500 bg-rose-50/30' : 'border-slate-300'
                      }`}
                  />
                  {modalErrors.pin ? (
                    <span className="text-[10px] text-rose-600 font-semibold mt-1 flex items-center gap-1">
                      <AlertTriangle className="w-3 h-3 flex-shrink-0" />
                      {modalErrors.pin}
                    </span>
                  ) : (
                    <span className="text-[10px] text-slate-400 mt-1 block">
                      Must be exactly 6 digits (e.g. <strong>799001</strong>)
                    </span>
                  )}
                </div>
              </div>

              {/* Coordinates Section with Fetch GPS Button */}
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="text-slate-700 font-bold uppercase tracking-wider text-[10px]">
                    Geofence GPS Coordinates *
                  </label>
                  <button
                    type="button"
                    onClick={handleFetchCurrentLocationForModal}
                    disabled={isLocatingModal}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 rounded-lg text-[11px] font-bold transition cursor-pointer disabled:opacity-60"
                  >
                    <LocateFixed className={`w-3.5 h-3.5 text-blue-600 ${isLocatingModal ? 'animate-spin' : ''}`} />
                    <span>{isLocatingModal ? 'Locating...' : 'Fetch Current Lat / Long (On Premises)'}</span>
                  </button>
                </div>

                {gpsModalStatus && (
                  <div
                    className={`mb-2 p-2 rounded-lg text-[11px] flex items-center gap-1.5 font-medium ${gpsModalStatus.type === 'success'
                      ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                      : 'bg-rose-50 text-rose-800 border border-rose-200'
                      }`}
                  >
                    {gpsModalStatus.type === 'success' ? (
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 flex-shrink-0" />
                    ) : (
                      <AlertTriangle className="w-3.5 h-3.5 text-rose-600 flex-shrink-0" />
                    )}
                    <span>{gpsModalStatus.message}</span>
                  </div>
                )}

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-slate-600 font-medium text-[10px] mb-1">
                      Latitude (°N) *
                    </label>
                    <input
                      type="number"
                      step="0.000001"
                      required
                      value={newLatitude}
                      onChange={(e) => {
                        setNewLatitude(e.target.value);
                        if (modalErrors.lat) setModalErrors((p) => { const n = { ...p }; delete n.lat; return n; });
                      }}
                      placeholder="e.g. 23.831500"
                      className={`w-full px-3.5 py-2.5 bg-slate-50 border rounded-lg font-mono text-xs focus:bg-white focus:ring-2 focus:ring-blue-600 focus:outline-none ${modalErrors.lat ? 'border-rose-500 bg-rose-50/30' : 'border-slate-300'
                        }`}
                    />
                    {modalErrors.lat && (
                      <span className="text-[10px] text-rose-600 font-semibold mt-1 block">{modalErrors.lat}</span>
                    )}
                  </div>

                  <div>
                    <label className="block text-slate-600 font-medium text-[10px] mb-1">
                      Longitude (°E) *
                    </label>
                    <input
                      type="number"
                      step="0.000001"
                      required
                      value={newLongitude}
                      onChange={(e) => {
                        setNewLongitude(e.target.value);
                        if (modalErrors.lng) setModalErrors((p) => { const n = { ...p }; delete n.lng; return n; });
                      }}
                      placeholder="e.g. 91.286800"
                      className={`w-full px-3.5 py-2.5 bg-slate-50 border rounded-lg font-mono text-xs focus:bg-white focus:ring-2 focus:ring-blue-600 focus:outline-none ${modalErrors.lng ? 'border-rose-500 bg-rose-50/30' : 'border-slate-300'
                        }`}
                    />
                    {modalErrors.lng && (
                      <span className="text-[10px] text-rose-600 font-semibold mt-1 block">{modalErrors.lng}</span>
                    )}
                  </div>
                </div>
              </div>

              {/* Geofence Radius */}
              <div>
                <label className="block text-slate-700 font-bold uppercase tracking-wider text-[10px] mb-1">
                  Geofence Radius (Meters) *
                </label>
                <input
                  type="number"
                  min="10"
                  max="50000"
                  required
                  value={newRadiusMeters}
                  onChange={(e) => {
                    setNewRadiusMeters(parseInt(e.target.value) || 100);
                    if (modalErrors.radius) setModalErrors((p) => { const n = { ...p }; delete n.radius; return n; });
                  }}
                  className={`w-full px-3.5 py-2.5 bg-slate-50 border rounded-lg font-mono text-xs focus:bg-white focus:ring-2 focus:ring-blue-600 focus:outline-none ${modalErrors.radius ? 'border-rose-500' : 'border-slate-300'
                    }`}
                />
                {modalErrors.radius ? (
                  <span className="text-[10px] text-rose-600 font-semibold mt-0.5 block">{modalErrors.radius}</span>
                ) : (
                  <span className="text-[10px] text-slate-400">Default: 100m (Permitted: 10m - 50,000m)</span>
                )}
              </div>

              {/* Office Start Time & End Time with Clock Pickers */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <ClockTimePicker
                  label="Office Start Time"
                  value={newOfficeStartTime}
                  onChange={(display12h, iso) => {
                    setNewOfficeStartTime(display12h);
                    setNewOfficeStartTimeIso(iso);
                    if (modalErrors.startTime) setModalErrors((p) => { const n = { ...p }; delete n.startTime; return n; });
                  }}
                  required
                  error={modalErrors.startTime}
                  hint="Select hours, minutes, and AM/PM"
                />

                <ClockTimePicker
                  label="Office End Time"
                  value={newOfficeEndTime}
                  onChange={(display12h, iso) => {
                    setNewOfficeEndTime(display12h);
                    setNewOfficeEndTimeIso(iso);
                    if (modalErrors.endTime) setModalErrors((p) => { const n = { ...p }; delete n.endTime; return n; });
                  }}
                  required
                  error={modalErrors.endTime}
                  hint="Select hours, minutes, and AM/PM"
                />
              </div>

              {/* Scheduled 60-Min Break Window & Grace Period */}
              <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-slate-700 font-bold uppercase tracking-wider text-[10px]">
                    Scheduled Break Window *
                  </span>
                  <span className="px-2 py-0.5 bg-blue-100 text-blue-800 rounded-full text-[10px] font-bold">
                    60 mins (Fixed)
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <ClockTimePicker
                    label="Break Start Time"
                    required
                    value={newBreakStartTime}
                    onChange={(display12h) => {
                      setNewBreakStartTime(display12h);
                      const mins = parseTimeToMinutes(display12h);
                      if (mins !== null) {
                        setNewBreakEndTime(formatMinutesTo12h(mins + 60));
                      }
                      if (modalErrors.breakWindow) setModalErrors((p) => { const n = { ...p }; delete n.breakWindow; return n; });
                    }}
                    error={modalErrors.breakWindow}
                  />
                  <ClockTimePicker
                    label="Break End Time"
                    required
                    value={newBreakEndTime}
                    onChange={(display12h) => {
                      setNewBreakEndTime(display12h);
                      if (modalErrors.breakWindow) setModalErrors((p) => { const n = { ...p }; delete n.breakWindow; return n; });
                    }}
                    error={modalErrors.breakWindow}
                  />
                </div>
                {modalErrors.breakWindow ? (
                  <span className="text-[10px] text-rose-600 font-semibold block">{modalErrors.breakWindow}</span>
                ) : (
                  <span className="text-[10px] text-slate-400 block">Must span exactly 60 minutes within the shift window.</span>
                )}

                <div>
                  <label className="block text-slate-700 font-bold uppercase tracking-wider text-[10px] mb-1">
                    Grace Period (Minutes) *
                  </label>
                  <input
                    type="number"
                    min="0"
                    max="120"
                    required
                    value={newGracePeriod}
                    onChange={(e) => {
                      setNewGracePeriod(parseInt(e.target.value) || 0);
                      if (modalErrors.graceMin) setModalErrors((p) => { const n = { ...p }; delete n.graceMin; return n; });
                    }}
                    placeholder="15"
                    className={`w-full px-3 py-2 bg-white border rounded-lg font-mono text-xs ${modalErrors.graceMin ? 'border-rose-500' : 'border-slate-300'
                      }`}
                  />
                  {modalErrors.graceMin ? (
                    <span className="text-[10px] text-rose-600 font-semibold mt-1 block">{modalErrors.graceMin}</span>
                  ) : (
                    <span className="text-[10px] text-amber-700 font-medium">Alert threshold: {60 + Number(newGracePeriod)}m</span>
                  )}
                </div>
              </div>

              {/* Action Buttons */}
              <div className="pt-4 border-t border-slate-100 flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setIsAddModalOpen(false)}
                  className="px-4 py-2 border border-slate-300 rounded-xl text-xs font-semibold text-slate-700 hover:bg-slate-100 transition cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isCreatingOffice}
                  className="px-5 py-2 bg-blue-600 hover:bg-blue-700 active:bg-blue-800 text-white rounded-xl text-xs font-bold shadow-md transition disabled:opacity-60 cursor-pointer"
                >
                  {isCreatingOffice ? 'Creating Office...' : 'Save & Register Office'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Designed Registration Success Popup Notification */}
      {registrationPopup && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setRegistrationPopup(null)}
        >
          <div
            className="bg-white rounded-2xl shadow-2xl border border-emerald-200 max-w-md w-full overflow-hidden animate-fade-in"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="h-2 bg-gradient-to-r from-emerald-500 via-teal-500 to-blue-500" />
            <div className="p-6 text-center space-y-4">
              <div className="flex justify-end -mt-2 -mr-2">
                <button
                  type="button"
                  onClick={() => setRegistrationPopup(null)}
                  className="p-1.5 text-slate-400 hover:text-slate-600 hover:bg-slate-100 rounded-lg transition cursor-pointer"
                  aria-label="Close notification"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="mx-auto w-14 h-14 rounded-full bg-emerald-100 border-4 border-emerald-50 flex items-center justify-center -mt-4">
                <CheckCircle2 className="w-8 h-8 text-emerald-600" />
              </div>

              <div>
                <h3 className="text-lg font-extrabold text-slate-900">
                  Office Registered Successfully!
                </h3>
                <p className="text-xs text-slate-500 mt-1">
                  Your new office division is now active and calibrated for GPS geofence attendance.
                </p>
              </div>

              <div className="p-3.5 bg-slate-50 rounded-xl border border-slate-200 text-left space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-slate-900 truncate">
                    {registrationPopup.officeName}
                  </span>
                  {registrationPopup.officeCode && (
                    <span className="px-2 py-0.5 rounded text-[10px] font-extrabold uppercase font-mono bg-blue-100 text-blue-800 border border-blue-200 flex-shrink-0">
                      {registrationPopup.officeCode}
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-1.5 text-[11px] text-slate-600">
                  <MapPin className="w-3.5 h-3.5 text-emerald-600 flex-shrink-0" />
                  <span>{registrationPopup.location}</span>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setRegistrationPopup(null)}
                className="w-full py-2.5 px-5 bg-emerald-600 hover:bg-emerald-700 active:bg-emerald-800 text-white font-bold rounded-xl text-xs shadow-md transition cursor-pointer"
              >
                Done & Continue
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Registered Employees Modal */}
      {isEmployeesModalOpen && activeOffice && (() => {
        const officeEmployees = employees.filter(
          (e) => e.office_id === activeOffice.id || (e as any).emp_official_id === activeOffice.id
        );
        return (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-navy-900/60 backdrop-blur-xs">
            <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 max-w-2xl w-full max-h-[85vh] flex flex-col overflow-hidden animate-fade-in">
              <div className="px-6 py-4 bg-gradient-to-r from-[#0D1B2A] to-[#1B263B] text-white flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="p-2 rounded-xl bg-emerald-500/20 text-emerald-300 flex-shrink-0">
                    <Users className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <h3 className="font-bold text-sm sm:text-base truncate">
                      Registered Employees — {activeOffice.office_name}
                    </h3>
                    <p className="text-[11px] text-slate-300 font-mono">
                      {activeOffice.office_code ? `${activeOffice.office_code} • ` : ''}
                      Total Staff: {officeEmployees.length}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setIsEmployeesModalOpen(false)}
                  className="text-slate-400 hover:text-white p-1 rounded-lg cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="p-4 sm:p-5 overflow-y-auto flex-1">
                {officeEmployees.length === 0 ? (
                  <div className="py-12 text-center text-xs text-slate-500">
                    <Users className="w-10 h-10 text-slate-300 mx-auto mb-2" />
                    No employees are currently registered in this office.
                  </div>
                ) : (
                  <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden">
                    {officeEmployees.map((emp) => {
                      const photoUrl = (emp as any).emp_photo_url || (emp as any).photo_url;
                      return (
                        <button
                          key={emp.id}
                          type="button"
                          onClick={() => {
                            setGlobalOfficeId(activeOffice.id);
                            setIsEmployeesModalOpen(false);
                            onNavigate?.('employees');
                          }}
                          className="w-full text-left p-3.5 flex items-center justify-between gap-3 hover:bg-slate-50 transition cursor-pointer group"
                          title="Open Employees Directory"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <div className="w-9 h-9 rounded-full bg-slate-200 text-slate-700 font-bold text-xs flex items-center justify-center overflow-hidden flex-shrink-0 border border-slate-200">
                              {photoUrl ? (
                                <img
                                  src={photoUrl}
                                  alt={emp.full_name}
                                  className="w-full h-full object-cover"
                                />
                              ) : (
                                emp.full_name.charAt(0)
                              )}
                            </div>
                            <div className="min-w-0">
                              <p className="font-bold text-xs text-slate-900 truncate group-hover:text-blue-700">
                                {emp.full_name}
                              </p>
                              <p className="text-[11px] text-slate-500 font-mono truncate">
                                {emp.employee_code || '—'} &bull; {emp.designation || 'Staff'}
                              </p>
                              <p className="text-[10px] text-slate-400 truncate">{emp.email}</p>
                            </div>
                          </div>
                          <div className="flex items-center gap-2 flex-shrink-0">
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                                emp.status === 'active'
                                  ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                  : 'bg-rose-50 text-rose-700 border border-rose-200'
                              }`}
                            >
                              {emp.status === 'active' ? 'Active' : 'Suspended'}
                            </span>
                            <ArrowUpRight className="w-3.5 h-3.5 text-slate-400 group-hover:text-blue-600" />
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              <div className="px-5 py-3 bg-slate-50 border-t border-slate-100 flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setGlobalOfficeId(activeOffice.id);
                    setIsEmployeesModalOpen(false);
                    onNavigate?.('employees');
                  }}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-bold bg-blue-600 hover:bg-blue-700 text-white cursor-pointer"
                >
                  <span>Go to Employees Page</span>
                  <ArrowUpRight className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setIsEmployeesModalOpen(false)}
                  className="px-4 py-1.5 rounded-lg text-xs font-semibold bg-slate-800 hover:bg-slate-900 text-white cursor-pointer"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Registered Admins Modal */}
      {isAdminsModalOpen && activeOffice && (() => {
        const officeAdmins = admins.filter(
          (a) =>
            a.role !== 'super_admin' &&
            ((Array.isArray(a.assigned_office_ids) && a.assigned_office_ids.includes(activeOffice.id)) ||
              (a as any).office_id === activeOffice.id ||
              (a as any).emp_official_id === activeOffice.id)
        );
        return (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-navy-900/60 backdrop-blur-xs">
            <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 max-w-2xl w-full max-h-[85vh] flex flex-col overflow-hidden animate-fade-in">
              <div className="px-6 py-4 bg-gradient-to-r from-[#0D1B2A] to-[#1B263B] text-white flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="p-2 rounded-xl bg-indigo-500/20 text-indigo-300 flex-shrink-0">
                    <ShieldCheck className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <h3 className="font-bold text-sm sm:text-base truncate">
                      Registered Admins — {activeOffice.office_name}
                    </h3>
                    <p className="text-[11px] text-slate-300 font-mono">
                      {activeOffice.office_code ? `${activeOffice.office_code} • ` : ''}
                      Assigned Admins: {officeAdmins.length}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setIsAdminsModalOpen(false)}
                  className="text-slate-400 hover:text-white p-1 rounded-lg cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="p-4 sm:p-5 overflow-y-auto flex-1">
                {officeAdmins.length === 0 ? (
                  <div className="py-12 text-center text-xs text-slate-500">
                    <ShieldCheck className="w-10 h-10 text-slate-300 mx-auto mb-2" />
                    No admins are currently assigned to this office.
                  </div>
                ) : (
                  <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden">
                    {officeAdmins.map((adm) => {
                      const photoUrl = (adm as any).emp_photo_url || (adm as any).photo_url;
                      return (
                        <button
                          key={adm.id}
                          type="button"
                          onClick={() => {
                            setIsAdminsModalOpen(false);
                            onNavigate?.('superadmin_admins');
                          }}
                          className="w-full text-left p-3.5 flex items-center justify-between gap-3 hover:bg-slate-50 transition cursor-pointer group"
                          title="Open Admin Management"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <div className="w-9 h-9 rounded-full bg-indigo-100 text-indigo-700 font-bold text-xs flex items-center justify-center overflow-hidden flex-shrink-0 border border-indigo-200">
                              {photoUrl ? (
                                <img
                                  src={photoUrl}
                                  alt={adm.full_name}
                                  className="w-full h-full object-cover"
                                />
                              ) : (
                                adm.full_name.charAt(0)
                              )}
                            </div>
                            <div className="min-w-0">
                              <p className="font-bold text-xs text-slate-900 truncate group-hover:text-indigo-700">
                                {adm.full_name}
                              </p>
                              <p className="text-[11px] text-slate-500 font-mono truncate">
                                {(adm as any).employee_code || 'ADMIN'} &bull; {(adm as any).designation || 'Office Admin'}
                              </p>
                              <p className="text-[10px] text-slate-400 truncate">{adm.email}</p>
                            </div>
                          </div>
                          <div className="flex items-center gap-2 flex-shrink-0">
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                                adm.status === 'active'
                                  ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                  : 'bg-rose-50 text-rose-700 border border-rose-200'
                              }`}
                            >
                              {adm.status === 'active' ? 'Active' : 'Suspended'}
                            </span>
                            <ArrowUpRight className="w-3.5 h-3.5 text-slate-400 group-hover:text-indigo-600" />
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              <div className="px-5 py-3 bg-slate-50 border-t border-slate-100 flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setIsAdminsModalOpen(false);
                    onNavigate?.('superadmin_admins');
                  }}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-bold bg-indigo-600 hover:bg-indigo-700 text-white cursor-pointer"
                >
                  <span>Go to Admin Management</span>
                  <ArrowUpRight className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setIsAdminsModalOpen(false)}
                  className="px-4 py-1.5 rounded-lg text-xs font-semibold bg-slate-800 hover:bg-slate-900 text-white cursor-pointer"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
};
