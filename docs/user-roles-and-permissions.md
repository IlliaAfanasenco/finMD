# Phase 09. Пользователи, роли и рабочие пространства

Начните с `/ru/dashboard` или `/ru/access`. Переключатель деморолей выбирает вымышленный профиль и открывает его рабочее пространство. Смена профиля или компании сбрасывает открытые формы, поиск, диалоги и выбранные записи. Прочитанные уведомления, недавние запросы и имя профиля хранятся отдельно для каждого профиля.

| Профиль        | Рабочий контекст                                                                                             |
| -------------- | ------------------------------------------------------------------------------------------------------------ |
| Alex Morgan    | Собственник IT Studio. Также имеет явные членства собственника в Beauty Studio и Retail Company              |
| Daria Popescu  | Предприниматель Beauty Studio, MOLDOVA                                                                       |
| Victor Rusu    | Администратор Retail Company, PMR                                                                            |
| Elena Munteanu | Бухгалтер IT Studio, только PMR                                                                              |
| Mihai Luca     | Внешний бухгалтер IT Studio (MOLDOVA) и бухгалтер Beauty Studio (MOLDOVA)                                    |
| Nina Sava      | Сотрудник IT Studio, собственные задачи и документы PMR                                                      |
| Sofia Marin    | Аудитор IT Studio, PMR. Учебная бухгалтерия и отчётность за явно разрешённый период 2025 года                |
| Andrei Neagu   | Администратор платформы, реестр аккаунтов и предприятий, системные события и доступность нормативных модулей |

## Рабочие сценарии

- `/ru/users` показывает участников выбранной компании. Найдите участника через поиск, измените назначение, укажите регистрации и срок, приостановите или восстановите доступ. Удаление членства оставляет аккаунт в реестре. Перед удалением или изменением статуса требуется подтверждение. Последний действующий собственник защищён.
- Приглашение содержит адрес, роль, права, регистрации, срок доступа и сообщение. Запись об приглашении истекает через семь дней. Отозванное или истёкшее приглашение можно создать повторно. Известный профиль принимает приглашение со страницы `/ru/access`. Для нового вымышленного адреса инициатор может явно имитировать принятие и создать демопрофиль. Доставка письма в деморежиме недоступна.
- `/ru/roles` показывает роли по модулям, сравнивает две роли или роль и действующие права активного профиля. Пользовательские роли можно создать, дублировать, изменить и архивировать. Права назначаются в пределах полномочий выдающего.
- `/ru/settings` позволяет собственнику подготовить запрос на проверку передачи владения. Запрос фиксирует выбранного участника, назначение собственника в деморежиме не меняется.
- `/ru/audit-log` показывает доступную историю назначений, действий и отказов. `/ru/platform-admin` показывает только справочники и события платформы.

Все адреса поддерживают префиксы `/en`, `/ru` и `/ro`. Клиентская модель работает с учебными данными и браузерными хранилищами. Серверные требования приведены отдельно. [Требования Phase 11](backend-auth-requirements.md)

## Скриншоты

| Рабочее пространство                    | Настольный экран                                                                                                                                              | Мобильный экран                                                                        |
| --------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------- |
| Собственник                             | [Скриншот](phase-09-screenshots/owner-desktop.png)                                                                                                            |                                                                                        |
| Предприниматель                         | [Скриншот](phase-09-screenshots/entrepreneur-desktop.png)                                                                                                     |                                                                                        |
| Администратор компании                  | [Скриншот](phase-09-screenshots/company-admin-desktop.png)                                                                                                    |                                                                                        |
| Бухгалтер                               | [Скриншот](phase-09-screenshots/accountant-desktop.png)                                                                                                       |                                                                                        |
| Внешний бухгалтер                       | [Скриншот](phase-09-screenshots/external-accountant-desktop.png)                                                                                              | [390 px, RO, тёмная тема](phase-09-screenshots/external-accountant-mobile-ro-dark.png) |
| Сотрудник                               | [Скриншот](phase-09-screenshots/employee-desktop.png)                                                                                                         | [375 px, RU, светлая тема](phase-09-screenshots/employee-mobile-ru.png)                |
| Аудитор                                 | [Скриншот](phase-09-screenshots/auditor-desktop.png)                                                                                                          |                                                                                        |
| Администратор платформы                 | [Скриншот](phase-09-screenshots/platform-admin-desktop.png)                                                                                                   |                                                                                        |
| Управление пользователями, роли и аудит | [Пользователи](phase-09-screenshots/users-desktop.png) · [Роли](phase-09-screenshots/roles-desktop.png) · [Аудит](phase-09-screenshots/audit-log-desktop.png) | [Роли, 390 px, RO, тёмная тема](phase-09-screenshots/roles-mobile-ro-dark.png)         |

