# Phase 08. Налоги и отчётность

Откройте `/<locale>/taxes` и выберите компанию, регистрацию и период. Языки `ru`, `ro` и `en` используют одни данные. Режим предпринимателя показывает форму и результаты проверки, режим бухгалтера дополнительно раскрывает сопоставление у полей. Предпросмотр и история источников доступны в обоих режимах.

| Маршрут относительно `/<locale>/taxes` | Назначение                                                                                         |
| -------------------------------------- | -------------------------------------------------------------------------------------------------- |
| `/`                                    | Состояние профиля и периода, обязательства, документы и отчёты к проверке                          |
| `/profile`, `/regimes`, `/obligations` | Версии профиля, каталог режимов и пояснения к оценке применимости                                  |
| `/catalog`                             | Официальные формы и редакции с поиском, фильтрами и источниками. Доступен и по `/<locale>/reports` |
| `/calendar`                            | Месяц, год, список, фильтры, сроки по формам и внутренние напоминания                              |
| `/builder`                             | Ввод, заполнение из ведомости, проверка, предпросмотр, подтверждение и выгрузка                    |
| `/drafts`, `/review`                   | Черновики и очередь внутренней проверки                                                            |
| `/archive`, `/history`                 | Поиск, фильтрация, сравнение версий, события и ссылки на исходные данные                           |
| `/submission`                          | Официальные порталы, требования к доступу и подписи, статус интеграции                             |

## Архитектура

App Router передаёт серверные метаданные нормативного каталога. Рабочее пространство вызывает доменные команды через браузерный адаптер репозитория. Существующие операции, первичные документы, счета, журналы и ведомости служат источниками. Пользовательские профили, напоминания, черновики и снимки остаются в текущем браузере. Главная панель, глобальный поиск и уведомления используют те же записи Phase 08.

