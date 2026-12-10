# Phase 07. Учебная бухгалтерия

Откройте `/<locale>/accounting` и выберите компанию в верхней панели, затем регистрацию, отчётный период и режим интерфейса. Режим предпринимателя показывает операции, документы, задачи и основные показатели. Режим бухгалтера открывает профессиональные регистры и рабочие формы. Оба режима используют одни записи браузера.

| Маршрут относительно `/<locale>/accounting` | Назначение                                                                   |
| ------------------------------------------- | ---------------------------------------------------------------------------- |
| `/`                                         | Очередь, черновики, документы, расхождения и последние события               |
| `/chart`                                    | Учебный план счетов, дерево, таблица и история счёта                         |
| `/journal`                                  | Очередь операций, ручные и связанные проводки, проверка, подтверждение и CSV |
| `/ledger`, `/trial-balance`                 | Движения, остатки, раскрытие и CSV                                           |
| `/periods`, `/opening-balances`, `/closing` | Ведение периодов, ввод начального сальдо и внутреннее закрытие               |
| `/reconciliation`                           | Сопоставление операции, проводки, выписки, документа, платежа и счёта        |
| `/assets`                                   | Инвентарный реестр с первичными документами и ссылками на проводки           |
| `/balance-sheet`, `/profit-and-loss`        | Учебные отчёты с переходом к счетам и проводкам                              |

Поддерживаются `ru`, `ro` и `en`, светлая и тёмная темы. Главная панель использует тот же обзор, глобальный поиск находит бухгалтерские разделы и записи выбранной компании, уведомления отражают подтверждения и смену состояния периода.

## Учебный сценарий

1. Создайте период с нужными датами и загрузите вымышленный первичный документ в разделе документов. Заполните его данные и подтвердите.
2. Создайте и проведите финансовую операцию с этим документом. В журнале бухгалтерии откройте её из очереди.
3. Выберите счета и заполните строки. Сохраните черновик, откройте его, выполните проверку, затем подтвердите. Для вклада владельца учебный пример использует дебет денежных средств и кредит собственного капитала.
4. Откройте главную книгу и ведомость, проверьте суммы и перейдите от регистра к проводке.
5. В сверке выберите финансовую операцию, проводку и подтверждающий документ. Запишите основание и сохраните подтверждение.
6. В закрытии периода выполните автоматические и ручные проверки. Переведите период на проверку, отметьте готовность и закройте.

Используйте только вымышленные файлы и суммы. Данные раздела хранятся в localStorage, документы Phase 06 — в IndexedDB. Выгрузка CSV предназначена для чтения и сверки. Все операции этапа имеют демонстрационный характер. Режим интерфейса является предпочтением отображения. Общего хранилища, серверной авторизации, официальной отчётности и государственной отправки в текущей архитектуре нет.

## Проверка Phase 07

Проверка 10 декабря 2026 года выполнена в Chromium через Playwright на `http://127.0.0.1:3107`. Данные сценария синтетические и сохранены в тестовом профиле браузера.

| Проверка                                     | Результат                                                                                                                                                                                                                                                                                                                                                                                                     |
| -------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Документ → финансовая операция → журнал      | CSV загружен и подтверждён. Финансовая операция оформлена из документа, проведена и появилась в бухгалтерской очереди. Черновик с расхождением 0,01 PRB остановлен на проверке. После исправления проводка подтверждена на 200,40 PRB по каждой стороне.                                                                                                                                                      |
| Главная книга и оборотно-сальдовая ведомость | В книге открылась исходная проводка. В ведомости совпали обороты и конечные сальдо по 200,40 PRB. Проверены выгрузка главной книги и фильтры по виду проводки и финансовой операции.                                                                                                                                                                                                                          |
| Сверка и закрытие                            | Совпадение подтверждено с первичным документом и пояснением. Готовность оставалась заблокированной до ручных проверок. Период последовательно переведён на проверку, в готовность и закрыт.                                                                                                                                                                                                                   |
| Корректировка, сторно и блокировки           | Из закрытого журнала недоступны действия записи и исправления. В открытом следующем периоде проведены корректировка на 10,15 PRB и сторно на 200,40 PRB. Повторное сторно недоступно. Ведомость и результат сверки закрытого периода сохранились. Период повторно открыт с причиной в аудите, форма черновика снова доступна. Период закрыт после повторной проверки.                                         |
| Изоляция                                     | Для двух регистраций IT Studio проверены отдельные планы, периоды и отсутствие проводок PMR в регистрации MOLDOVA. Переключение на Beauty Studio скрыло периоды IT Studio. Чужой идентификатор периода в URL не открыл закрытые данные.                                                                                                                                                                       |
| Интерфейс                                    | В сборке Webpack открыты все 12 бухгалтерских маршрутов на рабочем столе EN и мобильном экране RU. Проверены оба режима, глобальный поиск, уведомление о закрытии, раздельные разделы библиотеки, переключение раздела с мобильного селектора и 36 сочетаний языка, темы и ширины ведомости. Ширины 375, 390, 768, 1024, 1440 и 1920 px. Горизонтальная прокрутка широкой таблицы осталась внутри её области. |

Успешно выполнены `pnpm lint`, `pnpm typecheck`, `pnpm test` и `pnpm build --webpack`. Vitest выполнил 50 тестов в 7 файлах. Тесты покрывают точный баланс и валютную конвертацию, многострочные проводки, начальные остатки, регистры, сторно, корректировку, закрытие, повторное открытие, изоляцию и версии правил. Сборка Webpack используется для проверки в песочнице, где Turbopack получил запрет на открытие локального порта.

