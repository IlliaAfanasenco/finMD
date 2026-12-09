import type { BusinessDocument } from './model';

export type DocumentFilters = {
  query: string;
  status: string;
  category: string;
  registration: string;
  folder: string;
  tag: string;
  mode: 'active' | 'archived' | 'favorite' | 'unlinked';
};

export function summarizeDocuments(rows: readonly BusinessDocument[], linked: ReadonlySet<string>) {
  const counts = {
    total: rows.length,
    new: 0,
    review: 0,
    processed: 0,
    invalid: 0,
    unlinked: 0,
    archived: 0,
  };
  for (const row of rows) {
    if (row.archived) {
      counts.archived++;
    } else {
      counts[row.status]++;
      if (!linked.has(row.id)) counts.unlinked++;
    }
  }
  return counts;
}

export function filterDocuments(
  rows: readonly BusinessDocument[],
  filter: DocumentFilters,
  linked: ReadonlySet<string>,
  label: (category: string) => string,
  language: string,
) {
  const query = filter.query.trim().toLocaleLowerCase(language);
  return rows.filter((row) => {
    const { metadata } = row;
    if (row.archived !== (filter.mode === 'archived')) return false;
    if (filter.mode === 'favorite' && !row.favorite) return false;
    if (filter.mode === 'unlinked' && linked.has(row.id)) return false;
    return (
      (!filter.status || row.status === filter.status) &&
      (!filter.category || metadata.category === filter.category) &&
      (!filter.registration || row.registrationId === filter.registration) &&
      (!filter.folder || metadata.folder === filter.folder) &&
      (!filter.tag || metadata.tags.includes(filter.tag)) &&
      (!query ||
        [
          metadata.title,
          metadata.number,
          metadata.folder,
          ...metadata.tags,
          label(metadata.category),
          row.versions.at(-1)?.originalName ?? '',
        ].some((value) => value.toLocaleLowerCase(language).includes(query)))
    );
  });
}