## Проверки

- `pnpm lint`, `pnpm typecheck`, `pnpm test` и `pnpm build --webpack` прошли. Vitest выполнил 69 тестов в 9 файлах, из них 11 относятся к Phase 09.
- Playwright в Chromium проверил 15 сценариев с участием всех восьми профилей. Проверены приглашения, архивирование роли, раздельные роли в регистрациях, доступ к оригиналам, загрузка чека на 375 px, разрешённый период аудитора, переключение клиента, изоляция при прямых переходах, поиск, уведомления и смена профиля при открытом документе в другой вкладке. Дополнительно скачан CSV собственника и проверена маркировка `DEMO — NOT FOR OFFICIAL SUBMISSION`.
- Матрица отображения охватила 288 комбинаций рабочих пространств и 36 комбинаций административных экранов. Для рабочих пространств проверены RU, RO и EN, обе темы и ширины 375, 390, 768, 1024, 1440 и 1920 px. Для административных экранов проверены все языки при 390 px в тёмной теме и 1440 px в светлой. Горизонтального переполнения, ошибок страниц и предупреждений Chromium в этих прогонах не выявлено.
- Проверка выполнена через подключённый Playwright. Отдельный Browser plugin в этом чате недоступен.

## Границы проверки

Демонстрационные записи доступны из браузерного хранилища. Журнал и полномочия требуют серверных гарантий перед использованием с реальными данными. Физические устройства, другие браузеры и развёртывание в Northflank отдельно не проверялись. Node.js 24, pnpm 10.34.9 и настройки развёртывания сохранены. Новых зависимостей нет.

## Состав изменений

<details>
<summary>Домен доступа и подключение к браузеру</summary>

**Новые**

- `src/domain/access/authorization.ts`
- `src/domain/access/management.ts`
- `src/domain/access/model.ts`
- `src/domain/access/permissions.ts`
- `src/domain/access/targets.ts`
- `src/features/access-management/access-session.ts`
- `src/features/access-management/demo-identity.ts`
- `src/features/access-management/route-access.ts`

**Изменённые**

- `src/lib/demo-store.ts`
- `src/lib/csv.ts`

</details>

<details>
<summary>Маршруты, компоненты и навигация</summary>

**Новые**

- `src/app/[locale]/(workspace)/access/page.tsx`
- `src/app/[locale]/(workspace)/audit-log/page.tsx`
- `src/app/[locale]/(workspace)/platform-admin/page.tsx`
- `src/app/[locale]/(workspace)/roles/page.tsx`
- `src/app/[locale]/(workspace)/users/page.tsx`
- `src/features/access-management/components/AccessDenied.tsx`
- `src/features/access-management/components/AccessForms.tsx`
- `src/features/access-management/components/AccessPage.tsx`
- `src/features/access-management/components/AuditLogPage.tsx`
- `src/features/access-management/components/PlatformAdminPage.tsx`
- `src/features/access-management/components/RoleSwitcher.tsx`
- `src/features/access-management/components/RoleWorkspace.tsx`
- `src/features/access-management/components/RolesPage.tsx`
- `src/features/access-management/components/SettingsPage.tsx`
- `src/features/access-management/components/UsersPage.tsx`

**Изменённые**

- `src/app/[locale]/(workspace)/dashboard/page.tsx`
- `src/app/[locale]/(workspace)/employees/page.tsx`
- `src/app/[locale]/(workspace)/settings/page.tsx`
- `src/components/layout/AppShell.tsx`
- `src/components/navigation/MobileNavigation.tsx`
- `src/components/navigation/Sidebar.tsx`
- `src/components/navigation/SidebarGroup.tsx`
- `src/components/ui/Overlays.tsx`
- `src/config/navigation.ts`

