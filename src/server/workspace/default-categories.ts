import type { Language } from '@/server/auth/policy';

// Ordinary starting names a person can rename or archive. They carry no tax meaning.
const names = {
  income: {
    ru: ['Продажи', 'Услуги', 'Прочие доходы'],
    ro: ['Vânzări', 'Servicii', 'Alte venituri'],
    en: ['Sales', 'Services', 'Other income'],
  },
  expense: {
    ru: ['Аренда', 'Зарплата', 'Материалы и товары', 'Транспорт', 'Связь и интернет', 'Прочее'],
    ro: ['Chirie', 'Salarii', 'Materiale și mărfuri', 'Transport', 'Comunicații', 'Altele'],
    en: ['Rent', 'Salaries', 'Materials and goods', 'Transport', 'Phone and internet', 'Other'],
  },
} as const;

export function defaultCategories(language: Language) {
  return (['income', 'expense'] as const).flatMap((direction) =>
    names[direction][language].map((name) => ({ name, direction })),
  );
}
