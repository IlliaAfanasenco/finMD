import { accountingDocuments } from './accounting';
import { smallBusinessDocuments } from './small-business';
import { catalogDocument } from '../document';

const observedOn = '2026-12-08';

export const documents = [
  ...accountingDocuments,
  ...smallBusinessDocuments,
  catalogDocument<'PMR'>(
    {
      id: 'PMR:accounting-law',
      jurisdiction: 'PMR',
      sourceId: 'PMR:council',
      issuingAuthority: 'Верховный Совет ПМР',
      title:
        'Закон Приднестровской Молдавской Республики «О бухгалтерском учете и финансовой отчетности»',
      number: '467-З-III',
      category: 'legislation',
      type: 'law',
      originalLanguage: 'ru',
      taxpayerCategories: null,
      relatedDocumentIds: [],
    },
    observedOn,
    {
      '2023-07-22': {
        referenceUrl:
          'https://www.vspmr.org/legislation/laws/zakonodateljnie-akti-pridnestrovskoy-moldavskoy-respubliki-v-sfere-byudjetnogo-finansovogo-ekonomicheskogo-nalogovogo-zakonodateljstva/zakon-pridnestrovskoy-moldavskoy-respubliki-o-buhgalterskom-uchete-i-finansovoy-otchetnosti.html',
        originalUrl: 'https://www.vspmr.org/file.xp?file=112732',
        status: 'unavailable',
        notes: 'Карточка указывает редакцию. Вложение не получено.',
        adoptedOn: '2004-08-17',
        revisionAsOf: '2023-07-22',
      },
    },
  ),
  catalogDocument<'PMR'>(
    {
      id: 'PMR:income-tax-law',
      jurisdiction: 'PMR',
      sourceId: 'PMR:council',
      issuingAuthority: 'Верховный Совет ПМР',
      title: 'Закон Приднестровской Молдавской Республики «О налоге на доходы организаций»',
      number: '156-З-V',
      category: 'legislation',
      type: 'law',
      originalLanguage: 'ru',
      taxpayerCategories: null,
      relatedDocumentIds: [],
    },
    observedOn,
    {
      '2026-06-09': {
        referenceUrl:
          'https://www.vspmr.org/legislation/laws/zakonodateljnie-akti-pridnestrovskoy-moldavskoy-respubliki-v-sfere-byudjetnogo-finansovogo-ekonomicheskogo-nalogovogo-zakonodateljstva/zakon-pridnestrovskoy-moldavskoy-respubliki-o-naloge-na-dohodi-organizatsiy.html',
        originalUrl: 'https://vspmr.org/file.xp?file=132180',
        status: 'unavailable',
        notes: 'Карточка указывает редакцию. Вложение не получено.',
        adoptedOn: '2011-09-29',
        revisionAsOf: '2026-06-09',
      },
    },
  ),
  catalogDocument<'PMR'>(
    {
      id: 'PMR:simplified-regime',
      jurisdiction: 'PMR',
      sourceId: 'PMR:council',
      issuingAuthority: 'Верховный Совет ПМР',
      title:
        'Закон Приднестровской Молдавской Республики «Специальный налоговый режим – упрощенная система налогообложения»',
      number: '270-З-VI',
      category: 'tax-regimes',
      type: 'law',
      originalLanguage: 'ru',
      taxpayerCategories: null,
      relatedDocumentIds: [],
    },
    observedOn,
    {
      '2026-11-14': {
        referenceUrl:
          'https://www.vspmr.org/legislation/laws/zakonodateljnie-akti-pridnestrovskoy-moldavskoy-respubliki-v-sfere-byudjetnogo-finansovogo-ekonomicheskogo-nalogovogo-zakonodateljstva/zakon-pridnestrovskoy-moldavskoy-respubliki-spetsialjniy-nalogoviy-rejim-uproschennaya-sistema-nalogooblojeniya-.html',
        originalUrl: 'https://www.vspmr.org/file.xp?file=135677',
        status: 'unavailable',
        notes: 'Вложение не получено. На карточке есть отдельное приложение на 01.01.2026.',
        adoptedOn: '2018-09-30',
        revisionAsOf: '2026-11-14',
      },
    },
  ),
  catalogDocument<'PMR'>(
    {
      id: 'PMR:gis-regulation',
      jurisdiction: 'PMR',
      sourceId: 'PMR:report',
      issuingAuthority: 'Правительство ПМР',
      title:
        'Об утверждении Положения о порядке функционирования государственной информационной системы «Электронная отчетность» при представлении налогоплательщиками финансовой, налоговой, статистической и иных форм отчетностей в электронном виде',
      number: '34',
      category: 'legislation',
      type: 'regulation',
      originalLanguage: 'ru',
      taxpayerCategories: null,
      relatedDocumentIds: ['PMR:electronic-signature-law', 'PMR:electronic-reporting-law'],
    },
    observedOn,
    {
      'revision-3': {
        referenceUrl: 'https://report.gospmr.org/docs/com/Polozenie.pdf',
        originalUrl: 'https://report.gospmr.org/docs/com/Polozenie.pdf',
        status: 'pending-review',
        notes:
          'Титул указывает редакцию № 3. Наличие более поздних редакций и переходных положений требует сверки.',
        adoptedOn: '2021-02-09',
        publishedOn: '2021-02-15',
        revision: '3',
        revisionAsOf: '2023-12-23',
        original: {
          mediaType: 'application/pdf',
          retrievedOn: '2026-12-08',
          sha256: 'acc8198adc0cf74b568f24be3577e708f6bd32b1ffc88ccdb0bcc0384411117a',
          storage: {
            path: 'pmr/legislation/gis-regulation-revision-3-2023-12-23.pdf',
            publicationReferenceUrl: 'https://report.gospmr.org/company.html',
          },
        },
      },
    },
  ),
  catalogDocument<'PMR'>(
    {
      id: 'PMR:electronic-signature-law',
      jurisdiction: 'PMR',
      sourceId: 'PMR:report',
      issuingAuthority: 'Верховный Совет ПМР',
      title: 'Об электронном документе и электронной подписи',
      number: '205-З-VI',
      category: 'legislation',
      type: 'law',
      originalLanguage: 'ru',
      taxpayerCategories: null,
      relatedDocumentIds: [],
    },
    observedOn,
    {
      catalogued: {
        referenceUrl: 'https://report.gospmr.org/docs/com/Polozenie.pdf',
        originalUrl: null,
        status: 'discovered',
        notes:
          'Ссылка на закон в постановлении № 34, САЗ 17-28. Прямой текст редакции подлежит поиску.',
        adoptedOn: '2017-07-03',
      },
    },
  ),
  catalogDocument<'PMR'>(
    {
      id: 'PMR:electronic-reporting-law',
      jurisdiction: 'PMR',
      sourceId: 'PMR:report',
      issuingAuthority: 'Верховный Совет ПМР',
      title:
        'О порядке представления финансовой, налоговой и статистической отчетностей в электронном виде по телекоммуникационным каналам связи',
      number: '271-З-V',
      category: 'legislation',
      type: 'law',
      originalLanguage: 'ru',
      taxpayerCategories: null,
      relatedDocumentIds: [],
    },
    observedOn,
    {
      catalogued: {
        referenceUrl: 'https://report.gospmr.org/docs/com/Polozenie.pdf',
        originalUrl: null,
        status: 'discovered',
        notes:
          'Ссылка на закон в постановлении № 34, САЗ 12-1. Прямой текст редакции подлежит поиску.',
        adoptedOn: '2011-12-29',
      },
    },
  ),
  catalogDocument<'PMR'>(
    {
      id: 'PMR:gis-forms',
      jurisdiction: 'PMR',
      sourceId: 'PMR:report',
      issuingAuthority: 'Министерство финансов ПМР',
      title:
        'Перечень форм отчетов, доступных для сдачи экономическими агентами в электронной форме посредством ГИС «Электронная отчетность»',
      number: null,
      category: 'reporting-forms',
      type: 'form-index',
      originalLanguage: 'ru',
      taxpayerCategories: null,
      relatedDocumentIds: [],
    },
    observedOn,
    {
      'observed-2026-12-08': {
        referenceUrl: 'https://report.gospmr.org/docs/com/TemplatesListPDF.pdf',
        originalUrl: 'https://report.gospmr.org/docs/com/TemplatesListPDF.pdf',
        status: 'pending-review',
        notes:
          '190 нумерованных строк в пяти перечнях. Получены байты для сверки и подсчёта. Условия хранения копии перечня требуют уточнения.',
        original: {
          mediaType: 'application/pdf',
          retrievedOn: '2026-12-08',
          sha256: '0a1b0f979ebd44a85ae7e4a1e0d130d1f5e83c144f167ffc10e2765834801484',
          storage: null,
        },
      },
    },
  ),
  catalogDocument<'PMR'>(
    {
      id: 'PMR:gis-nonprofit-forms',
      jurisdiction: 'PMR',
      sourceId: 'PMR:report',
      issuingAuthority: 'Министерство финансов ПМР',
      title:
        'Перечень шаблонов форм отчетности, доступных для сдачи общественными организациями в электронной форме посредством ГИС «Электронная отчетность»',
      number: null,
      category: 'reporting-forms',
      type: 'form-index',
      originalLanguage: 'ru',
      taxpayerCategories: ['общественные организации'],
      relatedDocumentIds: ['PMR:gis-forms'],
    },
    observedOn,
    {
      'observed-2026-12-08': {
        referenceUrl: 'https://report.gospmr.org/docs/com/NKO.pdf',
        originalUrl: 'https://report.gospmr.org/docs/com/NKO.pdf',
        status: 'pending-review',
        notes:
          '29 позиций. Возможны пересечения с общим перечнем. Условия хранения копии перечня требуют уточнения.',
        original: {
          mediaType: 'application/pdf',
          retrievedOn: '2026-12-08',
          sha256: '89e01b7c470628f53552749d9814718d16a5bbe8a48fdf02dbf61e0ce8cd12e6',
          storage: null,
        },
      },
    },
  ),
  catalogDocument<'PMR'>(
    {
      id: 'PMR:gis-xml',
      jurisdiction: 'PMR',
      sourceId: 'PMR:report',
      issuingAuthority: 'Министерство финансов ПМР',
      title: 'Структура данных отчета',
      number: null,
      category: 'instructions',
      type: 'technical-specification',
      originalLanguage: 'ru',
      taxpayerCategories: null,
      relatedDocumentIds: ['PMR:gis-regulation'],
    },
    observedOn,
    {
      'observed-2026-12-08': {
        referenceUrl: 'https://report.gospmr.org/docs/com/XML.pdf',
        originalUrl: 'https://report.gospmr.org/docs/com/XML.pdf',
        status: 'pending-review',
        notes:
          'Описаны структура и примеры XML. Условия хранения копии руководства требуют уточнения.',
        original: {
          mediaType: 'application/pdf',
          retrievedOn: '2026-12-08',
          sha256: '75743e5db2d22faca3d80d0bcf70103f4803aa9ab2345d502e3373e68be87fbb',
          storage: null,
        },
      },
    },
  ),
  catalogDocument<'PMR'>(
    {
      id: 'PMR:gis-organization-guide',
      jurisdiction: 'PMR',
      sourceId: 'PMR:report',
      issuingAuthority: 'Министерство финансов ПМР',
      title: 'Руководство пользователя. Модуль «Организация»',
      number: null,
      category: 'instructions',
      type: 'instruction',
      originalLanguage: 'ru',
      taxpayerCategories: null,
      relatedDocumentIds: ['PMR:gis-regulation'],
    },
    observedOn,
    {
      '2025-10-23': {
        referenceUrl: 'https://report.gospmr.org/docs/com/ComApp.pdf',
        originalUrl: 'https://report.gospmr.org/docs/com/ComApp.pdf',
        status: 'pending-review',
        notes: 'Дата указана на титуле. Номер редакции не указан.',
        revisionAsOf: '2025-10-23',
      },
    },
  ),
  catalogDocument<'PMR'>(
    {
      id: 'PMR:gis-excel-guide',
      jurisdiction: 'PMR',
      sourceId: 'PMR:report',
      issuingAuthority: 'Министерство финансов ПМР',
      title: 'Руководство пользователя по надстройке Excel',
      number: null,
      category: 'instructions',
      type: 'instruction',
      originalLanguage: 'ru',
      taxpayerCategories: null,
      relatedDocumentIds: ['PMR:gis-xml'],
    },
    observedOn,
    {
      '2025-10-23': {
        referenceUrl: 'https://report.gospmr.org/docs/com/ExcelAddInForCompany.pdf',
        originalUrl: 'https://report.gospmr.org/docs/com/ExcelAddInForCompany.pdf',
        status: 'pending-review',
        notes: 'Дата указана на титуле. Номер редакции не указан.',
        revisionAsOf: '2025-10-23',
      },
    },
  ),
  catalogDocument<'PMR'>(
    {
      id: 'PMR:social-tax-law',
      jurisdiction: 'PMR',
      sourceId: 'PMR:council',
      issuingAuthority: 'Верховный Совет ПМР',
      title: 'О едином социальном налоге и обязательном страховом взносе',
      number: '344-З',
      category: 'social-insurance',
      type: 'law',
      originalLanguage: 'ru',
      taxpayerCategories: null,
      relatedDocumentIds: [],
    },
    observedOn,
    {
      '2026-04-03': {
        referenceUrl:
          'https://www.vspmr.org/legislation/laws/zakonodateljnie-akti-pridnestrovskoy-moldavskoy-respubliki-v-sfere-byudjetnogo-finansovogo-ekonomicheskogo-nalogovogo-zakonodateljstva/zakon-pridnestrovskoy-moldavskoy-respubliki-o-edinom-sotsialjnom-naloge.html',
        originalUrl: 'https://www.vspmr.org/file.xp?file=130427',
        status: 'unavailable',
        notes: 'Редакция указана в карточке Верховного Совета. Прямое вложение не прочиталось.',
        adoptedOn: '2000-09-30',
        revisionAsOf: '2026-04-03',
      },
    },
  ),
];
