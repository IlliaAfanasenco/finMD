import type {
  RegulatoryDocument,
  RegulatoryJurisdiction,
  RegulatoryReviewStatus,
} from '@/domain/regulatory/catalog';

export type ReportingTemplate = {
  id: string;
  jurisdiction: RegulatoryJurisdiction;
  authority: string;
  officialCode: string | null;
  officialTitle: string;
  originalFileReference: string | null;
  fileFormat: string | null;
  reportingFrequency: string | null;
  applicableRegistrationTypes: readonly string[] | null;
  applicableTaxRegimes: readonly string[] | null;
  effectiveFrom: string | null;
  effectiveUntil: string | null;
  legalReferences: readonly string[];
  fillingInstructions: readonly { title: string; url: string }[];
  verificationStatus: RegulatoryReviewStatus;
};

const frequencies: Readonly<Record<string, string>> = {
  'PMR:gis-small-enterprise-indicators': 'quarterlyAnnual',
  'PMR:gis-simplified-balance': 'annual',
  'PMR:gis-simplified-results': 'annual',
  'PMR:gis-simplified-payroll': 'monthly',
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
          jurisdiction: doc.jurisdiction,
          authority: doc.issuingAuthority,
          officialCode: doc.number,
          officialTitle: doc.title,
          originalFileReference: version.originalUrl,
          fileFormat:
            version.original?.mediaType ?? (doc.id === 'MOLDOVA:unif21' ? 'application/pdf' : null),
          reportingFrequency: frequencies[doc.id] ?? null,
          applicableRegistrationTypes:
            doc.id === 'MOLDOVA:unif21' || doc.id === 'MOLDOVA:unif25'
              ? doc.taxpayerCategories
              : null,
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
              versions.map(({ originalUrl, referenceUrl }) => ({
                title,
                url: originalUrl ?? referenceUrl,
              })),
            ),
          verificationStatus: version.status,
        };
      }),
    );
}
