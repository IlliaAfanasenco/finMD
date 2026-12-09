# Финансовые модули

Обзор по адресу `/ru/finance` использует расчёты Dashboard. В нём доступны период, компания, регистрация, валюта и счёт. Выбор счёта ограничивает движение и остаток. Задолженность относится к компании, регистрации и валюте, поскольку коммерческий счёт может оплачиваться несколькими платежами с разных счетов. Список ближайших платежей показывает текущие открытые счета.

| Маршрут                      | Действия                                                                                                                    |
| ---------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| `/ru/transactions`           | Все операции, фильтры, поиск, сортировка, выбор строк, выгрузка CSV и перевод между счетами                                 |
| `/ru/income`, `/ru/expenses` | Денежные поступления и выплаты, создание, редактирование, копирование, отмена и экспорт выборки                             |
| `/ru/banking`                | Банковские счета, кассы, кошельки и прочие счета. Настройка открывающего остатка, история и добавление регистраций компании |
| `/ru/counterparties`         | Справочник, поиск, предупреждение о дубликатах и карточка взаимодействий                                                    |
| `/ru/invoices`               | Входящие и исходящие коммерческие счета, позиции, частичные оплаты, возвраты и документы                                    |
| `/ru/financial-categories`   | Исходные и пользовательские категории поступлений и выплат                                                                  |
| `/ru/documents`              | Метаданные демонстрационных документов и ссылки на связанные операции и счета                                               |

Для румынского и английского используйте префиксы `/ro` и `/en`. На узких экранах журнал и счета используют карточки, а формы открываются в диалогах с прокруткой.

## Рабочие сценарии

1. Создайте счёт или выберите имеющийся. Через «Новая операция» либо быстрое действие заполните дату, описание, сумму, регистрацию и счёт. Для расхода можно добавить назначение в подробностях. В этой же секции доступны документы и счёт на оплату.
2. Сохраните черновик, переведите операцию в ожидание или подтвердите её. Только подтверждённая операция участвует в остатках и денежном потоке. Изменения подтверждённой операции и отмена записываются с предыдущими и новыми значениями. Копирование создаёт отдельную запись и сбрасывает привязку к оплате.
3. Выставьте коммерческий счёт с контрагентом и позициями. Из карточки запишите один или несколько платежей. Подтверждённый возврат уменьшает оплаченную сумму. Счёт с ненулевой оплатой можно отменить после урегулирования платежей.
4. Для перевода выберите два собственных счёта. При разных валютах укажите обе суммы, курс за единицу списания и источник. На Dashboard оборот от перевода равен нулю, остатки учитывают обе стороны.
5. Для сброса выберите компанию и подтвердите сброс на финансовом обзоре. Сброс восстанавливает исходные примеры и исключает ранее добавленные финансовые записи Phase 04 для этой компании. Метаданные документов, задачи, профиль и другие компании сохраняются.

## Состояние Phase 04

До начала Phase 05 главная уже поддерживала периоды, графики, документы, задачи, события и демонстрационные статусы отчётности. Финансовые разделы использовали списки демонстрационных записей, а банковская страница была заглушкой. Phase 05 подключает показатели и ссылки главной к финансовым изменениям и удаляет прежние формы создания финансовых записей из быстрых действий. Календарь и регламентированная отчётность остаются за пределами финансового этапа.

## Переход на сервер

`useFinance` передаёт команды сервису. Демонстрационный репозиторий применяет изменение версионированным снимком в localStorage. Браузеры с Web Locks последовательно выполняют записи из вкладок одного источника. Гидратация использует отдельный пустой снимок, а интерфейс отображает загрузку до чтения браузерного состояния. Ошибка записи возвращается в форму.

При подключении сервера замените реализацию контракта репозитория и чтение снимка авторизованными запросами. Валидируйте права и принадлежность компаний, регистрации и связей на сервере. Сохранение операции, связи оплаты и аудита должно быть транзакционным с проверкой конкурентных изменений. В production-реализации храните документы в закрытом хранилище, а неизменяемый аудит ведите с подтверждённой идентичностью пользователя. Клиентская история доступна владельцу браузера для изменения и сброса.

