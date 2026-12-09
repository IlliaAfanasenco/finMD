# Управление документами

Реестр показывает документы выбранной компании во всех её регистрациях. Фильтр регистрации разделяет выборку. Плитки показателей переключают представление реестра, а фильтры по категориям, папкам, тегам и статусам уточняют его. Показатель «Всего документов» включает архив. Остальные статусы и счётчик документов без операций относятся к активным документам. Категории, папки и теги служат внутренней организации.

1. Откройте [Документы](http://127.0.0.1:3000/ru/documents) или выберите «Документ» в быстрых действиях. Выберите регистрацию, затем добавьте файлы перетаскиванием, через выбор файлов или через кнопку камеры. Камера доступна в браузерах, поддерживающих захват изображения через файловый элемент. Файлы в очереди можно отменять и повторять.
2. Откройте сохранённый документ. На десктопе оригинал и данные находятся рядом. На мобильном переключайтесь между «Оригиналом» и «Данными документа». Для PDF и изображений доступен локальный предпросмотр. Для остальных форматов доступны свойства и скачивание.
3. Сохраните изменения, подтвердите документ, отметьте ошибку или отправьте его на повторную проверку. Чтобы создать черновик, укажите сумму, дату и валюту, подтвердите документ, затем укажите направление и финансовый счёт. Подтверждение документа само по себе не создаёт операцию.
4. В блоке финансовых связей можно привязывать и отвязывать операции и коммерческие счета в той же регистрации. История хранит изменения связей, а каждая версия сохраняет собственный оригинал. Добавление версии возвращает документ на проверку.
5. Архив убирает документ из активного списка, главной и глобального поиска. История, версии и существующие финансовые связи сохраняются. Чтобы изменить данные или связи, сначала восстановите документ.

Главная и глобальный поиск читают тот же реестр. Центр уведомлений показывает локальные события документов, включая загрузку, проверку, изменение данных и архивирование. Быстрые действия на главной и в мобильной навигации используют общую очередь загрузки. У ссылок Phase 05, сохранённых без файла, можно открыть метаданные и прикрепить оригинал отдельной версией.

## Ручная проверка

- [Реестр](http://127.0.0.1:3000/ru/documents) и [быстрая загрузка](http://127.0.0.1:3000/ru/documents?upload=1).
- [Главная](http://127.0.0.1:3000/ru/dashboard), [уведомления](http://127.0.0.1:3000/ru/notifications) и [журнал операций](http://127.0.0.1:3000/ru/transactions).
- [Нормативная библиотека](http://127.0.0.1:3000/ru/regulatory-library) и [каталог шаблонов](http://127.0.0.1:3000/ru/regulatory-library/templates).
- [Реестр на десктопе](phase-06-screenshots/desktop-documents-en.png), [проверка PDF](phase-06-screenshots/desktop-review-en.png), [мобильный реестр](phase-06-screenshots/mobile-documents-ro-dark.png) и [мобильная проверка](phase-06-screenshots/mobile-review-ro-dark.png).

Реестр и просмотр предназначены для вымышленных документов. Подробнее об [ограничениях хранения](document-storage-policy.md).

## Результаты проверок

`pnpm lint`, `pnpm typecheck` и 41 тест `pnpm test` прошли. `pnpm build --webpack` собрал приложение. Turbopack завершился с `Operation not permitted` при открытии локального порта процесса PostCSS.

В Chromium через Playwright проверены все заявленные форматы, перетаскивание и очередь, отмена и повтор, дубликаты, предпросмотр PDF и изображений, скачивание неизменённого оригинала, версии, статусы и метаданные, связи с операциями и счетами, финансовые черновики, главная, поиск, уведомления, сохранение после перезагрузки и раздельный доступ двух компаний и регистраций. Проверены RU, RO и EN в обеих темах на ширинах 375, 768, 1280 и 1920 px. Мобильный сценарий дошёл от передачи файла через элемент камеры до черновика. Физическая камера в этой проверке не использовалась.

## Файлы Phase 06

<details>
<summary>Добавленные файлы</summary>

- `docs/document-data-model.md`
- `docs/document-management.md`
- `docs/document-processing.md`
- `docs/document-storage-policy.md`
- `docs/phase-06-screenshots/desktop-documents-en.png`
- `docs/phase-06-screenshots/desktop-review-en.png`
- `docs/phase-06-screenshots/mobile-documents-ro-dark.png`
- `docs/phase-06-screenshots/mobile-review-ro-dark.png`
- `regulatory-data/moldova/small-business.ts`
- `regulatory-data/pmr/small-business.ts`
- `src/app/[locale]/(workspace)/documents/[id]/page.tsx`
- `src/app/[locale]/(workspace)/regulatory-library/page.tsx`
- `src/app/[locale]/(workspace)/regulatory-library/templates/page.tsx`
- `src/app/regulatory-original/[id]/route.ts`
- `src/features/document-processing/demo.ts`
- `src/features/document-processing/model.ts`
- `src/features/documents/components/DocumentHistory.tsx`
- `src/features/documents/components/DocumentMetadataForm.tsx`
- `src/features/documents/components/DocumentRegistry.tsx`
- `src/features/documents/components/DocumentReviewPage.tsx`
- `src/features/documents/components/DocumentUploadDialog.tsx`
- `src/features/documents/components/DocumentViewer.tsx`
- `src/features/documents/components/DocumentsPage.tsx`
- `src/features/documents/components/LinkedTransactionsPanel.tsx`
- `src/features/documents/components/PdfPreview.tsx`
- `src/features/documents/components/document-labels.ts`
- `src/features/documents/document-service.ts`
- `src/features/documents/document-store.ts`
- `src/features/documents/files.ts`
- `src/features/documents/financial-links.ts`
- `src/features/documents/model.ts`
- `src/features/documents/query.ts`
- `src/features/documents/storage.ts`
- `src/features/regulatory-library/RegulatoryLibraryPage.tsx`
- `src/features/regulatory-library/catalog.server.ts`
- `src/features/reporting-templates/ReportingTemplateCatalog.tsx`
- `src/features/reporting-templates/catalog.ts`
- `tests/documents.test.ts`

</details>

<details>
<summary>Изменённые файлы</summary>

- `README.md`
- `docs/regulatory-data-policy.md`
- `docs/regulatory-sources.md`
- `messages/en.json`
- `messages/ro.json`
- `messages/ru.json`
- `next.config.ts`
- `package.json`
- `pnpm-lock.yaml`
- `regulatory-data/moldova/catalog.ts`
- `regulatory-data/pmr/catalog.ts`
- `src/app/[locale]/(workspace)/documents/page.tsx`
- `src/components/ui/Headers.tsx`
- `src/config/navigation.ts`
- `src/domain/finance/model.ts`
- `src/features/counterparties/components/CounterpartiesPage.tsx`
- `src/features/dashboard/components/DocumentsOverview.tsx`
- `src/features/dashboard/services/workspace-overview.ts`
- `src/features/dashboard/types/dashboard.types.ts`
- `src/features/finance/components/FinanceFields.tsx`
- `src/features/finance/finance-data.ts`
- `src/features/finance/finance-service.ts`
- `src/features/finance/use-finance.ts`
- `src/features/financial-accounts/components/AccountsPage.tsx`
- `src/features/global-search/components/GlobalSearch.tsx`
- `src/features/invoices/components/InvoiceForm.tsx`
- `src/features/invoices/components/InvoicesPage.tsx`
- `src/features/notifications/components/NotificationItem.tsx`
- `src/features/notifications/notification.service.ts`
- `src/features/notifications/use-notifications.ts`
- `src/features/quick-actions/components/QuickActions.tsx`
- `src/features/transactions/components/TransactionForm.tsx`
- `src/features/transactions/components/TransactionsPage.tsx`
- `src/features/workspace-records/record.service.ts`
- `src/proxy.ts`

</details>
