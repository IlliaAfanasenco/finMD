import { catalogDocument } from '../document';

const observed = '2026-12-09';
const sfs = 'Serviciul Fiscal de Stat';
const index = 'https://sfs.md/ro/formular/alte%20categorii';
const unif25 = 'https://www.sfs.md/ro/intrebare-baza-de-date-generalizare/374';
const simmOrder = 'https://www.legis.md/cautare/downloadpdf/146028';

export const smallBusinessDocuments = [
  catalogDocument<'MOLDOVA'>(
    {
      id: 'MOLDOVA:unif25',
      jurisdiction: 'MOLDOVA',
      sourceId: 'MOLDOVA:tax',
      issuingAuthority: sfs,
      title: 'Declarația unificată',
      number: 'UNIF25',
      category: 'reporting-forms',
      type: 'reporting-form',
      originalLanguage: 'ro',
      taxpayerCategories: ['Întreprinzători individuali', 'Gospodării țărănești (de fermier)'],
      relatedDocumentIds: ['MOLDOVA:tax-code', 'MOLDOVA:unif25-instructions', 'MOLDOVA:unif21'],
    },
    observed,
    {
      'order-300-2025': {
        adoptedOn: '2025-06-05',
        publishedOn: '2025-06-12',
        revision: 'Ordinul SFS nr. 300/2025',
        effectiveFrom: '2025-06-12',
        referenceUrl: unif25,
        originalUrl: null,
        status: 'pending-review',
        notes:
          'SFS indică Monitorul Oficial nr. 309–312, art. 442. Catalogul SFS listează PDF-ul; descărcarea directă a catalogului a primit HTTP 403. Eligibilitatea și perioadele tranzitorii cer verificare.',
      },
    },
  ),
  catalogDocument<'MOLDOVA'>(
    {
      id: 'MOLDOVA:unif25-instructions',
      jurisdiction: 'MOLDOVA',
      sourceId: 'MOLDOVA:tax',
      issuingAuthority: sfs,
      title: 'Modul de completare a Declarației unificate (Forma UNIF25)',
      number: '300/2025',
      category: 'instructions',
      type: 'instruction',
      originalLanguage: 'ro',
      taxpayerCategories: null,
      relatedDocumentIds: ['MOLDOVA:unif25'],
    },
    observed,
    {
      'order-300-2025': {
        referenceUrl: unif25,
        originalUrl: null,
        status: 'unavailable',
        notes:
          'Ordinul nr. 300/2025 aprobă instrucțiunea. Nu a fost obținut un exemplar separat din catalogul SFS (HTTP 403).',
      },
    },
  ),
  catalogDocument<'MOLDOVA'>(
    {
      id: 'MOLDOVA:unif21',
      jurisdiction: 'MOLDOVA',
      sourceId: 'MOLDOVA:tax',
      issuingAuthority: sfs,
      title: 'Dare de seamă fiscală unificată (Declarație)',
      number: 'UNIF21',
      category: 'reporting-forms',
      type: 'reporting-form',
      originalLanguage: 'ro',
      taxpayerCategories: ['Întreprinzători individuali', 'Gospodării țărănești (de fermier)'],
      relatedDocumentIds: ['MOLDOVA:tax-code', 'MOLDOVA:unif25', 'MOLDOVA:unif21-instructions'],
    },
    observed,
    {
      'order-370-2020': {
        adoptedOn: '2020-07-24',
        revision: 'Ordinul SFS nr. 370/2020, anexa 1',
        referenceUrl: index,
        originalUrl: 'https://sfs.md/uploads/blank/159/document/formularpdf-61d2ab0e28faa.pdf',
        status: 'superseded',
        notes:
          'Fișă istorică. SFS arhivează explicațiile UNIF21 odată cu actualizarea pentru UNIF25. Aplicarea ultimei versiuni UNIF21 pe perioade trebuie verificată. URL-ul PDF a fost indexat, iar solicitarea directă a primit HTTP 403.',
      },
    },
  ),
  catalogDocument<'MOLDOVA'>(
    {
      id: 'MOLDOVA:unif21-instructions',
      jurisdiction: 'MOLDOVA',
      sourceId: 'MOLDOVA:tax',
      issuingAuthority: sfs,
      title: 'Modul de completare a Dării de seamă fiscale unificate (Forma UNIF21)',
      number: '370/2020',
      category: 'instructions',
      type: 'instruction',
      originalLanguage: 'ro',
      taxpayerCategories: null,
      relatedDocumentIds: ['MOLDOVA:unif21'],
    },
    observed,
    {
      'listed-instruction': {
        referenceUrl: 'https://sfs.md/ro/intrebare-baza-de-date-generalizare/284',
        originalUrl: 'https://sfs.md/uploads/blank/182/document/instructiunepdf-64ca425510fd3.pdf',
        status: 'pending-review',
        notes:
          'Instrucțiune istorică publicată de SFS. Versiunea consolidată și data ei trebuie verificate. Solicitarea directă a fișierului a primit HTTP 403.',
      },
    },
  ),
  catalogDocument<'MOLDOVA'>(
    {
      id: 'MOLDOVA:simm24',
      jurisdiction: 'MOLDOVA',
      sourceId: 'MOLDOVA:legis',
      issuingAuthority: 'Ministerul Finanțelor',
      title:
        'Declarația privind impozitul pe venitul agenților economici subiecți ai sectorului întreprinderilor mici și mijlocii',
      number: 'SIMM24',
      category: 'reporting-forms',
      type: 'reporting-form',
      originalLanguage: 'ro',
      taxpayerCategories: ['Subiecți ai sectorului întreprinderilor mici și mijlocii'],
      relatedDocumentIds: ['MOLDOVA:tax-code', 'MOLDOVA:simm24-instructions'],
    },
    observed,
    {
      'omf-143-2024': {
        revision: 'OMF143/2024, anexa 1',
        adoptedOn: '2024-11-27',
        publishedOn: '2024-11-30',
        effectiveFrom: '2024-11-30',
        referenceUrl: simmOrder,
        originalUrl: null,
        status: 'pending-review',
        notes:
          'Monitorul Oficial nr. 501 art. 955. Ordinul indică raportarea din perioada fiscală 2024 și o regulă tranzitorie distinctă. Anexa 1 nu a fost descărcată (HTTP 403).',
      },
    },
  ),
  catalogDocument<'MOLDOVA'>(
    {
      id: 'MOLDOVA:simm24-instructions',
      jurisdiction: 'MOLDOVA',
      sourceId: 'MOLDOVA:legis',
      issuingAuthority: 'Ministerul Finanțelor',
      title: 'Modul de completare a Declarației (forma SIMM24)',
      number: 'OMF143/2024',
      category: 'instructions',
      type: 'instruction',
      originalLanguage: 'ro',
      taxpayerCategories: null,
      relatedDocumentIds: ['MOLDOVA:simm24'],
    },
    observed,
    {
      'omf-143-2024': {
        referenceUrl: simmOrder,
        originalUrl: null,
        status: 'unavailable',
        notes:
          'Anexa 2 la OMF143/2024. Textul ordinului a fost consultat în indexul public, descărcarea anexei nu a fost posibilă.',
      },
    },
  ),
];
