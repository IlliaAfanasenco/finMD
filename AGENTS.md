# Development rules

- Use English identifiers; PascalCase components, kebab-case directories, camelCase functions. Keep TypeScript strict; avoid any and unchecked casts.
- Route files compose features. Shared UI belongs to components/ui, domain-specific UI to features/<feature>/components. Avoid cross-feature internals and circular imports.
- Keep calculations, validation, business rules and storage out of UI components. Define explicit repository contracts and inject implementations in services.
- Use Tailwind and centralized semantic design tokens, not repeated hard-coded colors. Localize every visible string through messages/ru.json, ro.json and en.json.
- Use accessible native controls, keyboard navigation and responsive layouts. Preserve empty, loading, error and success states.
- Add only needed files and dependencies. Prefer small cohesive modules, not arbitrary line limits. Use @/ imports for cross-folder references.
- Financial amounts must be exact (decimal strings/domain decimal arithmetic), never JS floating-point arithmetic for authoritative calculations. Keep currency, company, jurisdiction, reporting period and rule version explicit. Do not mix PMR and Moldova tax rules.
- Client demo roles are not access control. Future server operations must enforce tenant and permission checks, validate inputs, audit changes and protect private documents.
- Never invent legal rules or submit real tax forms without verified requirements, review and authorization. AI/OCR suggestions must be reviewed; deterministic engines own calculations.
- Run lint, typecheck, tests and build before claiming readiness. Document unresolved checks. Commit and push only with separate authorization. Keep secrets and actual taxpayer data out of changes.

## Token Efficiency & Context Management

Apply these rules to every subsequent finMD phase. Preserve security, financial precision, architectural quality and application reliability when reducing context or work.

- Stay within the current task. Read only the files needed for it and avoid repeating project-wide scans without a concrete reason. Record unrelated findings separately.
- Limit terminal output and logs to relevant excerpts. Capture screenshots only when needed.
- Reuse existing components, services and documentation. Avoid unnecessary abstractions, files and dependencies.
- Run targeted tests during development and the full regression suite at phase acceptance. Reuse successful results while the relevant code, inputs and environment remain unchanged.
- Keep final reports concise. When pausing unfinished work, save a short handoff for the next session with the scope, decisions, changed files, completed checks, blockers and next step. Exclude secrets and private data.

## Server authentication

- Resolve personal accounts through the server account service and its verified, revocable PostgreSQL session. Keep credential hashes, cookie secrets and email challenges inside server infrastructure.
- Serialize account changes, challenge redemption and revocations on the owning user. Maintain generic public responses and exact configured origins. Use the local Mailpit adapter for synthetic accounts.
- Personal account pages and the demo workspace have independent data sources. Phase 11.3 must supply trusted memberships and resource authorization before exposing business data. See [authentication architecture](docs/authentication-architecture.md) and [authentication tests](docs/authentication-testing.md).

## Demo identity and permissions

- Use the permission resolver for module visibility and scoped business reads and operations. Check persisted mutations and exports at the operation boundary. Derive resource ownership from existing entities and verify registration and period.
- Use company and registration memberships for access and keep platform permissions independent. Profile switching is demo identity selection. Never use a workspace view or a profile label as a permission.
- See [access architecture](docs/access-control-architecture.md) and [Phase 11 requirements](docs/backend-auth-requirements.md).

## Lite and Pro experience

