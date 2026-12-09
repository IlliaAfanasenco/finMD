import type { Currency } from '@/domain/finance/model';
import type { DocumentVersion } from '@/features/documents/model';

export type ExtractedField<T> = { value: T; confidence?: number; page?: number };
export type ExtractedDocumentData = {
  date?: ExtractedField<string>;
  number?: ExtractedField<string>;
  supplier?: ExtractedField<string>;
  registration?: ExtractedField<string>;
  amount?: ExtractedField<string>;
  currency?: ExtractedField<Currency>;
  printedTax?: ExtractedField<string>;
  items?: ExtractedField<readonly { description: string; quantity?: string; price?: string }[]>;
  bankDetails?: ExtractedField<string>;
};
export type ProcessingJob = {
  documentId: string;
  versionId: string;
  mode: 'manual' | 'mock';
  status: 'ready' | 'manual' | 'failed';
  suggestions?: ExtractedDocumentData;
};
export interface OcrProvider {
  extract(version: DocumentVersion): Promise<ExtractedDocumentData | undefined>;
}

export class DocumentProcessingService {
  constructor(private readonly ocr: OcrProvider) {}

  async prepare(documentId: string, version: DocumentVersion): Promise<ProcessingJob> {
    const identity = { documentId, versionId: version.id };
    try {
      const suggestions = await this.ocr.extract(version);
      return suggestions
        ? { ...identity, mode: 'mock', status: 'ready', suggestions }
        : { ...identity, mode: 'manual', status: 'manual' };
    } catch {
      return { ...identity, mode: 'mock', status: 'failed' };
    }
  }
}

export class DocumentClassificationService {
  suggest(job: ProcessingJob) {
    return job.mode === 'mock' && job.status === 'ready' ? 'receipt' : undefined;
  }
}

export const reviewTransitions = ['save', 'requestReview', 'confirm', 'flagError'] as const;
export type ReviewAction = (typeof reviewTransitions)[number];

export const ReviewWorkflow = {
  status(
    current: 'new' | 'review' | 'processed' | 'invalid',
    action: ReviewAction,
    changed: boolean,
  ) {
    if (action === 'confirm') return 'processed';
    if (action === 'requestReview') return 'review';
    if (action === 'flagError') return 'invalid';
    return current === 'processed' && changed ? 'review' : current;
  },
};
