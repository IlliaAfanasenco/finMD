import { addDays, firstOfMonth, firstOfWeek } from '@/domain/finance/calendar';
import type { FinanceState } from '@/domain/finance/model';
import { liteInvoices } from '@/features/lite-invoices/lite-invoices';

export type CalendarEvent = {
  id: string;
  date: string;
  type: 'pay' | 'receive' | 'task' | 'reminder';
  title: string;
  amount?: bigint;
  href: string;
};
type Dated = { id: string; title: string; date: string };

// Only dates that exist in the data. Tax deadlines are not calculated or invented.
export function calendarEvents(
  state: FinanceState,
  registrationId: string,
  today: string,
  tasks: readonly Dated[],
  reminders: readonly Dated[],
): CalendarEvent[] {
  const names = new Map(state.parties.map(({ id, name }) => [id, name]));
  const invoices = (side: 'toPay' | 'toReceive') =>
    liteInvoices(state, registrationId, side, today).open.map(
      ({ invoice, remaining }): CalendarEvent => ({
        id: invoice.id,
        date: invoice.due,
        type: side === 'toPay' ? 'pay' : 'receive',
        title: names.get(invoice.partyId) ?? invoice.number,
        amount: remaining,
        href: '/invoices?record=' + encodeURIComponent(invoice.id),
      }),
    );
  return [
    ...invoices('toPay'),
    ...invoices('toReceive'),
    ...tasks.map((row): CalendarEvent => ({ ...row, type: 'task', href: '/tasks' })),
    ...reminders.map((row): CalendarEvent => ({
      ...row,
      type: 'reminder',
      href: '/taxes/calendar',
    })),
  ].sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id));
}

// Whole weeks, Monday first, covering one month.
export function monthDays(month: string) {
  const first = month + '-01';
  const next = firstOfMonth(first, 1);
  const days: string[] = [];
  for (let day = firstOfWeek(first); day < next || days.length % 7; day = addDays(day, 1))
    days.push(day);
  return days;
}
