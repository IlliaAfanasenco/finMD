# Модель бухгалтерского учёта

Домен расположен в `src/domain/accounting`. В `src/features/accounting` находятся адаптер браузерного репозитория и компоненты страниц. Маршруты Next.js задают страницы, а источниками финансовых операций, счетов, платежей и документов остаются существующие модули.

```mermaid
erDiagram
  COMPANY ||--o{ COMPANY_REGISTRATION : has
  COMPANY_REGISTRATION ||--o{ ACCOUNTING_PERIOD : scopes
  CHART_OF_ACCOUNTS ||--|{ CHART_VERSION : versions
  CHART_VERSION ||--|{ ACCOUNTING_ACCOUNT : contains
  ACCOUNTING_ACCOUNT o|--o{ ACCOUNTING_ACCOUNT : groups
  CHART_VERSION ||--o{ ACCOUNTING_PERIOD : pinned_to
  ACCOUNTING_PERIOD ||--o{ JOURNAL_ENTRY : contains
  JOURNAL_ENTRY ||--|{ JOURNAL_ENTRY_LINE : has
  ACCOUNTING_ACCOUNT ||--o{ JOURNAL_ENTRY_LINE : referenced_by
  FINANCIAL_TRANSACTION o|--o{ JOURNAL_ENTRY : source_for
  BUSINESS_DOCUMENT }o--o{ JOURNAL_ENTRY : supports
  JOURNAL_ENTRY o|--o{ JOURNAL_ENTRY : relates_to
  ACCOUNTING_PERIOD ||--|| CLOSING_CHECKLIST : tracks
  ACCOUNTING_PERIOD ||--o{ ACCOUNTING_AUDIT_EVENT : records
  ACCOUNTING_PERIOD ||--o{ RECONCILIATION : scopes
  FINANCIAL_TRANSACTION ||--o{ RECONCILIATION : matched_by
  JOURNAL_ENTRY o|--o{ RECONCILIATION : matched_by
  INVOICE o|--o{ RECONCILIATION : evidenced_by
  BUSINESS_DOCUMENT ||--o{ FIXED_ASSET : supports
  JOURNAL_ENTRY }o--o{ FIXED_ASSET : relates_to
```

Контекст записи включает компанию, регистрацию, юрисдикцию и учётную валюту. Проводка закрепляет период, версию плана, дату операции и дату записи. Связи с финансовой операцией и документом хранятся по идентификаторам. Аудит содержит прежнее и новое состояние, автора, действие, время и при необходимости причину. Начальные остатки представлены специальными составными записями журнала. Это даёт единый контроль баланса и единый аудит.

Денежные поля хранятся десятичными строками. Расчёты выполняются в целых минимальных единицах (`bigint`). Строка с конвертацией хранит исходную сумму и валюту, учётную сумму, вручную указанный курс и источник. Проверка сверяет результат умножения с учётной суммой по демонстрационному округлению из `domain/finance/money.ts`.

Главная книга, оборотно-сальдовая ведомость и отчёты вычисляются из подтверждённых проводок. Остатки предыдущих периодов переносятся один раз. Ввод и корректировка начальных остатков идут в начальное сальдо. Родительские строки ведомости показывают подытоги, общий итог складывается только из проводочных счетов. Финансовый результат использует обороты по счетам доходов и расходов. Учебный баланс включает накопленный результат в капитал.

Браузерный репозиторий проверяет схему данных и сериализует изменения с Web Locks при наличии API. Финансовые и документальные записи читаются из отдельных хранилищ. При переносе на сервер потребуется единая транзакционная проверка источников, разграничение компаний и регистраций, серверный аудит и права на оригиналы документов.
