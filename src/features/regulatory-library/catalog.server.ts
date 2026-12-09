import { createHash } from 'node:crypto';
import { access, readFile } from 'node:fs/promises';
import { basename, resolve, sep } from 'node:path';
import { documents as pmr } from '../../../regulatory-data/pmr/catalog';
import { documents as moldova } from '../../../regulatory-data/moldova/catalog';
import type {
  RegulatoryDocument,
  RegulatoryDocumentVersion,
  RegulatoryJurisdiction,
} from '@/domain/regulatory/catalog';

const documents: readonly RegulatoryDocument<RegulatoryJurisdiction>[] = [...pmr, ...moldova];
const root = resolve(process.cwd(), 'regulatory-data');

function originalPath(version: RegulatoryDocumentVersion<RegulatoryJurisdiction>) {
  const relativePath = version.original?.storage?.path;
  if (!relativePath) return;
  const path = resolve(root, relativePath);
  if (path.startsWith(root + sep)) return path;
}

export type RegulatoryRow = {
  id: string;
  jurisdiction: RegulatoryJurisdiction;
  authority: string;
  type: RegulatoryDocument<RegulatoryJurisdiction>['type'];
  title: string;
  number: string | null;
  publishedOn: string | null;
  revision: string | null;
  effectiveFrom: string | null;
  effectiveUntil: string | null;
  status: RegulatoryDocumentVersion<RegulatoryJurisdiction>['status'];
  source: string;
  originalUrl: string | null;
  hasLocal: boolean;
};

export async function listRegulatoryRows(): Promise<RegulatoryRow[]> {
  return Promise.all(
    documents.flatMap((document) =>
      document.versions.map(async (version) => {
        const path = originalPath(version);
        const hasLocal = path
          ? await access(path).then(
              () => true,
              () => false,
            )
          : false;
        return {
          id: version.id,
          jurisdiction: document.jurisdiction,
          authority: document.issuingAuthority,
          type: document.type,
          title: document.title,
          number: document.number,
          publishedOn: version.publishedOn,
          revision: version.revision,
          effectiveFrom: version.effectiveFrom,
          effectiveUntil: version.effectiveUntil,
          status: version.status,
          source: version.referenceUrl,
          originalUrl: version.originalUrl,
          hasLocal,
        };
      }),
    ),
  );
}

export async function readRegulatoryOriginal(id: string) {
  const version = documents.flatMap((document) => document.versions).find((row) => row.id === id);
  if (!version?.original) return;
  const path = originalPath(version);
  if (!path) return;
  const bytes = await readFile(path).catch(() => undefined);
  if (!bytes || createHash('sha256').update(bytes).digest('hex') !== version.original.sha256)
    return;
  return { bytes, mediaType: version.original.mediaType, filename: basename(path) };
}

export function getRegulatoryDocuments() {
  return documents;
}