- Treat Lite and Pro as a personal display preference. Derive access in either mode from the same trusted identity, memberships and permission resolver. Enforce the same operation-level checks for direct requests, reads, mutations, downloads and exports.
- Use one backend, database, domain model, set of business rules and regulatory engines. Reuse existing Phase 09 workspace scenarios and existing professional screens where applicable. Keep mode-specific layout, wording and navigation in the presentation layer.
- Plan the account-level preference in personal settings. Default existing accounts to the current professional experience until they explicitly choose Lite.
- Phase 11.9 completes and accepts Lite after Phase 11.8. An early Lite slice is approved before that, limited to the presentation layer over existing shared operations: mode switching, navigation, wording and layout. This exception takes precedence over the start date in the linked plans. It does not change access, financial logic, schema or the Phase 11 order, and does not mean that 11.8 or 11.9 is complete.
- The finMD Lite Functional MVP additionally approves a server slice: the signed-in Lite screens of the main app (formerly the separate `/app` workspace, now a redirect), self-service creation of an own company, and the shared income, expense and reversal journal of Phase 11.4.3A. A signed-in person sees server data in Lite; Pro still runs on the demo workspace and says so. Keep the signed-in Lite shell free of demo stores and browser persistence of server data. Transfers, invoices and documents on the server stay in their later phases.
- On the person's explicit press, signed-in Lite may create clearly marked test records through the same commands and rules. They are generated for that purpose, not copied from the demo stores.
- Keep display mode and data source independent. The demo workspace stores its mode in the browser per demo profile, and personal accounts use the existing `UserPreferences.displayMode`. Never copy demo records or identifiers into server data, and never fall back to demo data when the server fails. Connect Lite to server data only through verified shared APIs.
- Design subsequent tax engine, AI, OCR and government integration capabilities for both modes. See the [architecture](docs/lite-pro-architecture.md), [Lite UX](docs/lite-user-experience.md) and [Phase 11 plan](docs/phase-11-implementation-plan.md).

## Regulatory data

- Treat PMR and MOLDOVA as independent regulatory jurisdictions. Resolve obligations from an explicit company registration, regime, taxpayer category, reporting period and effective rule version. A company can have registrations in both jurisdictions. Address and currency are insufficient to determine applicable law.
- Use traceable official sources for accounting, taxes, payroll, contributions, reporting, signatures and government integrations. Check publication, amendments, transitional provisions and scope with a qualified reviewer before using rules or forms for legal or financial operations.
- Preserve historical versions and source attribution. Record unknown dates and versions as unknown. Keep originals outside source code, public assets and the client bundle. Follow the [regulatory data policy](docs/regulatory-data-policy.md) and [jurisdiction architecture](docs/jurisdiction-architecture.md).
- Respect source access and reuse rules. Do not access taxpayer accounts or send user or financial data to government systems during research. Never simulate successful submission. AI answers on regulatory topics must cite applicable official sources. Only deterministic engines may perform authoritative financial calculations.

## Reporting

- Pin report snapshots to company, registration, jurisdiction, currency, reporting period and template version. Persist provenance and append a new snapshot when source values or fields change.
- Treat official catalog entries, received originals, verified applicability and supported filing formats as independent facts. Keep training templates and mappings separate from official forms. Mark internal CSV and JSON exports `DEMO — NOT FOR OFFICIAL SUBMISSION`.
- Internal validation and approval never establish a government status. A government status requires an authentic receipt for the submission and jurisdiction.

## Regression and backend handoff

- Cover affected permission and money boundaries in domain tests. Keep large synthetic fixtures in tests and run browser checks against the production build where available.
- Preserve browser data on storage errors. Verify related resources at the operation boundary before changing a linked payment or document.
- Use [Phase 10 regression coverage](docs/regression-testing.md), the [repository map](docs/backend-readiness.md) and the [Phase 11 plan](docs/phase-11-implementation-plan.md) for handoff.

## PostgreSQL and Prisma

- Follow [database integrity](docs/database-integrity.md), [multi-tenancy](docs/multi-tenancy.md) and [transactions](docs/transaction-policy.md). Keep Prisma in server infrastructure and map persisted records to domain types before exposing them.
- Use tracked Prisma migrations, including SQL constraints, and verify them on a separate local PostgreSQL database with `pnpm test:integration`. Use the development database for migration authoring and a dedicated release job for deployment.
- Keep the demo workspace independent of the database. Use [local setup](docs/local-development.md) for seed and tests. Preserve volumes and local environment files. Remote database connections, real data and deployment changes require separate authorization.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
