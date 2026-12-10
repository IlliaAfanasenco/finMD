import {
  determineObligation,
  regulatoryJurisdiction,
  type ObligationContext,
} from '@/domain/reporting/obligations';
import type { TaxRegime } from '@/domain/taxes/rules';
import { taxProfile } from '@/domain/taxes/profile';
import type { ReportingTemplate } from '@/features/reporting-templates/catalog';
import type { ReportingSession } from './use-reporting';

export const taxRegimes: readonly TaxRegime[] = [
  {
    id: 'PMR:simplified-organizations',
    jurisdiction: 'PMR',
    officialName: 'Упрощенная система налогообложения, бухгалтерского учета и отчетности',
    categories: null,
    conditions: null,
    restrictions: null,
    effectiveFrom: null,
    effectiveUntil: null,
    taxes: null,
    forms: ['Форма_1 У', 'Форма_2 У'],
    source: 'https://pravo.gospmr.org/ul/show/IimjBk6V6LXZKiKS9Z3tbg0K0MED8xa7SG0E%3D',
    revision: null,
    verification: 'unverified',
  },
  {
    id: 'PMR:simplified-special',
    jurisdiction: 'PMR',
    officialName: 'Специальный налоговый режим – упрощенная система налогообложения',
    categories: null,
    conditions: null,
    restrictions: null,
    effectiveFrom: null,
    effectiveUntil: null,
    taxes: null,
    forms: [],
    source:
      'https://www.vspmr.org/legislation/laws/zakonodateljnie-akti-pridnestrovskoy-moldavskoy-respubliki-v-sfere-byudjetnogo-finansovogo-ekonomicheskogo-nalogovogo-zakonodateljstva/zakon-pridnestrovskoy-moldavskoy-respubliki-spetsialjniy-nalogoviy-rejim-uproschennaya-sistema-nalogooblojeniya-.html',
    revision: '270-З-VI',
    verification: 'unverified',
  },
  {
    id: 'MOLDOVA:simm',
    jurisdiction: 'MOLDOVA',
    officialName:
      'Regimul fiscal al agenților economici subiecți ai sectorului întreprinderilor mici și mijlocii',
    categories: null,
    conditions: null,
    restrictions: null,
    effectiveFrom: null,
    effectiveUntil: null,
    taxes: null,
    forms: ['SIMM20', 'SIMM24'],
    source: 'https://sfs.md/ro/intrebare-baza-de-date-generalizare/79',
    revision: null,
    verification: 'unverified',
  },
];

export const submissionPortals = {
  pmr: {
    name: 'ГИС «Электронная отчётность»',
    url: 'https://report.gospmr.org/',
    evidence: 'https://report.gospmr.org/',
    technicalReference: 'https://report.gospmr.org/docs/com/XML.pdf',
  },
  moldova: {
    name: 'SIA „Cabinetul personal al contribuabilului”',
    url: 'https://www.sfs.md/ro',
    evidence:
      'https://sfs.md/uploads/files/Docs/Ghid%20practic%20d%C4%83ri%20de%20seam%C4%83%20%C3%AEn%20mod%20electronic.pdf',
    statistics: 'https://statistica.gov.md/ro/e-raportare-76_3878.html',
  },
};

export function reportingRegulatoryContext(session: ReportingSession, items: ReportingTemplate[]) {
  const { scope, period, finance, registrations, reportingState } = session;
  const dates = period ?? { start: finance.today, end: finance.today };
  const profile = scope ? taxProfile(reportingState.profiles, scope, dates) : undefined;
  const current = profile?.current;
  const jurisdiction = scope && regulatoryJurisdiction[scope.jurisdiction];
  const context: ObligationContext | undefined = scope &&
    jurisdiction && {
      companyId: scope.companyId,
      registrationId: scope.registrationId,
      jurisdiction,
      regimeId: current?.taxRegime || null,
      taxpayerCategory: current?.taxpayerCategory || null,
      legalForm: current?.legalForm || null,
      activity: current?.activity || null,
      employer: current?.employer === 'yes' ? true : current?.employer === 'no' ? false : null,
      additionalRegistrations: registrations
        .filter((row) => row.id !== scope.registrationId)
        .map((row) => row.id),
      period: dates,
    };
  const candidates = [
    ...new Map(
      items.filter((row) => row.jurisdiction === jurisdiction).map((row) => [row.documentId, row]),
    ).values(),
  ];
  const obligations = context
    ? candidates.map((row) =>
        determineObligation(
          {
            id: row.documentId,
            title: row.officialCode ?? row.officialTitle,
            jurisdiction: row.jurisdiction,
            source: row.source,
            authority: row.authority,
            rules: [],
          },
          context,
        ),
      )
    : [];
  return { profile, obligations, jurisdiction };
}
