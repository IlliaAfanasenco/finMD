# Финансовая модель

[Проект сервера 11.4.1](financial-backend-architecture.md) выделяет открытие, локальные движения и неизменяемые проведённые события. Диаграмма ниже описывает действующий демонстрационный снимок.

## Демонстрационная модель

```mermaid
erDiagram
  COMPANY ||--o{ COMPANY_REGISTRATION : registers
  COMPANY ||--o{ FINANCIAL_ACCOUNT : owns
  COMPANY ||--o{ COUNTERPARTY : tracks
  COMPANY ||--o{ TRANSACTION_CATEGORY : defines
  COMPANY ||--o{ DOCUMENT_REFERENCE : owns
  COMPANY ||--o{ AUDIT_EVENT : scopes
  COMPANY_REGISTRATION ||--o{ FINANCIAL_TRANSACTION : attributes
  COMPANY_REGISTRATION ||--o{ INVOICE : attributes
  FINANCIAL_ACCOUNT ||--o{ FINANCIAL_TRANSACTION : source
  FINANCIAL_ACCOUNT ||--o{ INTERNAL_TRANSFER : destination
  FINANCIAL_TRANSACTION ||--o| INTERNAL_TRANSFER : contains
  FINANCIAL_TRANSACTION ||--o| PAYMENT : links
  INVOICE ||--o{ PAYMENT : receives
  INVOICE ||--|{ INVOICE_ITEM : contains
  COUNTERPARTY o|--o{ FINANCIAL_TRANSACTION : participates
  COUNTERPARTY ||--o{ INVOICE : addresses
  TRANSACTION_CATEGORY o|--o{ FINANCIAL_TRANSACTION : classifies
  DOCUMENT_REFERENCE }o--o{ FINANCIAL_TRANSACTION : supports
  DOCUMENT_REFERENCE }o--o{ INVOICE : supports
  DOCUMENT_REFERENCE }o--o{ COUNTERPARTY : supports
```

Модель и схемы Zod находятся в `src/domain/finance/model.ts`. Прикладной слой в `src/features/finance` объединяет исходные записи с сохранёнными изменениями, проверяет связи и предоставляет выборки Dashboard и обзору. Данными Phase 05 владеет один версионированный снимок. Исходные операции Phase 04 получают стабильные идентификаторы; их изменения замещают исходную запись по идентификатору и компании.

- `FinancialTransaction` хранит тип, денежное направление, статус, дату, регистрационный контекст, валюту, сумму, номер, описание и назначение, ссылку на счёт и необязательные связи. Доходы и расходы являются выборками по денежному направлению. Перевод содержит вторую сторону в той же записи под общим идентификатором.
- `FinancialAccount` хранит открывающий остаток и дату, а текущий остаток рассчитывается по журналу. Архивирование сохраняет историю.
- `Invoice` содержит коммерческие позиции, дату, срок, сторону и статус. `Payment` связывает одну денежную запись с одним коммерческим счётом. Несколько платежей могут относиться к одному счёту.
- `DocumentReference` указывает на метаданные документов Phase 04. Идентификаторы документов на операциях, счетах и контрагентах поддерживают связи «многие ко многим».
- `AuditEvent` хранит идентификатор компании и объекта, действие, автора демонстрационного профиля, время и значения до и после изменения.
- `AccountingPeriod` задаёт включительный диапазон дат. `CompanyRegistration` явно хранит юрисдикцию. Добавление второй регистрации не меняет основную валюту компании. Операции могут существовать в обеих валютах, а Dashboard открывается в основной валюте и позволяет переключить валюту. Финансовый обзор дополнительно фильтрует данные по регистрации и счёту.

Сумма, валюта и регистрация передаются явно. Категории относятся к внутренней классификации денежного движения. Первичные бухгалтерские проводки, налоговые режимы и применимые версии правил относятся к будущим модулям. Нормативные контуры PMR и MOLDOVA продолжают действовать независимо друг от друга согласно [архитектуре юрисдикций](jurisdiction-architecture.md).
