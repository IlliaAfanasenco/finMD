export const searchGroups = [
  'sections',
  'transactions',
  'accounting',
  'reports',
  'documents',
  'counterparties',
  'companies',
] as const;
export type SearchGroup = (typeof searchGroups)[number];
export type SearchEntry = {
  id: string;
  group: SearchGroup;
  title: string;
  href: string;
  companyId?: string;
};

function normalize(text: string, locale: string) {
  return text
    .toLocaleLowerCase(locale)
    .normalize('NFD')
    .replace(locale === 'ru' ? /\u0308/g : /\p{M}/gu, '')
    .normalize('NFC');
}

export function searchEntries(entries: readonly SearchEntry[], query: string, locale: string) {
  const words = normalize(query.trim(), locale).split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  return searchGroups.flatMap((group) =>
    entries
      .filter((entry) => {
        return (
          entry.group === group &&
          words.every((word) => normalize(entry.title, locale).includes(word))
        );
      })
      .slice(0, 8),
  );
}

export function addRecentQuery(previous: readonly string[], query: string) {
  const value = query.trim().slice(0, 120);
  return value
    ? [value, ...previous.filter((item) => item.toLowerCase() !== value.toLowerCase())].slice(0, 6)
    : [...previous];
}
