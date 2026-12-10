import type { ScheduleEvent, TimeFormatId, TimeSlot } from '../types/schedule';

/**
 * Parses an "HH:MM" string into minutes from midnight (0..1440).
 */
export function timeToMinutes(hhmm: string): number {
  const match = /^(\d{1,2}):(\d{2})$/.exec(hhmm.trim());
  if (!match) return 0;
  const hours = Math.min(24, Math.max(0, Number(match[1])));
  const minutes = Math.min(59, Math.max(0, Number(match[2])));
  const total = hours * 60 + minutes;
  return Math.min(1440, Math.max(0, total));
}

/**
 * Formats minutes from midnight into "HH:MM" (24h, for inputs/ISO).
 */
export function minutesToTime(minutes: number): string {
  const clamped = Math.min(1440, Math.max(0, Math.round(minutes)));
  const h = Math.floor(clamped / 60);
  const m = clamped % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

/**
 * Formats minutes from midnight for display in 24h ("14:15") or 12h ("2:15 PM").
 */
export function formatDisplayTime(
  minutes: number,
  timeFormat: TimeFormatId = '24h'
): string {
  if (timeFormat === '24h') {
    return minutesToTime(minutes);
  }
  const clamped = Math.min(1439, Math.max(0, Math.round(minutes)));
  const h24 = Math.floor(clamped / 60);
  const m = clamped % 60;
  const period = h24 >= 12 ? 'PM' : 'AM';
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${h12}:${String(m).padStart(2, '0')} ${period}`;
}

export function formatTimeString(
  hhmm: string,
  timeFormat: TimeFormatId = '24h'
): string {
  if (!hhmm.trim()) return '';
  return formatDisplayTime(timeToMinutes(hhmm), timeFormat);
}

export function formatTimeRange(
  startMinutes: number,
  endMinutes: number,
  timeFormat: TimeFormatId = '24h'
): string {
  return `${formatDisplayTime(startMinutes, timeFormat)} – ${formatDisplayTime(endMinutes, timeFormat)}`;
}

export function formatDurationHours(totalMinutes: number): string {
  const hours = totalMinutes / 60;
  const formatted = Number.isInteger(hours) ? hours.toFixed(0) : hours.toFixed(1);
  return `${formatted} h/wk`;
}

/**
 * Generates sequential university/school time slots with uniform duration and breaks.
 */
export function generateTimeSlots(
  startMinutes: number,
  slotDuration: number,
  breakDuration: number,
  count: number,
  labelPrefix = 'Slot'
): TimeSlot[] {
  const slots: TimeSlot[] = [];
  let cursor = Math.max(0, startMinutes);
  const safeDuration = Math.max(15, slotDuration);
  const safeBreak = Math.max(0, breakDuration);

  for (let i = 0; i < count; i++) {
    const end = cursor + safeDuration;
    if (end > 1440) break;
    slots.push({
      id: `slot-gen-${i + 1}-${cursor}`,
      label: `${labelPrefix} ${i + 1}`,
      startMinutes: cursor,
      endMinutes: end,
    });
    cursor = end + safeBreak;
  }
  return slots;
}

/**
 * Computes clean grid start/end boundaries in minutes so that every configured
 * time slot and every visible event (including custom off-slot events) fits.
 */
export function computeGridBounds(
  timeSlots: TimeSlot[],
  visibleEvents: ScheduleEvent[]
): { startMinutes: number; endMinutes: number } {
  if (timeSlots.length === 0 && visibleEvents.length === 0) {
    return { startMinutes: 8 * 60, endMinutes: 18 * 60 };
  }

  let minMin = 1440;
  let maxMin = 0;

  for (const slot of timeSlots) {
    if (slot.startMinutes < minMin) minMin = slot.startMinutes;
    if (slot.endMinutes > maxMin) maxMin = slot.endMinutes;
  }

  for (const evt of visibleEvents) {
    if (evt.startMinutes < minMin) minMin = evt.startMinutes;
    if (evt.endMinutes > maxMin) maxMin = evt.endMinutes;
  }

  // Round out to clean 30-minute boundaries with slight breathing room
  const startMinutes = Math.max(0, Math.floor((minMin - 15) / 60) * 60);
  const endMinutes = Math.min(1440, Math.ceil((maxMin + 15) / 60) * 60);

  if (endMinutes - startMinutes < 120) {
    return {
      startMinutes,
      endMinutes: Math.min(1440, startMinutes + 120),
    };
  }

  return { startMinutes, endMinutes };
}
