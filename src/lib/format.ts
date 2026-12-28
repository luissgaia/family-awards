import {
  FINAL_VOTING_END_AT,
  FINAL_VOTING_START_AT,
  NOMINATIONS_CLOSE_AT,
  SCHEDULE_INFO,
  phaseLabel,
} from '../../shared/schedule';

const TIMEZONE = SCHEDULE_INFO.timezone;

type DateInput = string | number | Date;

function toDate(value: DateInput): Date | null {
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

function formatWith(options: Intl.DateTimeFormatOptions, value: DateInput): string {
  const date = toDate(value);
  if (!date) return '—';
  return new Intl.DateTimeFormat('es-MX', { timeZone: TIMEZONE, ...options }).format(date);
}

/** "23 de diciembre, 11:59 p.m." */
export function formatDeadline(value: DateInput): string {
  return formatWith(
    { day: 'numeric', month: 'long', hour: 'numeric', minute: '2-digit', hour12: true },
    value,
  );
}

/** "15 dic, 10:32 a.m." */
export function formatShortDateTime(value: DateInput): string {
  return formatWith(
    { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', hour12: true },
    value,
  );
}

/** "10:32 a.m." */
export function formatTime(value: DateInput): string {
  return formatWith({ hour: 'numeric', minute: '2-digit', hour12: true }, value);
}

/** "23 de diciembre" */
export function formatLongDate(value: DateInput): string {
  return formatWith({ day: 'numeric', month: 'long' }, value);
}

/** "23 dic" */
export function formatShortDate(value: DateInput): string {
  return formatWith({ day: 'numeric', month: 'short' }, value).replace(/\.$/, '');
}

function dayKeyInTimezone(date: Date): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date);
}

/** "Hoy, 10:32 a.m.", "Ayer, 9:05 p.m." o "15 dic, 10:32 a.m." */
export function formatRelativeActivity(value: DateInput, nowValue: DateInput): string {
  const date = toDate(value);
  const now = toDate(nowValue);
  if (!date || !now) return '—';
  const dayDiff = Math.round(
    (Date.parse(`${dayKeyInTimezone(now)}T12:00:00Z`) - Date.parse(`${dayKeyInTimezone(date)}T12:00:00Z`)) /
      86_400_000,
  );
  const time = formatTime(date);
  if (dayDiff === 0) return `Hoy, ${time}`;
  if (dayDiff === 1) return `Ayer, ${time}`;
  return formatShortDateTime(date);
}

export interface CountdownParts {
  days: number;
  hours: number;
  minutes: number;
  seconds: number;
  totalMs: number;
}

export function splitCountdown(totalMs: number): CountdownParts {
  const safe = Math.max(0, totalMs);
  const totalSeconds = Math.floor(safe / 1000);
  return {
    days: Math.floor(totalSeconds / 86_400),
    hours: Math.floor((totalSeconds % 86_400) / 3600),
    minutes: Math.floor((totalSeconds % 3600) / 60),
    seconds: totalSeconds % 60,
    totalMs: safe,
  };
}

export const SCHEDULE_LABELS = {
  nominationsClose: formatDeadline(NOMINATIONS_CLOSE_AT),
  finalStart: formatDeadline(FINAL_VOTING_START_AT),
  finalEnd: formatDeadline(FINAL_VOTING_END_AT),
  finalRange: `${formatLongDate(FINAL_VOTING_START_AT)} al ${formatLongDate(FINAL_VOTING_END_AT)}`,
  nominationsCloseDate: formatLongDate(NOMINATIONS_CLOSE_AT),
  finalEndDate: formatLongDate(FINAL_VOTING_END_AT),
} as const;

export { phaseLabel };
