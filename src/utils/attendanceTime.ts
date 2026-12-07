/**
 * Shared helpers for parsing shift/attendance timestamps and computing late arrival / early exit.
 */

export function parseTimeToMinutes(value?: string | null): number | null {
  if (!value) return null;
  const trimmed = String(value).trim();
  if (!trimmed || trimmed === '—' || trimmed === '--:--') return null;

  // Match 12-hour format like "09:30 AM" or "1:42 PM"
  const ampmMatch = trimmed.match(/^(\d{1,2}):(\d{2})(?::\d{2})?\s*(AM|PM)$/i);
  if (ampmMatch) {
    let hours = Number(ampmMatch[1]);
    const mins = Number(ampmMatch[2]);
    const period = ampmMatch[3].toUpperCase();
    if (period === 'PM' && hours < 12) hours += 12;
    if (period === 'AM' && hours === 12) hours = 0;
    return hours * 60 + mins;
  }

  // Match 24-hour time-only format like "09:30" or "09:30:00"
  const timeOnlyMatch = trimmed.match(/^(\d{1,2}):(\d{2})(?::(\d{2}))?$/);
  if (timeOnlyMatch) {
    const hours = Number(timeOnlyMatch[1]);
    const mins = Number(timeOnlyMatch[2]);
    if (hours >= 0 && hours < 24 && mins >= 0 && mins < 60) {
      return hours * 60 + mins;
    }
  }

  // Fall back to ISO / Date string
  const parsed = new Date(trimmed);
  if (!isNaN(parsed.getTime())) {
    return parsed.getHours() * 60 + parsed.getMinutes();
  }

  return null;
}

export function formatTimeDisplay(value?: string | null, emptyLabel = '--:--'): string {
  if (!value) return emptyLabel;
  const trimmed = String(value).trim();
  if (!trimmed) return emptyLabel;

  // Format 24-hour time-only strings ("09:30" / "09:30:00") using today's date
  const timeOnlyMatch = trimmed.match(/^(\d{1,2}):(\d{2})(?::(\d{2}))?$/);
  if (timeOnlyMatch) {
    const d = new Date();
    d.setHours(Number(timeOnlyMatch[1]), Number(timeOnlyMatch[2]), Number(timeOnlyMatch[3] || 0), 0);
    return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  }

  const d = new Date(trimmed);
  if (isNaN(d.getTime())) return trimmed;
  return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

export function computeLateAndEarlyMinutes(params: {
  shiftStart?: string | null;
  shiftEnd?: string | null;
  checkIn?: string | null;
  checkOut?: string | null;
  backendLate?: number | null;
  backendEarly?: number | null;
}): { lateMins: number; earlyMins: number } {
  const rawLate = Number(params.backendLate ?? 0) || 0;
  const rawEarly = Number(params.backendEarly ?? 0) || 0;

  const shiftStartMins = parseTimeToMinutes(params.shiftStart);
  const checkInMins = parseTimeToMinutes(params.checkIn);
  const computedLate =
    shiftStartMins !== null && checkInMins !== null && checkInMins > shiftStartMins
      ? checkInMins - shiftStartMins
      : 0;

  const shiftEndMins = parseTimeToMinutes(params.shiftEnd);
  const checkOutMins = parseTimeToMinutes(params.checkOut);
  const computedEarly =
    shiftEndMins !== null && checkOutMins !== null && checkOutMins < shiftEndMins
      ? shiftEndMins - checkOutMins
      : 0;

  return {
    lateMins: rawLate > 0 ? rawLate : computedLate,
    earlyMins: rawEarly > 0 ? rawEarly : computedEarly,
  };
}
