# Развёртывание

Образ собирается из `Dockerfile` (Node 24, `pnpm install --frozen-lockfile`, `pnpm build`). Сборке не нужны база и секреты.

Переменные окружения времени выполнения: `DATABASE_URL`, `AUTH_SECRET` (не короче 32 символов), `AUTH_ORIGIN` (публичный origin с `https`, без пути). Проверка до запуска: `pnpm check:env`.

Порядок релиза: резервная копия БД, `pnpm check:env`, `pnpm db:migrate:deploy`, `pnpm db:migrate:status`, запуск нового образа. Пробы: `/api/health` (жив ли процесс) и `/api/health?ready=1` (доступна ли БД, иначе 503).

Почта: при заданных `RESEND_API_KEY` и `MAIL_FROM` (адрес на подтверждённом у провайдера домене) письма уходят через Resend; иначе используется локальный Mailpit (`MAILPIT_ORIGIN`). Другой провайдер добавляется как ещё одна реализация `EmailService` в `src/server/auth/email.ts`. Подробнее об окружении Northflank: [northflank-backend-deployment.md](northflank-backend-deployment.md).
