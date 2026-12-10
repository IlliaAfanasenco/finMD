# Модель идентичности и доступа

```mermaid
erDiagram
  USER ||--|| USER_PROFILE : has
  USER ||--o{ ORGANIZATION_MEMBERSHIP : holds
  ORGANIZATION ||--o{ ORGANIZATION_MEMBERSHIP : contains
  ORGANIZATION ||--o{ COMPANY : includes
  COMPANY ||--o{ COMPANY_REGISTRATION : has
  USER ||--o{ COMPANY_MEMBERSHIP : holds
  COMPANY ||--o{ COMPANY_MEMBERSHIP : contains
  COMPANY_MEMBERSHIP ||--o{ ROLE_ASSIGNMENT : grants
  ROLE ||--o{ ROLE_ASSIGNMENT : applies
  ROLE }o--o{ PERMISSION : defines
  ROLE_ASSIGNMENT ||--|| ACCESS_SCOPE : limits
  ACCESS_SCOPE }o--o| COMPANY_REGISTRATION : identifies
  COMPANY ||--o{ INVITATION : issues
  INVITATION ||--o{ ROLE_ASSIGNMENT : proposes
  USER ||--o{ ACCESS_REQUEST : submits
  USER ||--o{ AUDIT_EVENT : acts
```

`User` хранит идентификатор и статус аккаунта. `UserProfile` хранит отображаемое имя. `CompanyMembership` связывает аккаунт с действующей компанией и содержит одно или несколько назначений, включая временные. `RegistrationAccess` является вариантом `AccessScope`. Действующие модели `Company` и `CompanyRegistration` используются напрямую.

Назначение связывает роль и область. Дополнительные права расширяют назначение в допустимых пределах, а ограничение `only` сужает его. Область периода или ресурса является частью назначения по конкретной регистрации. Роли платформы и организации хранятся отдельно от назначений участников компаний. Организационная область проверяет активное членство в организации и связь компании с организацией. Для доступа к компании также требуется активное членство в самой компании.

Приглашение хранит предлагаемые назначения, дату и срок подтверждения. Срок приглашения и срок выданных полномочий независимы. Удаление членства сохраняет пользователя и историю.
