import { DocumentProcessingService, type OcrProvider } from './model';

const samples = {
  PRB: 'Business OS DEMO,DEMO-PRB-001,2026-01-15,125.40,PRB\n',
  MDL: 'Business OS DEMO,DEMO-MDL-001,2026-01-15,125.40,MDL\n',
};

export function demoFile(currency: keyof typeof samples) {
  return new File([samples[currency]], 'demo-receipt-' + currency + '.csv', { type: 'text/csv' });
}

export async function checksum(bytes: ArrayBuffer) {
  const hash = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(hash), (byte) => byte.toString(16).padStart(2, '0')).join('');
}

const mockOcr: OcrProvider = {
  async extract(version) {
    for (const currency of ['PRB', 'MDL'] as const) {
      const sampleHash = await checksum(new TextEncoder().encode(samples[currency]).buffer);
      if (sampleHash === version.checksum)
        return {
          number: { value: 'DEMO-' + currency + '-001' },
          date: { value: '2026-01-15' },
          supplier: { value: 'Business OS DEMO' },
          amount: { value: '125.40' },
          currency: { value: currency },
        };
    }
  },
};

export const documentProcessing = new DocumentProcessingService(mockOcr);