</details>

<details>
<summary>Подключение действующих модулей</summary>

**Новые**

- `src/features/finance/finance-access.ts`
- `src/features/finance/finance-store.ts`
- `src/features/user-profile/profile-store.ts`

**Изменённые**

- `src/domain/finance/model.ts`
- `src/domain/reporting/export.ts`
- `src/features/accounting/components/AccountingDashboard.tsx`
- `src/features/accounting/components/AccountingPeriodsPage.tsx`
- `src/features/accounting/components/GeneralLedgerPage.tsx`
- `src/features/accounting/components/JournalEntriesPage.tsx`
- `src/features/accounting/components/TrialBalancePage.tsx`
- `src/features/accounting/components/common.tsx`
- `src/features/accounting/use-accounting.ts`
- `src/features/companies/company-context.ts`
- `src/features/companies/components/CompaniesPage.tsx`
- `src/features/companies/components/CompanySwitcher.tsx`
- `src/features/dashboard/components/DashboardHeader.tsx`
- `src/features/documents/components/DocumentReviewPage.tsx`
- `src/features/documents/components/DocumentUploadDialog.tsx`
- `src/features/documents/components/DocumentViewer.tsx`
- `src/features/documents/components/DocumentsPage.tsx`
- `src/features/documents/document-service.ts`
- `src/features/documents/model.ts`
- `src/features/finance/components/FinanceOverviewPage.tsx`
- `src/features/finance/finance-data.ts`
- `src/features/finance/finance-service.ts`
- `src/features/finance/use-finance.ts`
- `src/features/global-search/components/GlobalSearch.tsx`
- `src/features/notifications/use-notifications.ts`
- `src/features/quick-actions/components/QuickActions.tsx`
- `src/features/reporting/components/ReportBuilderPage.tsx`
- `src/features/reporting/reporting-store.ts`
- `src/features/reporting/use-reporting.ts`
- `src/features/transactions/components/TransactionsPage.tsx`
- `src/features/user-profile/components/ProfilePage.tsx`
- `src/features/user-profile/components/UserMenu.tsx`
- `src/features/user-profile/user-preferences.ts`
- `src/features/workspace-records/record.service.ts`
- `src/features/workspace-records/use-workspace-records.ts`

</details>

<details>
<summary>Переводы</summary>

**Изменённые**

- `messages/en.json`
- `messages/ro.json`
- `messages/ru.json`

</details>

<details>
<summary>Документация, проверки и снимки</summary>

**Новые**

- `docs/access-control-architecture.md`
- `docs/accountant-workspace.md`
- `docs/audit-log-policy.md`
- `docs/backend-auth-requirements.md`
- `docs/identity-data-model.md`
- `docs/permission-matrix.md`
- `docs/phase-09-screenshots/accountant-desktop.png`
- `docs/phase-09-screenshots/audit-log-desktop.png`
- `docs/phase-09-screenshots/auditor-desktop.png`
- `docs/phase-09-screenshots/company-admin-desktop.png`
- `docs/phase-09-screenshots/employee-desktop.png`
- `docs/phase-09-screenshots/employee-mobile-ru.png`
- `docs/phase-09-screenshots/entrepreneur-desktop.png`
- `docs/phase-09-screenshots/external-accountant-desktop.png`
- `docs/phase-09-screenshots/external-accountant-mobile-ro-dark.png`
- `docs/phase-09-screenshots/owner-desktop.png`
- `docs/phase-09-screenshots/platform-admin-desktop.png`
- `docs/phase-09-screenshots/roles-desktop.png`
- `docs/phase-09-screenshots/roles-mobile-ro-dark.png`
- `docs/phase-09-screenshots/users-desktop.png`
- `docs/user-roles-and-permissions.md`
- `tests/access-management.test.ts`

**Изменённые**

- `AGENTS.md`
- `README.md`
- `docs/application-shell.md`
- `docs/roadmap.md`

</details>