Локальные записи предназначены для вымышленных данных. Для банковских реквизитов сохраните только маску и до четырёх конечных цифр. Модуль документов хранит название файла и тип. Коммерческие счета предназначены для внутреннего отслеживания оплат.

## Состав изменений Phase 05

Перечень восстановлен по исходному дереву проекта и журналу работы. Рабочая папка была без метаданных Git ещё при первой проверке Phase 05, поэтому сверка через Git diff недоступна.

**Добавлены**

- Домен: `src/domain/finance/model.ts`, `src/domain/finance/demo-openings.ts`.
- Общее финансовое состояние и интерфейс: `src/features/finance/finance-data.ts`, `finance-service.ts`, `form-values.ts`, `use-finance.ts` и компоненты `AuditHistory.tsx`, `FinanceFields.tsx`, `FinanceOverviewPage.tsx`, `RegistryDialog.tsx`, `finance-labels.ts` в этом модуле.
- Рабочие страницы: `src/features/transactions/components/{TransactionForm,TransactionsPage}.tsx`, `src/features/transactions/transaction-query.ts`, `src/features/transfers/transfer-form.ts`, `src/features/invoices/components/{InvoiceForm,InvoicesPage}.tsx`, `src/features/financial-accounts/components/AccountsPage.tsx`, `src/features/counterparties/components/CounterpartiesPage.tsx`, `src/features/financial-categories/components/CategoriesPage.tsx`.
- Маршруты: `src/app/[locale]/(workspace)/counterparties/[id]/page.tsx`, `src/app/[locale]/(workspace)/financial-categories/page.tsx`.
- Общие модули: `src/lib/csv.ts`, `src/components/financial/use-finance-format.ts`.
- Проверки и документация: `tests/financial-modules.test.ts`, `docs/financial-modules.md`, `docs/financial-data-model.md`, `docs/money-calculation-policy.md`, скриншоты в `docs/phase-05-screenshots/`.

**Обновлены**

- Композиция маршрутов: `layout.tsx` и страницы `banking`, `counterparties`, `expenses`, `finance`, `income`, `invoices`, `transactions` в `src/app/[locale]/(workspace)/`.
- Расчёты и общие примитивы: `src/domain/finance/{calculations,ledger,money}.ts`, `src/components/charts/FinancialChart.tsx`, `src/components/forms/Fields.tsx`, `src/components/tables/DataTable.tsx`, `src/lib/{demo-store,financial-format}.ts`, `src/config/navigation.ts`, `src/features/companies/company.service.ts`.
- Dashboard: компоненты `ActionRequiredPanel`, `CashFlowOverview`, `DashboardHeader`, `DashboardPage`, `DocumentsOverview`, `ExpenseBreakdownChart`, `FinancialPerformanceChart`, `FinancialSummaryCards`, `RecentTransactionsTable`, `ReportingOverview`, `UpcomingEvents`, а также `hooks/use-dashboard.ts`, `repositories/dashboard.mock-repository.ts`, сервисы `dashboard-csv`, `dashboard.service`, `periods`, `workspace-overview` и `types/dashboard.types.ts` в `src/features/dashboard/`.
- Оболочка и старые записи: `src/features/global-search/components/GlobalSearch.tsx`, `src/features/quick-actions/components/QuickActions.tsx`, `src/features/quick-actions/quick-action.service.ts`, `src/features/workspace-records/components/RecordsPage.tsx`, `src/features/workspace-records/{record.service,use-workspace-records}.ts`.
- `messages/{en,ro,ru}.json`, `README.md`, `docs/dashboard.md`, `package.json`, `pnpm-lock.yaml`.

Обзор финансов перенесён из `src/features/dashboard/components/FinanceOverviewPage.tsx` в модуль финансов. Форматтер из `src/features/dashboard/components/dashboard-format.ts` стал общим `use-finance-format.ts`. Прямой зависимостью приложения стал Zod 4.6.7. Playwright для локальной проверки запущен через доступный кэш с установленным Chrome.
