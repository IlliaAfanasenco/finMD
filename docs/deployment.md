# Развёртывание

Образ собирается из `Dockerfile` (Node 24, `pnpm install --frozen-lockfile`, `pnpm build`). Сборке не нужны база и секреты.

Переменные окружения времени выполнения: `DATABASE_URL`, `AUTH_SECRET` (не короче 32 символов), `AUTH_ORIGIN` (публичный origin с `https`, без пути). Проверка до запуска: `pnpm check:env`.

Порядок релиза: резервная копия БД, `pnpm check:env`, `pnpm db:migrate:deploy`, `pnpm db:migrate:status`, запуск нового образа. Пробы: `/api/health` (жив ли процесс) и `/api/health?ready=1` (доступна ли БД, иначе 503).

Известное ограничение: отправка писем реализована только через локальный Mailpit (`MAILPIT_ORIGIN`). Для продакшена нужен реальный почтовый провайдер; до этого подтверждение e-mail и сброс пароля в облаке не работают. Подробнее об окружении Northflank: [northflank-backend-deployment.md](northflank-backend-deployment.md).
