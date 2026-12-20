import { moneyInput } from '@/domain/finance/model';

// An opening balance may be zero or negative. Ambiguous separators are rejected.
export function readBalance(text: string) {
  const value = text.replace(/\s/g, '').replace(',', '.') || '0';
  return moneyInput.safeParse(value).success ? value : undefined;
}

// Only the last four digits are ever kept. A full number is refused, not truncated silently.
export function maskNumber(text: string) {
  const value = text.trim();
  if (!value) return '';
  if (/^[•*Xx -]+\d{0,4}$/.test(value)) return value;
  return /^\d{1,4}$/.test(value) ? '••' + value : undefined;
}
