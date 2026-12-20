import { addDays, firstOfMonth } from '@/domain/finance/calendar';
import { minor } from '@/domain/finance/money';

// Nothing can be recorded before the opening date. A new account therefore starts at the
// beginning of the month, or of the previous one on the 1st, so that yesterday always fits.
export const defaultOpeningDate = (today: string) => firstOfMonth(addDays(today, -1));

// Archived accounts leave the total and cannot be restored yet, so money on them needs a warning.
export const holdsMoney = (balance: string) => minor(balance) !== 0n;
