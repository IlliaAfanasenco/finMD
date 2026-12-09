# Roadmap

1. Project Foundation: scaffold, baseline UI, i18n and tooling. Implemented.
2. Design System: light/dark tokens, reusable controls, dialogs, tables, financial components and a localized playground. Implemented. See [Design System](design-system.md).
3. Application Shell: company context, responsive navigation, notifications, search, quick actions and a demo profile. Implemented. See [Application Shell](application-shell.md).
4. Dashboard: demo summaries, charts, activity and tasks.
5. Financial modules: transactions, counterparties, invoices, bank operations.
6. Documents: uploads (mock), metadata, preview, OCR review UI.
7. Taxes / reporting / calendar: demo workflows, no invented rules.
8. User roles: entrepreneur, accountant, platform admin; inspector concept only if authorized.
9. Frontend testing: real device and Playwright coverage.
10. Backend: PostgreSQL, Prisma, auth, tenant isolation, storage, audit, backups.
11. Accounting / tax / reporting engines: exact amounts and versioned jurisdiction rules, validated by domain experts.
12. AI/OCR and government integrations: subject to feasibility, legal review and authorization; pilot program.

## Deferred decisions

Authentication provider, database/storage hosting and region, official report formats, jurisdiction-specific rules, supported currencies, retention policies and government APIs. Confirm with domain experts before implementation.
