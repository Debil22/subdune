/**
 * Работа с датами.
 * Внутри приложения дата подписки — строка 'YYYY-MM-DD' (локальная дата, без времени).
 * Date-объекты создаются на полдень, чтобы не ловить сдвиги из-за часовых поясов и DST.
 */

import { plural } from './format.js';

const MS_PER_DAY = 24 * 60 * 60 * 1000;

export function pad2(value) {
  return String(value).padStart(2, '0');
}

export function toISODate(date) {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}

export function isISODate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split('-').map(Number);
  const date = new Date(year, month - 1, day, 12);
  return date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day;
}

export function parseISODate(value) {
  const [year, month, day] = String(value).split('-').map(Number);
  return new Date(year || 1970, (month || 1) - 1, day || 1, 12, 0, 0, 0);
}

export function todayISO() {
  return toISODate(new Date());
}

export function startOfDay(date) {
  const copy = new Date(date);
  copy.setHours(0, 0, 0, 0);
  return copy;
}

export function addDays(date, days) {
  const copy = new Date(date);
  copy.setDate(copy.getDate() + days);
  return copy;
}

export function daysInMonth(year, month) {
  return new Date(year, month + 1, 0).getDate();
}

/** Прибавляет месяцы, прижимая день к концу месяца: 31 января + 1 месяц = 28/29 февраля. */
export function addMonths(date, months) {
  const day = date.getDate();
  const result = new Date(date.getFullYear(), date.getMonth() + months, 1, 12);
  result.setDate(Math.min(day, daysInMonth(result.getFullYear(), result.getMonth())));
  return result;
}

function utcStamp(date) {
  return Date.UTC(date.getFullYear(), date.getMonth(), date.getDate());
}

/** Целое число дней от `from` до `to` (to - from), без влияния времени и DST. */
export function diffInDays(from, to) {
  return Math.round((utcStamp(to) - utcStamp(from)) / MS_PER_DAY);
}

export function daysUntil(isoDate, nowISO = todayISO()) {
  return diffInDays(parseISODate(nowISO), parseISODate(isoDate));
}

/** Сетка на 6 недель с понедельника — удобно для календаря фиксированной высоты. */
export function monthMatrix(year, month, weekStartsOn = 1) {
  const first = new Date(year, month, 1, 12);
  const offset = (first.getDay() - weekStartsOn + 7) % 7;
  const start = addDays(first, -offset);
  const weeks = [];

  for (let week = 0; week < 6; week += 1) {
    const days = [];
    for (let day = 0; day < 7; day += 1) {
      days.push(addDays(start, week * 7 + day));
    }
    weeks.push(days);
  }

  return weeks;
}

const DATE_FMT = new Intl.DateTimeFormat('ru-RU', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
});
const DAY_MONTH_FMT = new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'short' });
const MONTH_FMT = new Intl.DateTimeFormat('ru-RU', { month: 'long', year: 'numeric' });
const WEEKDAY_FMT = new Intl.DateTimeFormat('ru-RU', { weekday: 'short' });
const DATE_TIME_FMT = new Intl.DateTimeFormat('ru-RU', {
  day: 'numeric',
  month: 'short',
  hour: '2-digit',
  minute: '2-digit',
});

function tidy(value) {
  return value.replace(/\s?г\.?$/u, '').replace(/\./g, '').trim();
}

function validDate(iso) {
  return isISODate(iso) ? parseISODate(iso) : null;
}

export function formatDate(iso) {
  const date = validDate(iso);
  return date ? tidy(DATE_FMT.format(date)) : '—';
}

export function formatDayMonth(iso) {
  const date = validDate(iso);
  return date ? tidy(DAY_MONTH_FMT.format(date)) : '—';
}

export function formatDateTime(iso) {
  if (!iso) return '—';
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? '—' : tidy(DATE_TIME_FMT.format(date));
}

export function formatMonthTitle(date) {
  const label = tidy(MONTH_FMT.format(date));
  return label.charAt(0).toUpperCase() + label.slice(1);
}

export function formatWeekday(date) {
  return tidy(WEEKDAY_FMT.format(date));
}

/** «сегодня», «завтра», «через 3 дня», «5 дней назад». */
export function relativeDays(days) {
  if (days === 0) return 'сегодня';
  if (days === 1) return 'завтра';
  if (days === -1) return 'вчера';

  const abs = Math.abs(days);
  const label = plural(abs, 'день', 'дня', 'дней');
  return days > 0 ? `через ${abs} ${label}` : `${abs} ${label} назад`;
}
