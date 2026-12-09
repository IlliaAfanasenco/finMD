import type {
  RegulatoryDocument,
  RegulatoryDocumentVersion,
  RegulatoryId,
  RegulatoryJurisdiction,
} from '@/domain/regulatory/catalog';

type InitialVersion<J extends RegulatoryJurisdiction> = Pick<
  RegulatoryDocumentVersion<J>,
  'referenceUrl' | 'originalUrl' | 'status' | 'notes'
> &
  Partial<
    Omit<
      RegulatoryDocumentVersion<J>,
      'id' | 'referenceUrl' | 'originalUrl' | 'status' | 'notes' | 'history'
    >
  >;

export function catalogDocument<J extends RegulatoryJurisdiction>(
  document: Omit<RegulatoryDocument<J>, 'versions'>,
  observedOn: string,
  initialVersions: Readonly<Record<string, InitialVersion<J>>>,
): RegulatoryDocument<J> {
  const versions = Object.entries(initialVersions).map<RegulatoryDocumentVersion<J>>(
    ([key, version]) => {
      const id: RegulatoryId<J> = `${document.id}@${key}`;
      return {
        revision: null,
        revisionAsOf: null,
        adoptedOn: null,
        publishedOn: null,
        effectiveFrom: null,
        effectiveUntil: null,
        original: null,
        ...version,
        id,
        history: [{ date: observedOn, status: version.status, notes: version.notes }],
      };
    },
  );

  return { ...document, versions };
}
