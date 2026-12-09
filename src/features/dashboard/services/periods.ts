import {
  addDays,
  daysBetween,
  firstOfMonth,
  firstOfWeek,
  isCalendarDate,
} from '@/domain/finance/calendar';

export const periodOptions = [
  'today',
  'week',
  'month',
  'previousMonth',
  'quarter',
  'year',
  'custom',
] as const;
export type PeriodOption = (typeof periodOptions)[number];
export type { AccountingPeriod as DateRange } from '@/domain/finance/model';
import type { AccountingPeriod as DateRange } from '@/domain/finance/model';
export type PeriodSelection = { option: PeriodOption; custom?: DateRange };
export type ReportingPeriod = { current: DateRange; previous: DateRange };
export const defaultPeriod: PeriodSelection = { option: 'month' };

export function isDateRange(value: DateRange, today: string) {
  return (
    isCalendarDate(value.start) &&
    isCalendarDate(value.end) &&
    value.start >= '1901-01-01' &&
    value.start <= value.end &&
    value.end <= today
  );
}

export function getPeriod(selection: PeriodSelection, today: string): ReportingPeriod | undefined {
  function comparable(start: string, previousStart: string): ReportingPeriod {
    const previousLimit = addDays(start, -1);
    const sameLength = addDays(previousStart, daysBetween(start, today));
    return {
      current: { start, end: today },
      previous: {
        start: previousStart,
        end: sameLength > previousLimit ? previousLimit : sameLength,
      },
    };
  }
  const month = firstOfMonth(today);
  switch (selection.option) {
    case 'today':
      return comparable(today, addDays(today, -1));
    case 'week': {
      const start = firstOfWeek(today);
      return comparable(start, addDays(start, -7));
    }
    case 'month':
      return comparable(month, firstOfMonth(month, -1));
    case 'previousMonth':
      return {
        current: { start: firstOfMonth(month, -1), end: addDays(month, -1) },
        previous: { start: firstOfMonth(month, -2), end: addDays(firstOfMonth(month, -1), -1) },
      };
    case 'quarter': {
      const start = firstOfMonth(month, -((Number(month.slice(5, 7)) - 1) % 3));
      return comparable(start, firstOfMonth(start, -3));
    }
    case 'year': {
      const start = today.slice(0, 4) + '-01-01';
      return comparable(start, firstOfMonth(start, -12));
    }
    case 'custom': {
      const current = selection.custom;
      if (!current || !isDateRange(current, today)) return undefined;
      return {
        current,
        previous: {
          start: addDays(current.start, -daysBetween(current.start, current.end) - 1),
          end: addDays(current.start, -1),
        },
      };
    }
  }
}
