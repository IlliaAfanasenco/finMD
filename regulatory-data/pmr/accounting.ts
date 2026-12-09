import { catalogDocument } from '../document';

const observedOn = '2026-12-09';
const jurisdiction = 'PMR';
const sourceId = 'PMR:legal-legacy';
const originalLanguage = 'ru';
const finance = 'Министерство финансов ПМР';
const economy = 'Министерство экономического развития ПМР';
const law = ['PMR:accounting-law'] as const;

export const accountingDocuments = [
  catalogDocument<'PMR'>(
    {
      id: 'PMR:chart-of-accounts',
      jurisdiction,
      sourceId,
      issuingAuthority: finance,
      originalLanguage,
      title:
        'Об утверждении Плана счетов бухгалтерского учета финансово-хозяйственной деятельности организаций и Инструкции по применению счетов бухгалтерского учета',
      number: '182',
      category: 'accounting-standards',
      type: 'chart-of-accounts',
      taxpayerCategories: null,
      relatedDocumentIds: law,
    },
    observedOn,
    {
      initial: {
        referenceUrl: 'https://www.ulpmr.ru/ul/show/ESXKHWk5D1ihf7O5t7uJOfczbRjzbKUgEhMc%3D',
        originalUrl: null,
        status: 'pending-review',
        adoptedOn: '2011-10-19',
        effectiveFrom: '2012-01-01',
        notes:
          'Исходный приказ Министерства финансов с приложениями, САЗ 11-49. Дата прекращения действия исходной редакции требует проверки.',
      },
      '2016-08-04': {
        referenceUrl: 'https://www.ulpmr.ru/ul/show/J1vShRIZbjZV5FOI0rLFaxgM05hkv/ReNR1s%3D',
        originalUrl: null,
        status: 'pending-review',
        adoptedOn: '2011-10-19',
        revisionAsOf: '2016-08-04',
        notes:
          'САЗ 11-49. Исходный приказ указывает вступление в силу 01.01.2012. Дата действия консолидированного текста отдельно не установлена. Составитель пометил эту редакцию как официально не опубликованную.',
      },
    },
  ),
  catalogDocument<'PMR'>(
    {
      id: 'PMR:accounting-standard-1',
      jurisdiction,
      sourceId,
      issuingAuthority: finance,
      originalLanguage,
      title:
        'Об утверждении стандарта бухгалтерского учета № 1 «Представление финансовой отчетности»',
      number: '76',
      category: 'accounting-standards',
      type: 'accounting-standard',
      taxpayerCategories: null,
      relatedDocumentIds: law,
    },
    observedOn,
    {
      '2011-09-28': {
        referenceUrl: 'https://www.ulpmr.ru/ul/show/DigS0LnPkTp7okZZmsSiHJo9jTFuvAdba6hc%3D',
        originalUrl: null,
        status: 'pending-review',
        adoptedOn: '2010-04-26',
        revisionAsOf: '2011-09-28',
        notes:
          'САЗ 10-23. Консолидированный текст ЮЛ с поправками № 170. Исходный приказ указывает 01.01.2011. Даты применимости редакции требуют проверки.',
      },
    },
  ),
  catalogDocument<'PMR'>(
    {
      id: 'PMR:accounting-standard-16',
      jurisdiction,
      sourceId,
      issuingAuthority: finance,
      originalLanguage,
      title: 'Об утверждении стандарта бухгалтерского учета № 16 «Основные средства»',
      number: '175',
      category: 'accounting-standards',
      type: 'accounting-standard',
      taxpayerCategories: null,
      relatedDocumentIds: law,
    },
    observedOn,
    {
      initial: {
        referenceUrl: 'https://www.ulpmr.ru/ul/show/Yr3fHzwSBPx4QlDV5osxjR839WYroxnIOWYM%3D',
        originalUrl: null,
        status: 'pending-review',
        adoptedOn: '2009-07-02',
        effectiveFrom: '2010-01-01',
        notes:
          'Текст исходного приказа. Поправки № 170 от 28.09.2011 перечислены отдельно. Требуется сверка последующих редакций и переходных положений.',
      },
    },
  ),
  catalogDocument<'PMR'>(
    {
      id: 'PMR:accounting-standard-18',
      jurisdiction,
      sourceId,
      issuingAuthority: finance,
      originalLanguage,
      title: 'Об утверждении стандарта бухгалтерского учета № 18 «Выручка»',
      number: '136',
      category: 'accounting-standards',
      type: 'accounting-standard',
      taxpayerCategories: null,
      relatedDocumentIds: law,
    },
    observedOn,
    {
      initial: {
        referenceUrl: 'https://ulpmr.ru/ul/show/CGKF0VTsSnGhV8nMQwQfHe5Hmq5oKmx98Xlc%3D',
        originalUrl: null,
        status: 'pending-review',
        adoptedOn: '2011-07-20',
        effectiveFrom: '2012-01-01',
        notes:
          'Текст исходного приказа. Необходимо проверить последующие редакции и связанные инструкции о признании доходов.',
      },
    },
  ),
  catalogDocument<'PMR'>(
    {
      id: 'PMR:accounting-registers',
      jurisdiction,
      sourceId,
      issuingAuthority: economy,
      originalLanguage,
      title:
        'Об утверждении Альбома унифицированных форм первичной учетной документации и Перечня регистров бухгалтерского учета',
      number: '226',
      category: 'instructions',
      type: 'instruction',
      taxpayerCategories: null,
      relatedDocumentIds: law,
    },
    observedOn,
    {
      '2013-04-10': {
        referenceUrl: 'https://www.ulpmr.ru/ul/show/FKq7F4tN9KjJan04Fvy7nlhephXHF5RNTuAE%3D',
        originalUrl: null,
        status: 'pending-review',
        adoptedOn: '2008-12-02',
        revisionAsOf: '2013-04-10',
        notes:
          'САЗ 09-1. Консолидированный текст ЮЛ. Нужны официальный полный комплект приложений и актуализация по новым публикациям.',
      },
    },
  ),
];