- [Модель налогового профиля](tax-data-model.md) · [Модель отчётности](reporting-data-model.md)
- [Подготовка учебного отчёта](report-builder.md) · [Сопоставление полей](report-field-mapping.md) · [Проверка](report-validation.md)
- [Политика экспорта](report-export-policy.md) · [Контракты налогового ядра](tax-engine-architecture.md)
- [Показатели сбора и официальные источники](regulatory-sources.md#phase-08-пилотная-отчётность) · [Вопросы PMR](pmr-regulatory-questions.md) · [Вопросы MOLDOVA](moldova-regulatory-questions.md)

## Границы этапа

Число применимых обязательств, официальные сроки и финансовые суммы зависят от проверенных правил. Их отсутствие показывается явно. Учебные PRB и MDL не смешиваются. Государственные операции, подписание и официальный экспорт недоступны. Подтверждение в браузере означает внутреннее действие. Необходимы отдельные проверки специалистом каждого акта, бланка, условий применения, контрольных соотношений и технических форматов.

Node.js 24, pnpm 10.34.9, конфигурация Webpack и команда запуска Northflank сохранены. Новых зависимостей нет. Развёртывание в Northflank не выполнялось.

## Проверки

| Проверка                     | Результат                                                                                |
| ---------------------------- | ---------------------------------------------------------------------------------------- |
| `pnpm lint`                  | Успешно                                                                                  |
| `pnpm typecheck`             | Успешно                                                                                  |
| `pnpm test`                  | 58 тестов в 8 файлах, включая 8 тестов Phase 08                                          |
| `pnpm build --webpack`       | Успешно, маршруты Phase 08 собраны для RU, RO и EN                                       |
| Playwright в Chrome/Chromium | Два полных браузерных сценария, 432 проверки отображения и навигация с мобильного экрана |

В браузере создана вторая учебная регистрация IT Studio. Для каждой регистрации период и проводка созданы через интерфейс бухгалтерии. Обороты 200.40 PRB и 300.50 MDL заполнены из своей ведомости. Проверены блокировка официальной формы, ошибка при пустом обязательном поле, переход к полю, новая версия, внутренняя проверка, выгрузки CSV и JSON, сравнение версий, сохранение после перезагрузки и изоляция чужой ссылки. Дополнительно проверены налоговый профиль, календарь и связанные напоминания, поиск SIMM20, главная панель, глобальный поиск, уведомления, смена режима интерфейса и переход к исходной проводке.

Матрица отображения охватила 12 разделов при ширинах 375, 390, 768, 1024, 1440 и 1920 px, в трёх языках и двух темах. Проверены заголовки, наличие содержимого, отсутствие горизонтального переполнения, ошибки страницы и предупреждения консоли Chromium. Browser plugin недоступен в этом чате, проверка выполнена обычным Playwright на Webpack-сборке через `http://127.0.0.1:3108`. Физические устройства, другие браузеры и развёртывание в Northflank отдельно не проверялись.

### Скриншоты

- [Обзор RU](phase-08-screenshots/overview-desktop.png) · [Мобильный обзор RO, тёмная тема](phase-08-screenshots/overview-mobile-ro-dark.png)
- [Конструктор](phase-08-screenshots/builder-desktop.png) · [Мобильный конструктор RU](phase-08-screenshots/builder-mobile-ru-light.png) · [Блокировка официальной формы](phase-08-screenshots/official-form-blocked-desktop.png)
- [Налоговый профиль](phase-08-screenshots/profile-desktop.png) · [Каталог MOLDOVA](phase-08-screenshots/catalog-desktop.png) · [Календарь](phase-08-screenshots/calendar-desktop.png) · [Архив MOLDOVA](phase-08-screenshots/archive-desktop.png) · [Центр отправки](phase-08-screenshots/submission-desktop.png)

## Файлы

- Маршруты — `src/app/[locale]/(workspace)/taxes/` и `src/app/[locale]/(workspace)/reports/page.tsx`.
- Доменные модели, проверка, сопоставление и команды — `src/domain/reporting/` и `src/domain/taxes/`.
- Интерфейс и адаптер репозитория — `src/features/reporting/`, `src/features/reporting-templates/`.
- Интеграции — `src/features/dashboard/`, `src/features/global-search/`, `src/features/notifications/`.
- Нормативные метаданные — `regulatory-data/{pmr,moldova}/small-business.ts`.
- Локализация — `messages/{en,ro,ru}.json`. Тесты — `tests/reporting.test.ts`.
- Сценарий, модели, политика и отчёт — `docs/`. Точка входа — `README.md`. Правила разработки и нормативные ограничения — `AGENTS.md`.

<details>
<summary>Перечень созданных и изменённых файлов</summary>

Созданы

```text
docs/moldova-regulatory-questions.md
docs/pmr-regulatory-questions.md
docs/report-builder.md
docs/report-export-policy.md
docs/report-field-mapping.md
docs/report-validation.md
docs/reporting-data-model.md
docs/tax-data-model.md
docs/tax-engine-architecture.md
docs/taxes-and-reporting.md
src/app/[locale]/(workspace)/taxes/[section]/page.tsx
src/domain/reporting/demo-template.ts
src/domain/reporting/export.ts
src/domain/reporting/model.ts
src/domain/reporting/obligations.ts
src/domain/reporting/service.ts
src/domain/reporting/validation.ts
src/domain/taxes/profile.ts
src/domain/taxes/rules.ts
src/features/reporting-templates/TemplateDetails.tsx
src/features/reporting/components/RegulatoryPages.tsx
src/features/reporting/components/ReportBuilderPage.tsx
src/features/reporting/components/ReportForm.tsx
src/features/reporting/components/ReportVersionHistory.tsx
src/features/reporting/components/ReportingArchivePage.tsx
src/features/reporting/components/ReportingCalendar.tsx
src/features/reporting/components/ReportingWorkspace.tsx
src/features/reporting/components/TaxDashboard.tsx
src/features/reporting/components/TaxProfileForm.tsx
src/features/reporting/components/common.tsx
src/features/reporting/navigation.ts
src/features/reporting/regulatory.ts
src/features/reporting/reporting-page.tsx
src/features/reporting/reporting-store.ts
src/features/reporting/use-reporting.ts
tests/reporting.test.ts
docs/phase-08-screenshots/*.png
```

Изменены

```text
AGENTS.md
README.md
docs/regulatory-data-policy.md
docs/regulatory-sources.md
messages/en.json
messages/ro.json
messages/ru.json
regulatory-data/moldova/small-business.ts
regulatory-data/pmr/small-business.ts
src/app/[locale]/(workspace)/reports/page.tsx
src/app/[locale]/(workspace)/taxes/page.tsx
src/features/dashboard/components/DashboardPage.tsx
src/features/dashboard/components/DashboardQuickActions.tsx
src/features/dashboard/components/ReportingOverview.tsx
src/features/global-search/components/GlobalSearch.tsx
src/features/global-search/search.service.ts
src/features/notifications/components/NotificationItem.tsx
src/features/notifications/notification.service.ts
src/features/notifications/use-notifications.ts
src/features/reporting-templates/ReportingTemplateCatalog.tsx
src/features/reporting-templates/catalog.ts
```

</details>