### Скриншоты

- Рабочий стол — [обзор](phase-07-screenshots/overview-desktop.png), [план счетов](phase-07-screenshots/chart-desktop.png), [журнал](phase-07-screenshots/journal-desktop.png), [главная книга](phase-07-screenshots/ledger-desktop.png), [ведомость](phase-07-screenshots/trial-balance-desktop.png), [сверка](phase-07-screenshots/reconciliation-desktop.png), [баланс](phase-07-screenshots/balance-sheet-desktop.png) и [закрытие периода](phase-07-screenshots/closing-desktop.png).
- Мобильная версия — [журнал 375 px на RU](phase-07-screenshots/journal-mobile-ru-light.png), [ведомость 375 px на RU](phase-07-screenshots/trial-balance-mobile-ru-light.png) и [ведомость 390 px на RO в тёмной теме](phase-07-screenshots/trial-balance-mobile-ro-dark.png).

### Файлы Phase 07

- Маршруты и представление — `src/app/[locale]/(workspace)/accounting/`, `src/features/accounting/navigation.ts`, `src/features/accounting/use-accounting.ts` и `src/features/accounting/components/`.
- Модель, справочники, расчёты и команды — `src/domain/accounting/{model,chart,registers,rules,sources,validation,review,service}.ts`.
- Интеграции — `src/features/dashboard/components/DashboardPage.tsx`, `src/features/global-search/`, `src/features/notifications/` и `messages/{en,ro,ru}.json`.
- Нормативные данные — `regulatory-data/{pmr,moldova}/{accounting,catalog}.ts` и [реестр источников](regulatory-sources.md#phase-07-бухгалтерские-источники).
- Проверки и документация — `tests/accounting.test.ts`, [README](../README.md), [модель и диаграмма](accounting-data-model.md), [план счетов](chart-of-accounts.md), [политика проводок](journal-entry-policy.md), [периоды](accounting-periods.md), [архитектура правил](accounting-rules-architecture.md) и эта страница.

<details>
<summary>Полный перечень файлов относительно Phase 06</summary>

Созданы

```text
docs/accounting-data-model.md
docs/accounting-interface.md
docs/accounting-periods.md
docs/accounting-rules-architecture.md
docs/chart-of-accounts.md
docs/journal-entry-policy.md
regulatory-data/moldova/accounting.ts
regulatory-data/pmr/accounting.ts
src/app/[locale]/(workspace)/accounting/[section]/page.tsx
src/domain/accounting/chart.ts
src/domain/accounting/model.ts
src/domain/accounting/registers.ts
src/domain/accounting/review.ts
src/domain/accounting/rules.ts
src/domain/accounting/service.ts
src/domain/accounting/sources.ts
src/domain/accounting/validation.ts
src/features/accounting/components/AccountingDashboard.tsx
src/features/accounting/components/AccountingPeriodsPage.tsx
src/features/accounting/components/AccountingWorkspace.tsx
src/features/accounting/components/AuditHistory.tsx
src/features/accounting/components/ChartOfAccountsPage.tsx
src/features/accounting/components/FinancialStatementsPage.tsx
src/features/accounting/components/FixedAssetsPage.tsx
src/features/accounting/components/GeneralLedgerPage.tsx
src/features/accounting/components/JournalEntriesPage.tsx
src/features/accounting/components/JournalEntryForm.tsx
src/features/accounting/components/ReconciliationPage.tsx
src/features/accounting/components/TrialBalancePage.tsx
src/features/accounting/components/common.tsx
src/features/accounting/navigation.ts
src/features/accounting/use-accounting.ts
tests/accounting.test.ts
docs/phase-07-screenshots/balance-sheet-desktop.png
docs/phase-07-screenshots/chart-desktop.png
docs/phase-07-screenshots/closing-desktop.png
docs/phase-07-screenshots/journal-desktop.png
docs/phase-07-screenshots/journal-mobile-ru-light.png
docs/phase-07-screenshots/ledger-desktop.png
docs/phase-07-screenshots/overview-desktop.png
docs/phase-07-screenshots/reconciliation-desktop.png
docs/phase-07-screenshots/trial-balance-desktop.png
docs/phase-07-screenshots/trial-balance-mobile-ro-dark.png
docs/phase-07-screenshots/trial-balance-mobile-ru-light.png
```

Изменены

```text
README.md
docs/regulatory-sources.md
messages/en.json
messages/ro.json
messages/ru.json
regulatory-data/moldova/catalog.ts
regulatory-data/pmr/catalog.ts
src/app/[locale]/(workspace)/accounting/page.tsx
src/features/dashboard/components/DashboardPage.tsx
src/features/global-search/components/GlobalSearch.tsx
src/features/global-search/search.service.ts
src/features/notifications/components/NotificationItem.tsx
src/features/notifications/notification.service.ts
src/features/notifications/use-notifications.ts
```

</details>

Зависимости и минимальная версия Node.js сохранены. Для нормативных документов ведётся отдельный [реестр вопросов и недоступных оригиналов](regulatory-sources.md#phase-07-бухгалтерские-источники). Проверка выполнена в браузере Chromium. Физические устройства, серверные права и юридическая применимость требуют отдельных проверок.
