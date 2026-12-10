import { catalogDocument } from '../document';

const observedOn = '2026-12-09';
const common = {
  jurisdiction: 'MOLDOVA',
  sourceId: 'MOLDOVA:legis',
  issuingAuthority: 'Ministerul Finanțelor',
  originalLanguage: 'ro',
  category: 'accounting-standards',
  type: 'regulation',
  taxpayerCategories: null,
} as const;

export const accountingDocuments = [
  catalogDocument<'MOLDOVA'>(
    {
      ...common,
      id: 'MOLDOVA:accounting-amendments-146-2013',
      number: '146/2013',
      title: 'Ordin cu privire la modificarea Ordinelor nr.118 și nr.119 din 6 august 2013',
      relatedDocumentIds: ['MOLDOVA:accounting-standards', 'MOLDOVA:chart-of-accounts'],
    },
    observedOn,
    {
      initial: {
        referenceUrl: 'https://www.legis.md/cautare/downloadpdf/5087',
        originalUrl: 'https://www.legis.md/cautare/downloadpdf/5087',
        status: 'pending-review',
        adoptedOn: '2013-10-16',
        publishedOn: '2013-10-18',
        notes:
          'Текст виден в открытом веб-индексе. Прямая загрузка оригинала 09.12.2026 вернула HTTP 403.',
      },
    },
  ),
  catalogDocument<'MOLDOVA'>(
    {
      ...common,
      id: 'MOLDOVA:accounting-amendments-48-2019',
      number: '48/2019',
      title:
        'Ordin cu privire la aprobarea modificărilor la Ordinul ministrului finanțelor nr. 118/2013',
      relatedDocumentIds: ['MOLDOVA:accounting-standards'],
    },
    observedOn,
    {
      initial: {
        referenceUrl: 'https://www.legis.md/cautare/downloadpdf/113039',
        originalUrl: 'https://www.legis.md/cautare/downloadpdf/113039',
        status: 'pending-review',
        adoptedOn: '2019-03-12',
        effectiveFrom: '2020-01-01',
        notes:
          'Текст виден в открытом веб-индексе. Прямая загрузка оригинала 09.12.2026 вернула HTTP 403.',
      },
    },
  ),
  catalogDocument<'MOLDOVA'>(
    {
      ...common,
      id: 'MOLDOVA:chart-amendments-100-2019',
      number: '100/2019',
      title:
        'Ordin cu privire la aprobarea modificărilor la Ordinul ministrului finanțelor nr.119/2013',
      relatedDocumentIds: ['MOLDOVA:chart-of-accounts'],
    },
    observedOn,
    {
      '2019-12-19': {
        referenceUrl: 'https://www.legis.md/cautare/downloadpdf/119663',
        originalUrl: 'https://www.legis.md/cautare/downloadpdf/119663',
        status: 'pending-review',
        adoptedOn: '2019-06-28',
        publishedOn: '2019-07-19',
        revisionAsOf: '2019-12-19',
        effectiveFrom: '2020-01-01',
        notes:
          'PDF содержит изменения по OMF171/2019. Прямая загрузка оригинала 09.12.2026 вернула HTTP 403.',
      },
    },
  ),
  catalogDocument<'MOLDOVA'>(
    {
      ...common,
      sourceId: 'MOLDOVA:finance',
      id: 'MOLDOVA:chart-amendments-111-2021',
      number: '111/2021',
      title:
        'Ordin cu privire la aprobarea modificărilor la Ordinul ministrului finanțelor nr.119/2013',
      relatedDocumentIds: ['MOLDOVA:chart-of-accounts'],
    },
    observedOn,
    {
      record: {
        referenceUrl: 'https://www.mf.gov.md/ro/download/file/fid/21922#page=137',
        originalUrl: null,
        status: 'discovered',
        adoptedOn: '2021-09-13',
        publishedOn: '2021-09-17',
        effectiveFrom: '2021-09-17',
        notes:
          'Годовой отчёт Минфина указывает Monitorul Oficial № 219–225, ст. 1128. Дата действия приведена в карточке изменённого приказа № 119/2013. Полный официальный файл поправки нужен для проверки.',
      },
    },
  ),
];
