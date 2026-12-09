import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { documents as moldovaDocuments } from '../regulatory-data/moldova/catalog';
import { sources as moldovaSources } from '../regulatory-data/moldova/sources';
import { documents as pmrDocuments } from '../regulatory-data/pmr/catalog';
import { sources as pmrSources } from '../regulatory-data/pmr/sources';
import {
  regulatoryCategories,
  type RegulatoryDocumentVersion,
  type RegulatoryJurisdiction,
} from '@/domain/regulatory/catalog';

const dataRoot = fileURLToPath(new URL('../regulatory-data/', import.meta.url));
const catalogs = [
  { jurisdiction: 'PMR', documents: pmrDocuments, sources: pmrSources },
  { jurisdiction: 'MOLDOVA', documents: moldovaDocuments, sources: moldovaSources },
] as const;

describe.each(catalogs)('$jurisdiction catalog', ({ jurisdiction, documents, sources }) => {
  const directory = resolve(dataRoot, jurisdiction.toLowerCase());

  it('keeps authorities, documents, versions and links in the same jurisdiction', () => {
    const sourceIds = new Set<string>(sources.map(({ id }) => id));
    const documentIds = new Set<string>(documents.map(({ id }) => id));
    const versions = documents.flatMap<RegulatoryDocumentVersion<RegulatoryJurisdiction>>(
      ({ versions }) => versions,
    );

    expect(sourceIds.size).toBe(sources.length);
    expect(documentIds.size).toBe(documents.length);
    expect(new Set(versions.map(({ id }) => id)).size).toBe(versions.length);
    for (const source of sources) {
      expect(source.id).toMatch(new RegExp(`^${jurisdiction}:`));
      expect(source.jurisdiction).toBe(jurisdiction);
      expect(new URL(source.evidenceUrl).protocol).toBe('https:');
    }

    for (const document of documents) {
      expect(document.id).toMatch(new RegExp(`^${jurisdiction}:`));
      expect(document.jurisdiction).toBe(jurisdiction);
      expect(sourceIds.has(document.sourceId)).toBe(true);
      expect(document.relatedDocumentIds.every((id) => documentIds.has(id))).toBe(true);
      expect(document.versions.length).toBeGreaterThan(0);

      for (const version of document.versions) {
        expect(version.id.startsWith(`${document.id}@`)).toBe(true);
        expect(new URL(version.referenceUrl).protocol).toBe('https:');
        expect(version.history.at(-1)?.status).toBe(version.status);
        if (version.effectiveFrom && version.effectiveUntil) {
          expect(version.effectiveUntil > version.effectiveFrom).toBe(true);
        }
      }
    }
  });

  it('validates original paths and checksums for locally available files', () => {
    const paths = new Set<string>();
    for (const category of regulatoryCategories) {
      expect(existsSync(resolve(directory, category))).toBe(true);
    }

    for (const document of documents) {
      for (const version of document.versions) {
        const original = version.original;
        if (!original) continue;

        expect(original.sha256).toMatch(/^[a-f0-9]{64}$/);
        expect(version.originalUrl).toMatch(/^https:\/\//);
        if (!original.storage) continue;

        const path = resolve(dataRoot, original.storage.path);
        expect(path.startsWith(resolve(directory, document.category) + sep)).toBe(true);
        expect(paths.has(path)).toBe(false);
        paths.add(path);
        if (existsSync(path)) {
          expect(createHash('sha256').update(readFileSync(path)).digest('hex')).toBe(
            original.sha256,
          );
        }
      }
    }
    expect(paths.size).toBeGreaterThan(0);
  });
});
