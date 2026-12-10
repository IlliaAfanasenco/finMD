import { catalogDocument } from '../document';
import type { RegulatoryDocument } from '@/domain/regulatory/catalog';

const gisIndex = 'https://report.gospmr.org/docs/com/TemplatesListPDF.pdf';
const observed = '2026-12-10';
const economy = 'Министерство экономического развития ПМР';
const order203 =
  'https://www.minjust.gospmr.org/oo/Publication.nsf/805c7c76d1c2ddb8c2258213005be80f/fc7a4b6c90ada44cc225838c002d61c4%21OpenDocument';
const order2019 =
  'https://minjust.org/oo/Publication.nsf/805c7c76d1c2ddb8c2258213005be80f/0b63b992f13d4532c2258409002cfc57%21OpenDocument';
const order2024 =
  'https://www.minjust.org/oo/Publication.nsf/9306298df912e905c2258221004d4624/ccd61c65bbb03d65c2258b50004a26e2%21OpenDocument';
const statistics = 'Государственная служба статистики ПМР';

export const smallBusinessDocuments = [
  catalogDocument<'PMR'>(
    {
      id: 'PMR:gis-small-enterprise-indicators',
      jurisdiction: 'PMR',
      sourceId: 'PMR:report',
      issuingAuthority: statistics,
      title: 'Отчет об основных показателях деятельности малого предприятия',
      number: '1-МП',
      category: 'statistics',
      type: 'reporting-form',
      originalLanguage: 'ru',
      taxpayerCategories: ['Малые предприятия (по заголовку перечня)'],
      relatedDocumentIds: [
        'PMR:gis-forms',
        'PMR:statistics-order-203',
        'PMR:small-enterprise-instructions',
      ],
    },
    observed,
    {
      'gis-index': {
        referenceUrl: gisIndex + '#page=4',
        originalUrl: null,
        status: 'discovered',
        notes:
          'Раздел 3, позиция 1. Перечень указывает квартальную и годовую периодичность и две даты подачи. Редакцию, переходные положения и применимость сроков предстоит проверить. Отдельный пустой бланк не получен.',
      },
    },
  ),
  catalogDocument<'PMR'>(
    {
      id: 'PMR:statistics-order-203',
      jurisdiction: 'PMR',
      sourceId: 'PMR:justice-publication',
      issuingAuthority: statistics,
      title:
        'Об утверждении Формы государственной статистической отчетности № 1–МП (квартальная, годовая) и Инструкции по ее заполнению',
      number: '203',
      category: 'legislation',
      type: 'regulation',
      originalLanguage: 'ru',
      taxpayerCategories: null,
      relatedDocumentIds: [
        'PMR:gis-small-enterprise-indicators',
        'PMR:small-enterprise-instructions',
      ],
    },
    observed,
    {
      'order-2018': {
        adoptedOn: '2018-12-12',
        revision: 'Приказ № 203, САЗ 19-3',
        referenceUrl: order203,
        originalUrl: null,
        status: 'pending-review',
        notes:
          'Официальная публикация базового приказа найдена. Точный период действия редакции не установлен.',
      },
      'amendment-2019': {
        revision: 'Изменения 2019 года',
        referenceUrl: order2019,
        originalUrl: null,
        status: 'discovered',
        notes:
          'Обнаружено официальное упоминание поправок. Содержание и переходные положения требуют сверки.',
      },
      'amendment-2024': {
        revision: 'Изменения 2024 года',
        referenceUrl: order2024,
        originalUrl: null,
        status: 'discovered',
        notes:
          'Обнаружено официальное упоминание поправок. Содержание и переходные положения требуют сверки.',
      },
    },
  ),
  catalogDocument<'PMR'>(
    {
      id: 'PMR:small-enterprise-instructions',
      jurisdiction: 'PMR',
      sourceId: 'PMR:justice-publication',
      issuingAuthority: statistics,
      title: 'Инструкция по заполнению формы государственной статистической отчетности № 1–МП',
      number: '203',
      category: 'instructions',
      type: 'instruction',
      originalLanguage: 'ru',
      taxpayerCategories: null,
      relatedDocumentIds: ['PMR:statistics-order-203', 'PMR:gis-small-enterprise-indicators'],
    },
    observed,
    {
      'order-203-annex': {
        referenceUrl: order203,
        originalUrl: null,
        status: 'unavailable',
        notes:
          'Приказ утверждает инструкцию. Отдельный оригинал действующей редакции и поправки не получены.',
      },
    },
  ),
  catalogDocument<'PMR'>(
    {
      id: 'PMR:gis-simplified-balance',
      jurisdiction: 'PMR',
      sourceId: 'PMR:report',
      issuingAuthority: economy,
      title: 'Балансовый отчет о финансовом положении',
      number: 'Форма_1 У',
      category: 'reporting-forms',
      type: 'reporting-form',
      originalLanguage: 'ru',
      taxpayerCategories: ['Организации на упрощённой системе (по заголовку перечня)'],
      relatedDocumentIds: ['PMR:gis-forms'],
    },
    observed,
    {
      'gis-index': {
        referenceUrl: gisIndex + '#page=3',
        originalUrl: null,
        status: 'discovered',
        notes:
          'Раздел 2, позиция 16. Перечень называет форму годовой. Публикация отдельного бланка и срок действия не установлены.',
      },
    },
  ),
  catalogDocument<'PMR'>(
    {
      id: 'PMR:gis-simplified-results',
      jurisdiction: 'PMR',
      sourceId: 'PMR:report',
      issuingAuthority: economy,
      title: 'Отчет о финансовых результатах',
      number: 'Форма_2 У',
      category: 'reporting-forms',
      type: 'reporting-form',
      originalLanguage: 'ru',
      taxpayerCategories: ['Организации на упрощённой системе (по заголовку перечня)'],
      relatedDocumentIds: ['PMR:gis-forms'],
    },
    observed,
    {
      'gis-index': {
        referenceUrl: gisIndex + '#page=3',
        originalUrl: null,
        status: 'discovered',
        notes:
          'Раздел 2, позиция 17. Перечень называет форму годовой. Публикация отдельного бланка и срок действия не установлены.',
      },
    },
  ),
  catalogDocument<'PMR'>(
    {
      id: 'PMR:gis-simplified-payroll',
      jurisdiction: 'PMR',
      sourceId: 'PMR:report',
      issuingAuthority: 'Министерство финансов ПМР',
      title:
        'Отчет об общих суммах выплат, начисленных в пользу работников и иных физических лиц, исчисленных суммах подоходного налога, единого социального налога, обязательного страхового взноса, суммах начисленных пособий и самостоятельно произведенных расходов на обязательные цели государственного социального страхования по упрощенной системе налогообложения',
      number: 'Упрощ_ЕСН_ПН_',
      category: 'reporting-forms',
      type: 'reporting-form',
      originalLanguage: 'ru',
      taxpayerCategories: null,
      relatedDocumentIds: ['PMR:gis-forms', 'PMR:gis-nonprofit-forms'],
    },
    observed,
    {
      'gis-index': {
        referenceUrl: gisIndex + '#page=1',
        originalUrl: null,
        status: 'discovered',
        notes:
          'Раздел 1, позиция 23, периодичность в перечне — ежемесячная. Код опубликован также в отдельном перечне НКО. Категории плательщиков требуют правовой проверки.',
      },
    },
  ),
] satisfies readonly RegulatoryDocument<'PMR'>[];
