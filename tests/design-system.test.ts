import { describe, expect, it } from 'vitest';
import en from '../messages/en.json';
import ro from '../messages/ro.json';
import ru from '../messages/ru.json';
import {
  formatDate,
  formatMoney,
  formatPercent,
  isDecimalAmount,
} from '../src/lib/financial-format';

function messagePaths(messages: object, prefix = ''): string[] {
  return Object.entries(messages)
    .flatMap(([key, value]) => {
      const path = prefix + key;
      return typeof value === 'string' ? [path] : messagePaths(value, path + '.');
    })
    .sort();
}

describe('design system localization', () => {
  it('uses the same message keys in English, Romanian and Russian', () => {
    expect(messagePaths(ro)).toEqual(messagePaths(en));
    expect(messagePaths(ru)).toEqual(messagePaths(en));
  });

  it('formats decimal amounts precisely and uses localized dates and percentages', () => {
    expect(formatMoney('9007199254740993.01', 'USD', 'en')).toBe('$9,007,199,254,740,993.01');
    expect(formatMoney('-1250.50', 'EUR', 'ro')).toContain('1.250,50');
    expect(formatMoney('42.10', 'EUR', 'en', true)).toBe('+€42.10');
    expect(formatDate('2026-11-28', 'en')).toBe('Nov 28, 2026');
    expect(formatPercent(-0.108, 'en', true)).toBe('-10.8%');
    expect(isDecimalAmount('1250,00')).toBe(false);
    expect(isDecimalAmount('1250,00'.replace(',', '.'))).toBe(true);
  });
});
