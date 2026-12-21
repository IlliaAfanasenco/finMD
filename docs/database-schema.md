# Физическая схема PostgreSQL

## Фундамент Phase 11.1

11 прикладных таблиц и служебная `_prisma_migrations`. Первичный ключ сущности — UUID за исключением кода разрешения и связанных таблиц. Prisma генерирует UUID на стороне клиента. При прямой вставке SQL UUID задаётся явно. События используют `timestamptz`, даты деятельности — `date`.

```mermaid
erDiagram
  USER ||--o| USER_PROFILE : has
  ORGANIZATION ||--o{ COMPANY : contains
  COMPANY ||--o{ COMPANY_REGISTRATION : has
  USER ||--o{ MEMBERSHIP : holds
  COMPANY ||--o{ MEMBERSHIP : accepts
  COMPANY ||--o{ ROLE : owns
  ROLE ||--o{ ROLE_PERMISSION : includes
  PERMISSION ||--o{ ROLE_PERMISSION : grants
  MEMBERSHIP ||--o{ REGISTRATION_ACCESS : scopes
  COMPANY_REGISTRATION ||--o{ REGISTRATION_ACCESS : limits
  MEMBERSHIP ||--o{ ROLE_ASSIGNMENT : receives
  ROLE ||--o{ ROLE_ASSIGNMENT : applies
  REGISTRATION_ACCESS o|--o{ ROLE_ASSIGNMENT : limits
```

| Модель              | Физическая таблица      | Идентификатор и область                                                                         |
| ------------------- | ----------------------- | ----------------------------------------------------------------------------------------------- |
| User                | `users`                 | `id`, нормализованный уникальный email и время деактивации                                      |
| UserProfile         | `user_profiles`         | `user_id` как PK и FK, отображаемое имя                                                         |
| Organization        | `organizations`         | `id`, имя и время архивирования                                                                 |
| Company             | `companies`             | `id`, обязательный `organization_id`, имя и время архивирования                                 |
| CompanyRegistration | `company_registrations` | `id`, обязательный `company_id`, юрисдикция, базовая валюта, орган, номер, даты и архивирование |
| Membership          | `memberships`           | `id`, обязательные `company_id` и `user_id`, статус, начало и окончание участия                 |
| Role                | `roles`                 | `id`, обязательный `company_id`, локальный ключ, имя, описание и архивирование                  |
| Permission          | `permissions`           | `code` как PK, общий словарь кодов компании                                                     |
| RolePermission      | `role_permissions`      | PK `(role_id, permission_code)`, компания определяется ролью                                    |
| RegistrationAccess  | `registration_access`   | PK `(company_id, membership_id, registration_id)`, валидная область назначения                  |
| RoleAssignment      | `role_assignments`      | `id`, компания, членство, роль, опциональная регистрация, даты выдачи, срока и отзыва           |

Домен использует `pmr`/`moldova`, Prisma сохраняет `PMR`/`MOLDOVA`. При подключении репозитория адаптер явно преобразует значения. `active_from` включается, `active_until` исключается. Неизвестная граница хранится как NULL. История налоговых профилей и применимость привязаны к регистрации в [плане следующих миграций](database-architecture.md).

[Prisma Schema](../prisma/schema.prisma) · [Исходная миграция](../prisma/migrations/20261211000000_database_foundation/migration.sql) · [Ограничения и индексы](database-integrity.md)

## Расширение Phase 11.2

К 11 таблицам фундамента добавлены шесть таблиц. Существующий users получил признак подтверждения, время обновления и опциональное поле изображения адаптера. user_profiles по-прежнему владеет отображаемым именем.

| Таблица                        | Данные и инварианты                                                                                                                                                                     |
| ------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| authentication_accounts        | Credential связан с User. Уникальная пара provider_id/account_id. Для пароля SQL требует хеш и совпадение account_id с User UUID. Опциональные поля адаптера для OAuth зарезервированы. |
| authentication_sessions        | Независимые публичный UUID и уникальный SHA-256 дайджест cookie. Даты создания, активности, абсолютного истечения и отзыва. Индекс по владельцу, отзыву и сроку.                        |
| authentication_challenges      | Одна запись на пользователя и назначение verify или reset. Ключом служит дайджест одноразового секрета. Назначение, действующий пользователь и срок проверяются при погашении.          |
| user_preferences               | Одна строка на User. Язык ru/ro/en и режим Pro/Lite ограничены enum. Миграция создаёт предпочтения Pro для прежних пользователей.                                                       |
| authentication_security_events | Тип события, время, необязательный FK пользователя. Содержимое писем, IP и секреты в событие не входят.                                                                                 |
| authentication_rate_limits     | HMAC-ключ, число попыток и конец окна. Атомарный UPSERT, индекс по истечению.                                                                                                           |

Основная миграция добавляет ограничения и триггер отзыва при блокировке. Последующая аддитивная миграция дополняет модель полями Prisma-адаптера. [Миграция аутентификации](../prisma/migrations/20261213000000_authentication/migration.sql) · [Поля адаптера](../prisma/migrations/20261213001000_authentication_adapter/migration.sql)
