export type DecimalAmount = `${number}`;

export function isDecimalAmount(value: string): value is DecimalAmount {
  return /^[+-]?\d+(?:\.\d+)?$/.test(value);
}

export function formatMoney(
  amount: DecimalAmount | number,
  currency: string,
  locale: string,
  signed = false,
) {
  // Intl accepts decimal strings directly, preserving digits that Number would round.
  return new Intl.NumberFormat(locale, {
    style: 'currency',
    currency,
    signDisplay: signed ? 'exceptZero' : 'auto',
  })
    .formatToParts(amount)
    .map(({ value }) => value)
    .join('');
}

export function formatPercent(ratio: number, locale: string, signed = false) {
  return new Intl.NumberFormat(locale, {
    style: 'percent',
    maximumFractionDigits: 1,
    signDisplay: signed ? 'exceptZero' : 'auto',
  }).format(ratio);
}

export function formatDate(date: string, locale: string) {
  return new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeZone: 'UTC' }).format(
    new Date(date),
  );
}

export function formatCompanyMoney(
  amount: DecimalAmount,
  currency: string,
  locale: string,
  internalUnit: string,
) {
  const number = new Intl.NumberFormat(
    locale,
    currency === 'MDL'
      ? { style: 'currency', currency }
      : { minimumFractionDigits: 2, maximumFractionDigits: 2 },
  )
    .formatToParts(amount)
    .map(({ value }) => value)
    .join('');
  return currency === 'MDL' ? number : number + '\u00a0' + internalUnit;
}
