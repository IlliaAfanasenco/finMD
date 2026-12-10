import type {
  RegulatoryDocument,
  RegulatoryJurisdiction,
  RegulatoryReviewStatus,
} from '@/domain/regulatory/catalog';

export type ReportingTemplate = {
  id: string;
  documentId: string;
  revision: string | null;
  reportingKind: 'tax' | 'financial' | 'statistics' | 'employment' | 'other';
  availability: 'saved' | 'linked' | 'unavailable' | 'listed';
  source: string;
  notes: string;
  submissionFormat: string | null;
  jurisdiction: RegulatoryJurisdiction;
  authority: string;
  officialCode: string | null;
  officialTitle: string;
  originalFileReference: string | null;
  fileFormat: string | null;
  reportingFrequency: string | null;
  reportingYears: { first: number; last?: number } | null;
  applicableRegistrationTypes: readonly string[] | null;
  applicableTaxRegimes: readonly string[] | null;
  effectiveFrom: string | null;
  effectiveUntil: string | null;
  legalReferences: readonly string[];
  fillingInstructions: readonly { title: string; url: string; available: boolean }[];
  verificationStatus: RegulatoryReviewStatus;
};

const frequencies: Readonly<Record<string, string>> = {
  'MOLDOVA:ipc21': 'monthly',
  'MOLDOVA:unif21': 'annual',
  'MOLDOVA:unif25': 'annual',
  'MOLDOVA:simm20': 'annual',
  'MOLDOVA:simm24': 'annual',
  'PMR:gis-small-enterprise-indicators': 'quarterlyAnnual',
  'PMR:gis-simplified-balance': 'annual',
  'PMR:gis-simplified-results': 'annual',
  'PMR:gis-simplified-payroll': 'monthly',
};

const reportingYears: Readonly<Record<string, { first: number; last?: number }>> = {
  'MOLDOVA:simm20@omf-40-2020': { first: 2020, last: 2020 },
  'MOLDOVA:simm20@catalog-2021': { first: 2021, last: 2023 },
  'MOLDOVA:simm24@omf-143-2024': { first: 2024 },
  'MOLDOVA:unif21@order-370-2020': { first: 2021 },
  'MOLDOVA:unif21@catalog-2023': { first: 2023 },
  'MOLDOVA:unif25@order-300-2025': { first: 2025 },
};

export function reportingTemplates(
  documents: readonly RegulatoryDocument<RegulatoryJurisdiction>[],
): ReportingTemplate[] {
  return documents
    .filter(({ type }) => type === 'reporting-form')
    .flatMap((doc) =>
      doc.versions.map((version) => {
        const related = documents.filter(({ id }) =>
          doc.relatedDocumentIds.some((relatedId) => relatedId === id),
        );
        return {
          id: version.id,
          documentId: doc.id,
          revision: version.revision,
          reportingKind:
            doc.category === 'statistics'
              ? 'statistics'
              : doc.category === 'payroll' ||
                  doc.category === 'social-insurance' ||
                  doc.id === 'PMR:gis-simplified-payroll'
                ? 'employment'
                : doc.category === 'accounting-standards' ||
                    doc.id === 'PMR:gis-simplified-balance' ||
                    doc.id === 'PMR:gis-simplified-results'
                  ? 'financial'
                  : ['UNIF21', 'UNIF25', 'SIMM20', 'SIMM24', 'TVA12', 'VEN12'].includes(
                        doc.number ?? '',
                      )
                    ? 'tax'
                    : 'other',
          availability: version.original?.storage
            ? 'saved'
            : version.status === 'unavailable' ||
                (version.originalUrl && /403|captcha/i.test(version.notes))
              ? 'unavailable'
              : version.originalUrl
                ? 'linked'
                : 'listed',
          source: version.referenceUrl,
          notes: version.notes,
          submissionFormat: null,
          jurisdiction: doc.jurisdiction,
          authority: doc.issuingAuthority,
          officialCode: doc.number,
          officialTitle: doc.title,
          originalFileReference: version.original?.storage
            ? '/regulatory-original/' + encodeURIComponent(version.id)
            : version.originalUrl,
          fileFormat:
            version.original?.mediaType ??
            (version.originalUrl?.endsWith('.pdf') ? 'application/pdf' : null),
          reportingFrequency: frequencies[doc.id] ?? null,
          reportingYears: reportingYears[version.id] ?? null,
          applicableRegistrationTypes: doc.taxpayerCategories,
          applicableTaxRegimes:
            doc.id === 'PMR:gis-simplified-balance' || doc.id === 'PMR:gis-simplified-results'
              ? ['Упрощенная система налогообложения']
              : null,
          effectiveFrom: version.effectiveFrom,
          effectiveUntil: version.effectiveUntil,
          legalReferences: [
            version.referenceUrl,
            ...related
              .filter((row) => row.type === 'law' || row.type === 'regulation')
              .flatMap((row) => row.versions.map((revision) => revision.referenceUrl)),
          ],
          fillingInstructions: related
            .filter(({ type }) => type === 'instruction')
            .flatMap(({ title, versions }) =>
              versions.map(({ id, originalUrl, referenceUrl, original, notes }) => ({
                title,
                url: original?.storage
                  ? '/regulatory-original/' + encodeURIComponent(id)
                  : (originalUrl ?? referenceUrl),
                available: !!original || (!!originalUrl && !/403|captcha/i.test(notes)),
              })),
            ),
          verificationStatus: version.status,
        };
      }),
    );
}
