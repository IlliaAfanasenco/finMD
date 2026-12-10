export const reportingSections = [
  'overview',
  'profile',
  'regimes',
  'obligations',
  'catalog',
  'calendar',
  'builder',
  'drafts',
  'review',
  'submission',
  'archive',
  'history',
] as const;
export type ReportingSection = (typeof reportingSections)[number];
export function reportingHref(section: ReportingSection, query: Record<string, string> = {}) {
  const params = new URLSearchParams(query).toString();
  return '/taxes' + (section === 'overview' ? '' : '/' + section) + (params ? '?' + params : '');
}
