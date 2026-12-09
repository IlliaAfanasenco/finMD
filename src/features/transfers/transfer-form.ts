import type { Currency } from '@/domain/finance/model';
import { decimalText, fieldText } from '@/features/finance/form-values';

export function readTransfer(
  data: FormData,
  amount: string,
  sourceCurrency: Currency,
  destinationCurrency?: Currency,
) {
  const destinationId = fieldText(data, 'destinationId');
  if (sourceCurrency === destinationCurrency) return { destinationId, destinationAmount: amount };
  return {
    destinationId,
    destinationAmount: decimalText(data, 'destinationAmount'),
    rate: decimalText(data, 'exchangeRate'),
    source: fieldText(data, 'rateSource'),
  };
}
