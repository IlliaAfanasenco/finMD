# Business OS (finMD)

**finMD Lite** — рабочее приложение для предпринимателей Молдовы и Приднестровья: компании и регистрации, счета и кассы, доходы и расходы, переводы между счетами, счета на оплату с оплатами, чеки и документы, календарь сроков, выгрузка CSV. Данные хранятся на сервере (PostgreSQL), вход по подтверждённой почте. Профессиональный режим (Pro) остаётся демонстрацией на тестовых данных.

- Развёртывание и эксплуатация: [docs/deployment.md](docs/deployment.md), [docs/operations.md](docs/operations.md).
- Проверки: `pnpm typecheck`, `pnpm lint`, `pnpm test`, `pnpm test:integration` (нужна БД), браузерный сценарий `tests/browser/server-workspace.mjs` (запускается в CI).
- Продуктовые требования Lite: [docs/lite-user-experience.md](docs/lite-user-experience.md), [docs/lite-pro-architecture.md](docs/lite-pro-architecture.md).

## Запуск (macOS / Linux / Windows)

Требуются Node.js 24 LTS и pnpm 10.34.9 (версии зафиксированы в `package.json`). Установка зависимостей требует доступа к npm registry.

```bash
pnpm install --frozen-lockfile
pnpm dev
```

