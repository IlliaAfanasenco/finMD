# Дизайн-система Business OS

Стенд доступен по адресам `/ru/design-system`, `/ro/design-system` и `/en/design-system`. Он использует существующую оболочку и переключатели языка и темы. Демонстрационные данные находятся в `src/features/design-system/demo-data.ts`.

## Токены

`src/app/globals.css` экспортирует семантические значения в Tailwind CSS 4 через `@theme inline`. Светлая и тёмная темы определяют один набор переменных.

| Назначение         | Токены                                                                          |
| ------------------ | ------------------------------------------------------------------------------- |
| Фон и поверхности  | `background`, `card`, `popover`, `muted`, `overlay`                             |
| Текст              | `foreground`, `muted-foreground`, `primary-foreground`, `secondary-foreground`  |
| Границы и фокус    | `border`, `input`, `ring`                                                       |
| Акцент и состояния | `primary`, `primary-hover`, `primary-active`, `secondary`, `--disabled-opacity` |
| Статусы            | `success`, `warning`, `error`, `info` и соответствующие токены `*-surface`      |
| Графики            | `chart-1`, `chart-2`                                                            |

Используйте `font-sans`, `text-heading` для заголовка страницы, `text-section` для заголовков разделов и `text-sm` для текста плотных интерфейсов. Для сумм и показателей используйте `tabular-nums`. Шаг отступов равен 4 px. Радиусы `rounded-sm`, `rounded-md`, `rounded-lg` и `rounded-xl` предназначены для малых элементов, полей, карточек и диалогов. `shadow-panel` применяется к плавающим панелям. Переходы используют `--motion-fast` и `--motion-medium` с учётом `prefers-reduced-motion`.

## Компоненты

| Каталог                    | Состав                                                                                                                                                                                                                                                 |
| -------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `src/components/ui`        | Button, IconButton, Badge, StatusBadge, Card, Separator, Avatar, Tooltip, Spinner, Skeleton, Progress, Alert, Tabs, Breadcrumbs, DropdownMenu, Pagination, Accordion, Dialog, AlertDialog, Drawer, Popover, Sheet, PageHeader, SectionHeader, StatCard |
| `src/components/forms`     | Input, Textarea, Select, Checkbox, RadioGroup, Switch, FormField, FieldGroup, SearchInput, DatePicker, DateRangePicker, CurrencyInput, NumberInput, FileUpload, FormError                                                                              |
| `src/components/tables`    | Table, DataTable, FilterBar. DataTable поддерживает сортировку и пагинацию через TanStack Table. Передавайте отфильтрованные строки отдельно.                                                                                                          |
| `src/components/feedback`  | EmptyState, ErrorState, LoadingState, Toast на Sonner                                                                                                                                                                                                  |
| `src/components/financial` | MoneyDisplay, CurrencyBadge, FinancialStatCard, TransactionStatus, PeriodSelector                                                                                                                                                                      |
| `src/components/charts`    | FinancialChart на Recharts с доступным текстовым представлением значений                                                                                                                                                                               |

Accordion поставляется исходником shadcn/ui. Tabs, меню, подсказки, окна и панели строятся на Radix UI. Drawer открывается снизу и управляется кнопкой закрытия и Escape. Select и DatePicker используют системные элементы управления. Способ выбора даты и системные подписи зависят от браузера. FileUpload передаёт объект `File` вызывающей форме, которая определяет правила проверки и дальнейшую обработку.

## Примеры

```tsx
// Клиентская форма с видимой меткой и связанной ошибкой.
<FormField id="reference" label={t('reference')} error={error}>
  {(field) => <Input {...field} name="reference" />}
</FormField>

// Точное исходное значение в формате десятичной строки.
<MoneyDisplay amount="-1250.50" currency="EUR" signed colored />
```

Передавайте суммы из учётного домена десятичными строками с точкой или проверяйте данные через `isDecimalAmount`. Форматтер использует `Intl.NumberFormat` и округляет только представление согласно точности валюты. Числа с плавающей точкой подходят для демонстрационных графиков. `formatDate` форматирует даты учёта в UTC, `formatPercent` принимает долю, например `0.08` для 8%. Для операций используйте `TransactionStatus`, для статусов документов — `StatusBadge` с локализованной подписью.

## Добавление компонента

1. Проверьте существующие примитивы и каталог shadcn/ui. Размещайте общие компоненты по назначению, а привязку к бизнес-процессу оставляйте в соответствующем модуле.
2. Используйте семантические токены. Обозначайте работающие и недоступные состояния, давайте кнопкам с иконками доступное имя, полям — метку, а диалогам — заголовок и описание.
3. Храните пользовательские строки в одинаковых ключах `messages/ru.json`, `messages/ro.json` и `messages/en.json`. Передавайте подписи из модуля в общие компоненты.
4. Покажите пример на стенде. Проверьте светлую и тёмную темы, узкий экран, клавиатуру, видимый фокус и состояния ошибок. Для плотных таблиц ограничивайте прокрутку контейнером.
5. Выполните `pnpm lint`, `pnpm typecheck`, `pnpm test` и `pnpm build`.
