# Roadmap

1. Project Foundation: scaffold, baseline UI, i18n and tooling. Implemented.
2. Design System: light/dark tokens, reusable controls, dialogs, tables, financial components and a localized playground. Implemented. See [Design System](design-system.md).
3. Application Shell: company context, responsive navigation, notifications, search, quick actions and a demo profile. Implemented. See [Application Shell](application-shell.md).
4. Dashboard: demo summaries, charts, activity and tasks.
5. Financial modules: transactions, counterparties, invoices, bank operations.
6. Documents: uploads (mock), metadata, preview, OCR review UI.
7. Accounting: teaching ledgers and period closing.
8. Taxes / reporting / calendar: demo workflows, with legal calculations and filing gated by verified requirements.
9. User roles and permissions: scoped demo members, invitations, access audit and role workspaces. See [Phase 09](user-roles-and-permissions.md).
10. Frontend audit and optimization. See [results and open checks](frontend-audit.md).
11. Backend: PostgreSQL, Prisma, auth, tenant isolation, storage, audit, backups. See [authorization requirements](backend-auth-requirements.md).
    - Phase 11.9 — Lite & Pro Experience. Start after Phase 11.8 is complete. Lite and Pro share the same backend, database, domain and access policy. See the [Phase 11 plan](phase-11-implementation-plan.md) and [Lite & Pro architecture](lite-pro-architecture.md).
12. AI/OCR and government integrations: subject to feasibility, legal review and authorization; pilot program.

Subsequent tax engine work and Phase 12 AI, OCR and government integrations must support Lite and Pro through shared domain services and authorization.

## Deferred decisions

Authentication provider, database/storage hosting and region, official report formats, jurisdiction-specific rules, supported currencies, retention policies and government APIs. Confirm with domain experts before implementation.
