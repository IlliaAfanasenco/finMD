import { isDecimalAmount, type DecimalAmount } from '@/lib/financial-format';

export function toMinor(amount: DecimalAmount): bigint {
  const negative = amount.startsWith('-');
  const [whole, fraction = ''] = amount.replace(/^[+-]/, '').split('.');
  if (fraction.length > 2) throw new RangeError('Expected at most two fraction digits');
  const units = BigInt(whole) * 100n + BigInt(fraction.padEnd(2, '0'));
  return negative ? -units : units;
}

export function fromMinor(units: bigint): DecimalAmount {
  const magnitude = units < 0n ? -units : units;
  const amount = `${units < 0n ? '-' : ''}${magnitude / 100n}.${String(magnitude % 100n).padStart(2, '0')}`;
  if (!isDecimalAmount(amount)) throw new Error('Invalid decimal representation');
  return amount;
}

// Ratios are rounded to one decimal percentage point before display conversion.
export function displayRatio(numerator: bigint, denominator: bigint): number | undefined {
  if (denominator <= 0n) return undefined;
  const magnitude = numerator < 0n ? -numerator : numerator;
  const rounded = (magnitude * 1000n + denominator / 2n) / denominator;
  const numeric = Number(rounded);
  return Number.isSafeInteger(numeric) ? (numerator < 0n ? -numeric : numeric) / 1000 : undefined;
}

// Decimal multiplication and half-up rounding to the nearest minor unit.
export function multiplyMinor(amount: bigint, factor: string): bigint {
  const [whole, fraction = ''] = factor.split('.');
  const scale = 10n ** BigInt(fraction.length);
  const magnitude = (amount < 0n ? -amount : amount) * BigInt(whole + fraction);
  return ((magnitude + scale / 2n) / scale) * (amount < 0n ? -1n : 1n);
}

export function minor(amount: string): bigint {
  if (!isDecimalAmount(amount)) throw new RangeError('Expected a decimal amount');
  return toMinor(amount);
}
