const dayMs = 86_400_000;

export function localDate(date: Date) {
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
}

export function isoDate(date: Date) {
  return date.toISOString().slice(0, 10);
}

export function isCalendarDate(value: unknown): value is string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(value);
  return Number.isFinite(date.valueOf()) && isoDate(date) === value;
}

export function addDays(date: string, count: number) {
  return isoDate(new Date(Date.parse(date) + count * dayMs));
}

export function daysBetween(start: string, end: string) {
  return (Date.parse(end) - Date.parse(start)) / dayMs;
}

export function firstOfMonth(date: string, offset = 0) {
  const result = new Date(date.slice(0, 7) + '-01');
  result.setUTCMonth(result.getUTCMonth() + offset);
  return isoDate(result);
}

export function firstOfWeek(date: string) {
  return addDays(date, -((new Date(date).getUTCDay() + 6) % 7));
}
