import { accountingDocuments } from './accounting';
import { smallBusinessDocuments } from './small-business';
import { catalogDocument } from '../document';

const observedOn = '2026-12-08';

export const documents = [
  ...accountingDocuments,
  ...smallBusinessDocuments,
  catalogDocument<'MOLDOVA'>(
    {
      id: 'MOLDOVA:tax-code',
      jurisdiction: 'MOLDOVA',
      sourceId: 'MOLDOVA:tax',
      issuingAuthority: 'Parlamentul Republicii Moldova',
      title: 'Codul fiscal',
      number: '1163-XIII',
      category: 'legislation',
      type: 'law',
      originalLanguage: 'ro',
      taxpayerCategories: null,
      relatedDocumentIds: [],
    },
    observedOn,
    {
      'sfs-copy': {
        referenceUrl: 'https://www.sfs.md/ro/pagina/codul-fiscal',
        originalUrl:
          'https://sfs.md/uploads/files/codul%20fiscal/PARLAMENTUL%20REPUBLICII%20MOLDOVA.pdf',
        status: 'pending-review',
        notes:
          'PDF SFS содержит историческую редакцию. Контрольный текст требуется сверить по Legis на нужный период.',
        adoptedOn: '1997-04-24',
        publishedOn: '1997-09-18',
      },
    },
  ),
  catalogDocument<'MOLDOVA'>(
    {
      id: 'MOLDOVA:accounting-law',
      jurisdiction: 'MOLDOVA',
      sourceId: 'MOLDOVA:legis',
      issuingAuthority: 'Parlamentul Republicii Moldova',
      title: 'Legea contabilității și raportării financiare',
      number: 'LP287/2017',
      category: 'legislation',
      type: 'law',
      originalLanguage: 'ro',
      taxpayerCategories: null,
      relatedDocumentIds: [],
    },
    observedOn,
    {
      'legis-110399': {
        referenceUrl: 'https://www.legis.md/cautare/downloadpdf/110399',
        originalUrl: 'https://www.legis.md/cautare/downloadpdf/110399',
        status: 'pending-review',
        notes: 'Исторический PDF содержит изменение LP302/2018. Дата редакции отдельно не указана.',
        adoptedOn: '2017-12-15',
        publishedOn: '2018-01-05',
      },
      'mf-linked-edition': {
        referenceUrl: 'https://mf.gov.md/ro/contabilitate-%C8%99i-audit/acte-legislative',
        originalUrl: 'https://www.legis.md/cautare/getResults?doc_id=120938&lang=ro',
        status: 'unavailable',
        notes:
          'Карточка Legis, на которую ссылается Минфин, не прочиталась. Дата редакции не установлена.',
        adoptedOn: '2017-12-15',
        publishedOn: '2018-01-05',
      },
    },
  ),
  catalogDocument<'MOLDOVA'>(
    {
      id: 'MOLDOVA:accounting-standards',
      jurisdiction: 'MOLDOVA',
      sourceId: 'MOLDOVA:finance',
      issuingAuthority: 'Ministerul Finanțelor',
      title: 'Ordin privind aprobarea Standardelor Naționale de Contabilitate',
      number: '118',
      category: 'accounting-standards',
      type: 'accounting-standard',
      originalLanguage: 'ro',
      taxpayerCategories: null,
      relatedDocumentIds: [],
    },
    observedOn,
    {
      'omf146-copy': {
        referenceUrl: 'https://www.legis.md/cautare/downloadpdf/130801',
        originalUrl: 'https://www.legis.md/cautare/downloadpdf/130801',
        status: 'pending-review',
        notes:
          'Реестр показывает приказ с изменениями № 146/2013, перечень СНС и методические указания. Для текста стандартов используется отдельная копия Минфина.',
        adoptedOn: '2013-08-06',
        publishedOn: '2013-08-16',
        revisionAsOf: '2013-10-18',
      },
      'mf-copy': {
        referenceUrl: 'https://mf.gov.md/ro/contabilitate-%C8%99i-audit/acte-legislative',
        originalUrl:
          'https://mf.gov.md/sites/default/files/legislatie/Standardele%20Na%C8%9Bionale%20de%20Contabilitate%20aprobate%20prin%20ordinul%20nr.%20118%20din%2006.08.2013.pdf',
        status: 'pending-review',
        notes:
          'PDF Минфина содержит изменения, в том числе по приказу № 48/2019. Дата среза всей копии не указана.',
        adoptedOn: '2013-08-06',
        publishedOn: '2013-08-16',
        original: {
          mediaType: 'application/pdf',
          retrievedOn: '2026-12-08',
          sha256: '6adc273e062ea08cf529f9112ddcc7ead59a4ab2d584014fd40aed64026850c6',
          storage: {
            path: 'moldova/accounting-standards/order-118-2013-mf-copy.pdf',
            publicationReferenceUrl:
              'https://mf.gov.md/ro/contabilitate-%C8%99i-audit/acte-legislative',
          },
        },
      },
    },
  ),
  catalogDocument<'MOLDOVA'>(
    {
      id: 'MOLDOVA:chart-of-accounts',
      jurisdiction: 'MOLDOVA',
      sourceId: 'MOLDOVA:finance',
      issuingAuthority: 'Ministerul Finanțelor',
      title: 'Ordin privind aprobarea Planului general de conturi contabile',
      number: '119',
      category: 'accounting-standards',
      type: 'chart-of-accounts',
      originalLanguage: 'ro',
      taxpayerCategories: null,
      relatedDocumentIds: [],
    },
    observedOn,
    {
      'omf166-copy': {
        referenceUrl: 'https://www.legis.md/cautare/downloadpdf/81624',
        originalUrl: 'https://www.legis.md/cautare/downloadpdf/81624',
        status: 'pending-review',
        notes:
          'Исторический текст с переходными положениями OMF166/2013. В источниках отдельно указаны публикации приказа и приложения.',
        adoptedOn: '2013-08-06',
      },
      'omf111-copy': {
        referenceUrl: 'https://www.legis.md/cautare/downloadpdf/130818',
        originalUrl: 'https://www.legis.md/cautare/downloadpdf/130818',
        status: 'pending-review',
        notes:
          'Государственный реестр указывает OMF111/2021 и дату действия 17.09.2021. PDF фиксирует ссылку на приложение. Прямая загрузка 10.12.2026 вернула HTTP 403.',
        adoptedOn: '2013-08-06',
        revisionAsOf: '2021-09-17',
        effectiveFrom: '2021-09-17',
      },
      'mf-copy': {
        referenceUrl: 'https://mf.gov.md/ro/contabilitate-%C8%99i-audit/acte-legislative',
        originalUrl:
          'https://mf.gov.md/sites/default/files/legislatie/Planul%20general%20de%20conturi%20contabile.pdf',
        status: 'pending-review',
        notes: 'Дата редакции PDF не указана. В каталоге Минфина перечислены отдельные поправки.',
        adoptedOn: '2013-08-06',
        publishedOn: '2013-08-16',
        original: {
          mediaType: 'application/pdf',
          retrievedOn: '2026-12-08',
          sha256: '0b2271eb4477f8fa4af660a227669629c9162651c99d1f144feb9b6eb64764ab',
          storage: {
            path: 'moldova/accounting-standards/order-119-2013-mf-copy.pdf',
            publicationReferenceUrl:
              'https://mf.gov.md/ro/contabilitate-%C8%99i-audit/acte-legislative',
          },
        },
      },
    },
  ),
  catalogDocument<'MOLDOVA'>(
    {
      id: 'MOLDOVA:trusted-services-law',
      jurisdiction: 'MOLDOVA',
      sourceId: 'MOLDOVA:legis',
      issuingAuthority: 'Parlamentul Republicii Moldova',
      title: 'Lege privind identificarea electronică și serviciile de încredere',
      number: 'LP124/2022',
      category: 'legislation',
      type: 'law',
      originalLanguage: 'ro',
      taxpayerCategories: null,
      relatedDocumentIds: [],
    },
    observedOn,
    {
      'legis-149049': {
        referenceUrl: 'https://www.legis.md/cautare/downloadpdf/149049',
        originalUrl: 'https://www.legis.md/cautare/downloadpdf/149049',
        status: 'pending-review',
        notes:
          'PDF отмечает поправку LP117/2025 со вступлением в силу 18.06.2025. Локальная загрузка получила HTTP 403.',
        adoptedOn: '2022-05-19',
        publishedOn: '2022-06-10',
      },
    },
  ),
  catalogDocument<'MOLDOVA'>(
    {
      id: 'MOLDOVA:ipc21',
      jurisdiction: 'MOLDOVA',
      sourceId: 'MOLDOVA:tax',
      issuingAuthority: 'Ministerul Finanțelor',
      title:
        'Declarație privind reținerea impozitului pe venit, a primelor de asigurare obligatorie de asistență medicală și a contribuțiilor de asigurări sociale de stat obligatorii calculate',
      number: 'IPC21',
      category: 'payroll',
      type: 'reporting-form',
      originalLanguage: 'ro',
      taxpayerCategories: null,
      relatedDocumentIds: ['MOLDOVA:ipc21-instructions'],
    },
    observedOn,
    {
      'sfs-205': {
        referenceUrl: 'https://sfs.md/ro/formular/',
        originalUrl: 'https://sfs.md/uploads/blank/205/document/formularpdf-6732eff86424b.pdf',
        status: 'pending-review',
        notes:
          'Бланк читается в публичном веб-просмотре. Локальная загрузка не удалась. Применимость редакции требует сверки.',
      },
    },
  ),
  catalogDocument<'MOLDOVA'>(
    {
      id: 'MOLDOVA:ipc21-instructions',
      jurisdiction: 'MOLDOVA',
      sourceId: 'MOLDOVA:tax',
      issuingAuthority: 'Ministerul Finanțelor',
      title: 'Instrucțiunea cu privire la modul de completare a Declarației (Forma IPC21)',
      number: null,
      category: 'instructions',
      type: 'instruction',
      originalLanguage: 'ro',
      taxpayerCategories: null,
      relatedDocumentIds: [],
    },
    observedOn,
    {
      'sfs-196': {
        referenceUrl: 'https://sfs.md/ro/formular/',
        originalUrl: 'https://sfs.md/uploads/blank/196/document/instructiunepdf-66955fb61bdc4.pdf',
        status: 'pending-review',
        notes:
          'Официальный каталог указывает редакцию инструкции по приказу № 75/2024 для периодов с июля 2024 года. Нужна сверка с редакцией бланка.',
      },
    },
  ),
  catalogDocument<'MOLDOVA'>(
    {
      id: 'MOLDOVA:tva12',
      jurisdiction: 'MOLDOVA',
      sourceId: 'MOLDOVA:tax',
      issuingAuthority: 'Ministerul Finanțelor',
      title: 'Declarația privind TVA',
      number: 'TVA12',
      category: 'reporting-forms',
      type: 'reporting-form',
      originalLanguage: 'ro',
      taxpayerCategories: null,
      relatedDocumentIds: [],
    },
    observedOn,
    {
      'sfs-174': {
        referenceUrl: 'https://sfs.md/ro/formular/',
        originalUrl:
          'https://sfs.md/uploads/blank/174/document/formular-tva12pdf-63d518a5010b3.pdf',
        status: 'pending-review',
        notes:
          'Бланк читается в публичном веб-просмотре. Локальная загрузка не удалась. SFS отдельно указывает изменение правил заполнения с 01.01.2026.',
      },
    },
  ),
  catalogDocument<'MOLDOVA'>(
    {
      id: 'MOLDOVA:ven12',
      jurisdiction: 'MOLDOVA',
      sourceId: 'MOLDOVA:tax',
      issuingAuthority: 'Serviciul Fiscal de Stat',
      title: 'Declarația cu privire la impozitul pe venit',
      number: 'VEN12',
      category: 'reporting-forms',
      type: 'reporting-form',
      originalLanguage: 'ro',
      taxpayerCategories: null,
      relatedDocumentIds: [],
    },
    observedOn,
    {
      catalogued: {
        referenceUrl: 'https://sfs.md/ro/formular/persoane_juridice',
        originalUrl: null,
        status: 'discovered',
        notes: 'Форма найдена в каталоге SFS. Прямой файл и применимая редакция подлежат сверке.',
      },
    },
  ),
  catalogDocument<'MOLDOVA'>(
    {
      id: 'MOLDOVA:bns-forms-2026',
      jurisdiction: 'MOLDOVA',
      sourceId: 'MOLDOVA:statistics',
      issuingAuthority: 'Biroul Național de Statistică',
      title: 'Formulare statistice 2026',
      number: null,
      category: 'statistics',
      type: 'form-index',
      originalLanguage: 'ro',
      taxpayerCategories: null,
      relatedDocumentIds: [],
    },
    observedOn,
    {
      '2026': {
        referenceUrl: 'https://statistica.gov.md/ro/formulare-statistice-2026-10183_62170.html',
        originalUrl: null,
        status: 'pending-review',
        notes:
          'Открытый перечень BNS по областям и номерам форм. Варианты по периодичности и приложения перечислены в каталоге.',
      },
    },
  ),
  catalogDocument<'MOLDOVA'>(
    {
      id: 'MOLDOVA:financial-statements',
      jurisdiction: 'MOLDOVA',
      sourceId: 'MOLDOVA:statistics',
      issuingAuthority: 'Biroul Național de Statistică',
      title: 'Situațiile financiare',
      number: null,
      category: 'reporting-forms',
      type: 'form-index',
      originalLanguage: 'ro',
      taxpayerCategories: null,
      relatedDocumentIds: [],
    },
    observedOn,
    {
      catalogued: {
        referenceUrl: 'https://statistica.gov.md/ro/situatiile-financiare-9638.html',
        originalUrl: null,
        status: 'discovered',
        notes:
          'Раздел BNS об ежегодных финансовых формах и порядке подачи. Бланки и редакции подлежат сверке.',
      },
    },
  ),
  catalogDocument<'MOLDOVA'>(
    {
      id: 'MOLDOVA:reporting-guide',
      jurisdiction: 'MOLDOVA',
      sourceId: 'MOLDOVA:report',
      issuingAuthority: 'Ghișeul unic de raportare electronică',
      title: 'Instrucțiuni de utilizare a serviciului „Ghișeul unic de raportare electronică”',
      number: null,
      category: 'instructions',
      type: 'instruction',
      originalLanguage: 'ro',
      taxpayerCategories: null,
      relatedDocumentIds: [],
    },
    observedOn,
    {
      'portal-copy': {
        referenceUrl:
          'https://raportare.gov.md/file/WmRjNVRJNVpFYTJtRXpKTCtDZ0tHQ21iKzE5NXJnWXVLQjV5SlpuT3R6d1BuekpnWE1RT2VPY2FGeEZESWFEVXdMZVRSb0pWODFNRXArZGNUU295TEJxenczbC85T21ib0dIQytNbXBVQTQ9?type=view',
        originalUrl:
          'https://raportare.gov.md/file/WmRjNVRJNVpFYTJtRXpKTCtDZ0tHQ21iKzE5NXJnWXVLQjV5SlpuT3R6d1BuekpnWE1RT2VPY2FGeEZESWFEVXdMZVRSb0pWODFNRXArZGNUU295TEJxenczbC85T21ib0dIQytNbXBVQTQ9?type=view',
        status: 'pending-review',
        notes:
          'Исторические примеры интерфейса описывают XML и XSD. Рабочие схемы текущих форм не получены. Локальный запрос к PDF не прошёл.',
      },
    },
  ),
  catalogDocument<'MOLDOVA'>(
    {
      id: 'MOLDOVA:e-factura-guide',
      jurisdiction: 'MOLDOVA',
      sourceId: 'MOLDOVA:invoice',
      issuingAuthority: 'Serviciul Fiscal de Stat',
      title: 'Ghid de integrare SIA „e-Factura”',
      number: null,
      category: 'instructions',
      type: 'technical-specification',
      originalLanguage: 'ro',
      taxpayerCategories: null,
      relatedDocumentIds: [],
    },
    observedOn,
    {
      'semi-automated': {
        referenceUrl: 'https://efactura.sfs.md/Help/Ghid_integrare_Semi_Automatizata.pdf',
        originalUrl: 'https://efactura.sfs.md/Help/Ghid_integrare_Semi_Automatizata.pdf',
        status: 'pending-review',
        notes:
          'Гайд для полуавтоматической интеграции. Версии схем, доступ и допустимые сценарии сверяются с SFS перед подключением.',
      },
    },
  ),
  catalogDocument<'MOLDOVA'>(
    {
      id: 'MOLDOVA:cnas-format',
      jurisdiction: 'MOLDOVA',
      sourceId: 'MOLDOVA:social',
      issuingAuthority: 'Casa Națională de Asigurări Sociale',
      title: 'Descrierea formatului în mod electronic',
      number: null,
      category: 'social-insurance',
      type: 'technical-specification',
      originalLanguage: 'ro',
      taxpayerCategories: null,
      relatedDocumentIds: [],
    },
    observedOn,
    {
      catalogued: {
        referenceUrl:
          'https://cnas.gov.md/ro/servicii/servicii/pentru-platitorii-de-contributii/descrierea-formatului-mod-electronic',
        originalUrl: null,
        status: 'discovered',
        notes: 'Официальный индекс описаний. Сверить виды подаваемых данных и редакции.',
      },
    },
  ),
  catalogDocument<'MOLDOVA'>(
    {
      id: 'MOLDOVA:tax-calendar-2026-09',
      jurisdiction: 'MOLDOVA',
      sourceId: 'MOLDOVA:tax',
      issuingAuthority: 'Serviciul Fiscal de Stat',
      title: 'Calendarul fiscal al contribuabilului pentru luna septembrie 2026',
      number: null,
      category: 'deadlines',
      type: 'calendar',
      originalLanguage: 'ro',
      taxpayerCategories: null,
      relatedDocumentIds: [],
    },
    observedOn,
    {
      '2026-09': {
        referenceUrl:
          'https://sfs.md/ro/stiri/calendarul-fiscal-al-contribuabilului-pentru-luna-septembrie-2026',
        originalUrl:
          'https://sfs.md/ro/stiri/calendarul-fiscal-al-contribuabilului-pentru-luna-septembrie-2026',
        status: 'pending-review',
        notes:
          'Информационный календарь SFS за один месяц. Сроки для конкретной регистрации сверяются с актами и разъяснениями.',
      },
    },
  ),
  catalogDocument<'MOLDOVA'>(
    {
      id: 'MOLDOVA:bns-m1',
      jurisdiction: 'MOLDOVA',
      sourceId: 'MOLDOVA:statistics',
      issuingAuthority: 'Biroul Național de Statistică',
      title: 'Câștigurile salariale și locurile de muncă vacante',
      number: 'M1',
      category: 'statistics',
      type: 'reporting-form',
      originalLanguage: 'ro',
      taxpayerCategories: null,
      relatedDocumentIds: ['MOLDOVA:bns-forms-2026'],
    },
    observedOn,
    {
      '2026-catalogue': {
        referenceUrl:
          'https://statistica.gov.md/ro/forta-de-munca-si-castigul-salarial-10183_62280.html',
        originalUrl:
          'https://statistica.gov.md/files/files/Formulare_statistice/2026/Forta_de_munca/M1_formular_2026_rom.docx',
        adoptedOn: '2026-03-31',
        status: 'pending-review',
        notes:
          'Бланк включён в каталог BNS на 2026 год. Приказ об утверждении № 26. Оригинал сохранён без изменений с атрибуцией BNS по CC BY 4.0.',
        original: {
          mediaType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
          retrievedOn: '2026-12-08',
          sha256: '145fb91c70441789019a64c6e9753f19904c8c7c88950286aa9ebfe34289bf15',
          storage: {
            path: 'moldova/statistics/m1-2026-bns.docx',
            publicationReferenceUrl:
              'https://statistica.gov.md/ro/forta-de-munca-si-castigul-salarial-10183_62280.html',
            licenseUrl: 'https://statistica.gov.md/ro/copyright-139.html',
          },
        },
      },
    },
  ),
  catalogDocument<'MOLDOVA'>(
    {
      id: 'MOLDOVA:bns-m3',
      jurisdiction: 'MOLDOVA',
      sourceId: 'MOLDOVA:statistics',
      issuingAuthority: 'Biroul Național de Statistică',
      title: 'Câştigurile salariale şi costul forţei de muncă',
      number: 'M3',
      category: 'statistics',
      type: 'reporting-form',
      originalLanguage: 'ro',
      taxpayerCategories: null,
      relatedDocumentIds: ['MOLDOVA:bns-forms-2026', 'MOLDOVA:bns-m3-annex'],
    },
    observedOn,
    {
      '2026-catalogue': {
        referenceUrl:
          'https://statistica.gov.md/ro/forta-de-munca-si-castigul-salarial-10183_62280.html',
        originalUrl:
          'https://statistica.gov.md/files/files/Formulare_statistice/2026/Forta_de_munca/M3.docx',
        adoptedOn: '2025-12-01',
        status: 'pending-review',
        notes:
          'Бланк включён в каталог BNS на 2026 год. Приказ об утверждении № 135. Оригинал сохранён без изменений с атрибуцией BNS по CC BY 4.0.',
        original: {
          mediaType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
          retrievedOn: '2026-12-08',
          sha256: '0a7bbc1e6fe70a2b09d2a652ec5350a3f4e9a6927542bef684b81c609a0eee38',
          storage: {
            path: 'moldova/statistics/m3-2026-bns.docx',
            publicationReferenceUrl:
              'https://statistica.gov.md/ro/forta-de-munca-si-castigul-salarial-10183_62280.html',
            licenseUrl: 'https://statistica.gov.md/ro/copyright-139.html',
          },
        },
      },
    },
  ),
  catalogDocument<'MOLDOVA'>(
    {
      id: 'MOLDOVA:bns-m3-annex',
      jurisdiction: 'MOLDOVA',
      sourceId: 'MOLDOVA:statistics',
      issuingAuthority: 'Biroul Național de Statistică',
      title: 'Câştigurile salariale şi costul forţei de muncă',
      number: 'M3 Anexă',
      category: 'statistics',
      type: 'reporting-form',
      originalLanguage: 'ro',
      taxpayerCategories: null,
      relatedDocumentIds: ['MOLDOVA:bns-forms-2026', 'MOLDOVA:bns-m3'],
    },
    observedOn,
    {
      '2026-catalogue': {
        referenceUrl:
          'https://statistica.gov.md/ro/forta-de-munca-si-castigul-salarial-10183_62280.html',
        originalUrl:
          'https://statistica.gov.md/files/files/Formulare_statistice/2026/Forta_de_munca/M3_Anexa.docx',
        adoptedOn: '2025-12-01',
        status: 'pending-review',
        notes:
          'Бланк включён в каталог BNS на 2026 год. Приказ об утверждении № 135. Оригинал сохранён без изменений с атрибуцией BNS по CC BY 4.0.',
        original: {
          mediaType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
          retrievedOn: '2026-12-08',
          sha256: '15122f89f232f58f3472307fc8d3dc1be396943bbb7c7fcf0536a5475dfb6d58',
          storage: {
            path: 'moldova/statistics/m3-annex-2026-bns.docx',
            publicationReferenceUrl:
              'https://statistica.gov.md/ro/forta-de-munca-si-castigul-salarial-10183_62280.html',
            licenseUrl: 'https://statistica.gov.md/ro/copyright-139.html',
          },
        },
      },
    },
  ),
];