Откройте [Dashboard](http://localhost:3000). Корневой маршрут перенаправляет на `/ru/dashboard`.

## Стенд дизайн-системы

[Русский](http://localhost:3000/ru/design-system) · [Română](http://localhost:3000/ro/design-system) · [English](http://localhost:3000/en/design-system)

На стенде можно сменить тему и язык, проверить форму с вложениями, отфильтровать таблицу, переключить период графика и открыть диалоги и уведомления. Описание токенов, компонентов и примеры переиспользования приведены в [документации дизайн-системы](docs/design-system.md).

## Рабочее пространство

- [Главная](http://localhost:3000/ru/dashboard) показывает показатели, графики и операции за выбранный период, состояние документов, внутренней отчётности и задач. Из неё можно выгрузить CSV. [Обзор финансов](http://localhost:3000/ru/finance) показывает денежное движение, остатки и задолженность с фильтрами по датам, компании, регистрации, счёту и валюте.
- [Управление компаниями](http://localhost:3000/ru/companies) позволяет выбирать и добавлять демонстрационные компании.
- [Центр уведомлений](http://localhost:3000/ru/notifications) поддерживает фильтры и отметки о прочтении.
- Глобальный поиск открывается по Cmd+K на macOS или Ctrl+K на Windows. На мобильном поиск находится в верхней панели, быстрое добавление — в нижней.

## Архитектура

- `src/app` связывает модули через маршруты Next.js App Router. Общие layout и навигация находятся в `src/components/layout` и `src/components/navigation`.
- `src/features` содержит модули оболочки, демонстрационные записи, главную страницу и стенд. Репозитории и сервисы отделены от UI.
- `src/config/navigation.ts` определяет группы и маршруты. `src/i18n` и `messages` поддерживают RU, RO и EN через next-intl.
- `src/components` содержит общие примитивы shadcn/ui и Radix UI, формы, таблицы и финансовые компоненты. Семантические токены описаны в [дизайн-системе](docs/design-system.md).

Расчёты, периоды, экспорт и ограничения описаны в [документации дашборда](docs/dashboard.md). Контекст компании и хранение демонстрационных данных описаны в [архитектуре оболочки](docs/application-shell.md). Порядок разработки приведён в [дорожной карте](docs/roadmap.md).

## Финансовые модули

[Журнал](http://localhost:3000/ru/transactions) · [Поступления](http://localhost:3000/ru/income) · [Выплаты](http://localhost:3000/ru/expenses) · [Счета и кассы](http://localhost:3000/ru/banking) · [Коммерческие счета](http://localhost:3000/ru/invoices) · [Контрагенты](http://localhost:3000/ru/counterparties) · [Категории](http://localhost:3000/ru/financial-categories)

Порядок работы и границы деморежима описаны в [финансовых модулях](docs/financial-modules.md). Схема связей приведена в [финансовой модели](docs/financial-data-model.md), правила остатков и оплат — в [политике денежных вычислений](docs/money-calculation-policy.md).

## Документы

[Реестр](http://localhost:3000/ru/documents) · [Быстрая загрузка](http://localhost:3000/ru/documents?upload=1) · [Нормативная библиотека](http://localhost:3000/ru/regulatory-library) · [Шаблоны отчётности](http://localhost:3000/ru/regulatory-library/templates)

Документы можно загружать, проверять, версионировать и связывать с операциями и коммерческими счетами. Оригиналы и метаданные сохраняются в IndexedDB и доступны в этом браузере. Для просмотра PDF используется PDF.js. Загружайте только вымышленные файлы.

- [Работа с документами и скриншоты](docs/document-management.md)
- [Модель](docs/document-data-model.md)
- [Проверка и Mock OCR](docs/document-processing.md)
- [Хранение](docs/document-storage-policy.md)

## Учебная бухгалтерия

`/ru/accounting`, `/ro/accounting`, `/en/accounting`. Выберите компанию и регистрацию, затем создайте отчётный период. В рабочем пространстве доступны учебный план счетов, очередь финансовых операций, журнал, главная книга, оборотно-сальдовая ведомость, внутреннее закрытие, сверка, реестр основных средств и учебные финансовые отчёты.

- [Интерфейс, сценарий и результаты проверок](docs/accounting-interface.md)
- [Модель и связи](docs/accounting-data-model.md)
- [План счетов](docs/chart-of-accounts.md)
- [Политика проводок](docs/journal-entry-policy.md)
- [Отчётные периоды](docs/accounting-periods.md)
- [Архитектура правил](docs/accounting-rules-architecture.md)

## Налоги и отчётность

[Обзор](http://localhost:3000/ru/taxes) · [Подготовка](http://localhost:3000/ru/taxes/builder) · [Каталог](http://localhost:3000/ru/reports) · [Календарь](http://localhost:3000/ru/taxes/calendar) · [Архив](http://localhost:3000/ru/taxes/archive) · [Центр отправки](http://localhost:3000/ru/taxes/submission)

Учебные отчёты заполняются из проведённых записей Phase 07 по выбранной регистрации и периоду. Сохраняются версии, источники и история внутренней проверки. Подтверждённая версия доступна в демонстрационных CSV и JSON. Официальный каталог показывает доступность форм и инструкций. Юридически значимые расчёты и подготовка официальной отчётности заблокированы до проверки источников специалистом.

- [Рабочее пространство и результаты проверок](docs/taxes-and-reporting.md)
- [Учебный сценарий](docs/report-builder.md)
- [Вопросы для PMR](docs/pmr-regulatory-questions.md) · [Вопросы для MOLDOVA](docs/moldova-regulatory-questions.md)

## Пользователи и доступ · Phase 09

[Демопрофили и рабочие пространства](docs/user-roles-and-permissions.md) · [Модель](docs/identity-data-model.md) · [Матрица](docs/permission-matrix.md) · [Архитектура проверок](docs/access-control-architecture.md) · [Рабочее пространство бухгалтеров](docs/accountant-workspace.md) · [Аудит](docs/audit-log-policy.md) · [Требования Phase 11](docs/backend-auth-requirements.md)

Откройте `/ru/dashboard` для смены демопрофиля. Управление доступом находится в `/ru/users`, сравнение ролей — в `/ru/roles`, журнал — в `/ru/audit-log`, администрирование — в `/ru/platform-admin`. Все права проверяются в границах браузерной демонстрации.

## Phase 11.9. Lite & Pro Experience

finMD Lite — планируемый упрощённый интерфейс для предпринимателей. finMD Pro продолжит существующий профессиональный интерфейс с финансовой и бухгалтерской детализацией. Оба режима используют общие данные, Backend, доменные сервисы, нормативные правила, учётные записи и разрешения. Выбор режима сохраняется в личных настройках и влияет только на отображение.

Реализация Lite запланирована после завершения Phase 11.8. Последующие этапы налогового ядра, AI, OCR и государственных интеграций должны поддерживать оба режима. [Архитектура](docs/lite-pro-architecture.md) · [Сценарии Lite](docs/lite-user-experience.md) · [План Phase 11](docs/phase-11-implementation-plan.md)

## Нормативная база

Начальный каталог хранится в [regulatory-data/pmr](regulatory-data/pmr/) и [regulatory-data/moldova](regulatory-data/moldova/). Для каждого контура есть свой реестр официальных источников, редакции документов и статусы проверки. Применимость правил определяется по регистрации и периоду. Одна компания может иметь регистрации в обоих контурах.

- [Источники и отчёт о сборе](docs/regulatory-sources.md)
- [Архитектура нормативных контуров](docs/jurisdiction-architecture.md)
- [Политика проверки, хранения и использования документов](docs/regulatory-data-policy.md)

## Phase 10. Аудит и подготовка Backend

[Результаты аудита](docs/frontend-audit.md) · [Производительность](docs/performance-audit.md) · [Доступность](docs/accessibility-audit.md) · [Браузеры](docs/browser-compatibility.md) · [Безопасность](docs/security-review.md) · [Регрессии](docs/regression-testing.md).

[Карта модулей](docs/backend-readiness.md) · [Миграция](docs/database-migration-plan.md) · [План Phase 11](docs/phase-11-implementation-plan.md).

## Phase 11.1. Database Foundation

Для локальной работы с PostgreSQL выполните:

```sh
test -e .env || cp .env.example .env
docker compose up -d --wait
pnpm db:migrate:deploy
pnpm db:seed
pnpm test:integration
pnpm dev
```

Остановка базы с сохранением данных — `docker compose stop`. Для браузерной демонстрации по-прежнему достаточно команды `pnpm dev`. [Локальная конфигурация](docs/local-development.md) · [Серверная архитектура](docs/backend-architecture.md) · [Схема и ER-диаграмма](docs/database-schema.md) · [Миграции](docs/database-migrations.md) · [Резервирование](docs/backup-and-recovery.md) · [Отчёт Phase 11.1](docs/phase-11-1-report.md)

## Проверки

```bash
pnpm lint
pnpm typecheck
pnpm test
pnpm build --webpack
```

В Phase 10 Playwright проверил Chromium, Firefox и WebKit. Покрытие и ограничения перечислены в [аудите браузеров](docs/browser-compatibility.md). Production-сборка `pnpm build` использует webpack (`next build --webpack`): Turbopack запускает PostCSS в дочерних процессах, которые подключаются к нему через loopback TCP, а в изолированных средах сборки (например, Northflank) это соединение блокируется. `pnpm dev` по-прежнему использует Turbopack. `pnpm start` слушает `0.0.0.0` и порт из переменной `PORT` (по умолчанию 3000). Поведение нативной клавиатуры и безопасных зон на физическом iPhone требует отдельной проверки.

# finMD

## Phase 11.2. Личный аккаунт

[Регистрация](http://localhost:3000/ru/auth/sign-up), [вход](http://localhost:3000/ru/auth/sign-in), [настройки аккаунта](http://localhost:3000/ru/account) и [активные сессии](http://localhost:3000/ru/account/sessions) используют PostgreSQL. Локальные письма для подтверждения и восстановления принимает Mailpit. Публичный демонстрационный Dashboard запускается самостоятельно. Реальные бизнес-данные потребуют серверных полномочий Phase 11.3.

[Запуск PostgreSQL и Mailpit](docs/local-development.md#личный-аккаунт-и-тестовая-почта) · [Архитектура](docs/authentication-architecture.md) · [Проверки](docs/authentication-testing.md) · [Отчёт Phase 11.2](docs/phase-11-2-report.md)
