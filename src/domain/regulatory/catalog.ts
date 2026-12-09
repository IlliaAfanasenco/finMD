export type RegulatoryJurisdiction = 'PMR' | 'MOLDOVA';

export const regulatoryCategories = [
  'legislation',
  'tax-regimes',
  'tax-rates',
  'accounting-standards',
  'reporting-forms',
  'instructions',
  'payroll',
  'social-insurance',
  'statistics',
  'deadlines',
] as const;

export type RegulatoryCategory = (typeof regulatoryCategories)[number];
export type RegulatoryId<J extends RegulatoryJurisdiction> = `${J}:${string}`;

export type RegulatoryDocumentType =
  | 'law'
  | 'regulation'
  | 'accounting-standard'
  | 'chart-of-accounts'
  | 'reporting-form'
  | 'form-index'
  | 'instruction'
  | 'technical-specification'
  | 'calendar';

export type RegulatoryReviewStatus =
  | 'discovered'
  | 'downloaded'
  | 'pending-review'
  | 'verified'
  | 'superseded'
  | 'repealed'
  | 'unavailable';

export interface RegulatorySource<J extends RegulatoryJurisdiction> {
  readonly id: RegulatoryId<J>;
  readonly jurisdiction: J;
  readonly publisher: string;
  readonly url: string;
  readonly evidenceUrl: string;
  readonly checkedOn: string;
  readonly access: 'available' | 'partial' | 'unavailable';
  readonly notes: string;
}

export interface RegulatoryOriginal {
  readonly mediaType: string;
  readonly retrievedOn: string;
  readonly sha256: string;
  readonly storage: {
    readonly path: string;
    readonly publicationReferenceUrl: string;
    readonly licenseUrl?: string;
  } | null;
}

export interface RegulatoryDocumentVersion<J extends RegulatoryJurisdiction> {
  readonly id: RegulatoryId<J>;
  readonly revision: string | null;
  readonly revisionAsOf: string | null;
  readonly adoptedOn: string | null;
  readonly publishedOn: string | null;
  readonly effectiveFrom: string | null;
  // Exclusive date when known.
  readonly effectiveUntil: string | null;
  readonly referenceUrl: string;
  readonly originalUrl: string | null;
  readonly original: RegulatoryOriginal | null;
  readonly status: RegulatoryReviewStatus;
  readonly history: readonly {
    readonly date: string;
    readonly status: RegulatoryReviewStatus;
    readonly notes: string;
  }[];
  readonly notes: string;
}

export interface RegulatoryDocument<J extends RegulatoryJurisdiction> {
  readonly id: RegulatoryId<J>;
  readonly jurisdiction: J;
  readonly sourceId: RegulatoryId<J>;
  readonly issuingAuthority: string;
  readonly title: string;
  readonly number: string | null;
  readonly category: RegulatoryCategory;
  readonly type: RegulatoryDocumentType;
  readonly originalLanguage: string | null;
  readonly taxpayerCategories: readonly string[] | null;
  readonly relatedDocumentIds: readonly RegulatoryId<J>[];
  readonly versions: readonly RegulatoryDocumentVersion<J>[];
}

export interface RegulatoryCatalogQuery<J extends RegulatoryJurisdiction> {
  readonly jurisdiction: J;
  readonly text?: string;
  readonly sourceId?: RegulatoryId<J>;
  readonly issuingAuthority?: string;
  readonly type?: RegulatoryDocumentType;
  readonly category?: RegulatoryCategory;
}

export interface RegulatoryCatalogRepository<J extends RegulatoryJurisdiction> {
  search(query: RegulatoryCatalogQuery<J>): Promise<readonly RegulatoryDocument<J>[]>;
  get(id: RegulatoryId<J>): Promise<RegulatoryDocument<J> | null>;
}
