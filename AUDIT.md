# URDIGIX CRM production-readiness review · 12 December 2026

**PARTIALLY WORKING. Production rollout BLOCKED.** Based on PR #1 at b88fb79, reviewed against main 4d83023. No live database writes, backup, merge, restart, migration, or deployment. Synthetic staging only. No production customer data used.

## Findings register

22 grouped findings, including PR #1 work. 13 have a targeted fix verified locally. 9 are still open or require environment verification. Counts refer to the specific acceptance checks below. No full module has passed all release criteria.

| ID | Before | Result and evidence | Status |
|---|---|---|---|
|01|Company save did not persist on main|PR #1 upsert. Settings form saved eight fields and reloaded the synthetic company name. API test compared full JSON after login.|PASS|
|02|Client writes lacked a consistent audit trail|Create, update, archive each emitted a log under the same transaction. Three events found after CRUD.|PASS|
|03|Project and task mutations lacked consistent audit rows and form date handling|Date-only inputs accepted. Both records created, changed and archived with three events each.|PASS|
|04|Payments could be replayed or exceed the outstanding balance|Required transaction reference, existing unique index, conditional invoice update and atomic log. Negative amount returned 400. Duplicate and excess returned 409. Concurrent final payments produced one 201 and one 409. Invoice moved from 40 partial to 100 paid, exactly two payment rows.|PASS|
|05|No due date edit or safe cancellation|Database date changed, unpaid invoice became CANCELLED, partially paid cancellation returned 409.|PASS|
|06|No employee edit or archive|Edited a synthetic first name via API, verified row and list, then verified deletedAt and absence from list. UI edits department and designation only.|PASS|
|07|Calendar edits and removal missing|Creator edited and archived an event with three activity rows. List excluded archive.|PASS|
|08|File upload or download missing, no usable revision flow|Two text versions stored, two metadata rows counted. Downloaded bytes matched each revision. Invalid PDF rejected with 400. Archived file returned 404.|PASS|
|09|Logout left a reusable session|Stored refresh digest cleared on logout. Previous access token received 401 after login. New login replaces the previous session, including other devices.|PASS|
|10|Password recovery missing|Local mail substitute captured the code. Change succeeded, token cleared, replay rejected, old session invalidated and new login worked. Real SMTP tracked separately.|PASS|
|11|Permission changes missing or delayed|Granted and revoked one viewer permission with database counts 1 and 0. Removing the test user's role caused a 403 on employee access with the same session.|PASS|
|12|CSV and Excel actions displayed a toast only, no report PDF|Generated all three summary files locally. Python csv, openpyxl and pdftotext recovered 123.45 and 3 for the synthetic completed payments and planning count.|PASS|
|13|Invoice PDF button simulated a download|Connected the button to the API. Staging API produced a PDF header. Browser save dialog and document layout unverified.|PASS|
|14|Incomplete validation, privacy and logging|Added input schemas, filtered employee responses, session checks, error redaction and transactional logs. Need field-level review, object visibility, auth and notification audit coverage, stricter upload inspection and all negative permission tests.|PARTIALLY WORKING|
|15|Dashboard, assistant, notifications and unsupported metrics|Removed canned chat numbers and added live counts, charts and notification actions. Only dashboard client total and notification read timestamp checked against DB. Other summaries, currencies, UI controls and role combinations still need testing.|PARTIALLY WORKING|
|16|Data integrity edge cases|Tested current form payloads. Broader invoice tax/discount payloads, reconciliation of historic balances, pending payments, cross-project links, parent archives, simultaneous edits, and older document version access still require review. Only current version downloads are exposed.|PARTIALLY WORKING|
|17|Password email transport|SMTP settings are wired through Compose. Domain delivery, rate limiting behind the proxy and TLS negotiation need staging mail configuration.|NOT TESTED|
|18|Production schema and persistence|No production copy tested. Live volume attachments, original documents, Docker restart, rollback and redeploy survival unverified.|BLOCKED|
|19|Production backups|Opt-in scheduled-backup profile prepared for daily custom PostgreSQL dump and upload archive. Disabled until capacity, off-host encrypted copies, retention and monitoring are configured. No live backup was taken.|BLOCKED|
|20|Coolify and network routing|Panel indicated Running and Healthy on main, but reported real-time service connectivity trouble. HTTPS frontend rendered and GET /api/health returned success true. Proxy rules name only specific api paths. Confirm all intended routes, certificate renewal, actual container policies and proxy behavior.|PARTIALLY WORKING|
|21|End-to-end acceptance|jsdom exercises React, not a physical browser. Real desktop/mobile layout, filter and pagination boundaries, every validation branch, full editing screens and end-to-end role matrix remain untested. No separate pre-existing unit test suite ran.|NOT TESTED|
|22|Startup and rollout|Removed unconditional startup seeding so restarts cannot silently reinstate revoked default permissions. Fresh databases need deliberate initial admin bootstrap. Docker build, production cutover and post-deployment verification pending.|BLOCKED|

## Test matrix

C R U A mean create, read, update and soft archive. Results are bounded to the cases listed. All modules are PARTIALLY WORKING pending complete browser, permission and operational verification. Operations not listed are NOT TESTED. No destructive deletion of genuine data was attempted.

| Module | Verified subset | Remaining examples |
|---|---|---|
|Authentication|Login, logout, stale token rejection, synthetic reset|Real mail, timed expiry, refresh rotation and concurrent devices|
|Dashboard|Client count vs database|Financial totals and charts|
|Clients|C R U A, search and re-login|Filter, pagination and dependent records|
|Projects|C R U A, search and re-login|Cross-client reassignment and pagination|
|Tasks|C R U A and re-login|Assignment, board movement and filters|
|Invoices|C R, due date U, cancellation, PDF header, search and re-login|Line editing, taxes, historical PDFs|
|Payments|C R, matching invoice U, race, search and re-login|Refunds, pending settlement, mixed currencies|
|Employees|C R U A, search and re-login|Linked account lifecycle, salary permissions|
|Calendar|C R U A and re-login|Timezone and attendee permissions|
|Documents|C R revision A, byte comparison|Browser upload, storage after redeploy and malware scanning|
|Activities|R and automatic C for tested mutations|Coverage for every action and pagination|
|Reports|Three summary file formats read back|Browser downloads, reconciliation and exports by role|
|Notifications|Seeded notification R and mark-read U|End-to-end delivery and bulk read UI|
|Company Settings|Form save and reload, API read after login|Concurrent edits, mobile layout|
|User Roles and Permissions|R, permission grant and revoke, live 403|UI user-role assignment and full permission matrix|

## Reproduction and evidence

Node 24.24.0, Prisma 6.19.3, isolated PostgreSQL 16.16. Both npm builds passed. Vite emitted a chunk size warning. No Docker engine was used. Source tree before this report was 136b75f9df7d4f35c9a898f167799f0a07d4837c.

- Applied 20261211000000_initial to an empty cluster. No new migration warranted by the clean schema comparison. Repeated migrate deploy reported no pending migrations. Prisma migrate diff reported no difference on original and restored databases. The public catalog contained 23 application tables plus migration history, 35 foreign keys, 24 primary keys and 114 indexes including migration history. Migration SQL defines 15 unique indexes. This establishes schema parity, not completeness of every business rule.
- Stopped the disposable database, made a physical archive, extracted to another directory, then started that copy separately. SHA-256 over application table names and ordered JSON rows matched on both sides at 96ef2a41c13aa3a8b8de48d078be0cf5e0467226abf1210f830594a17256d739. Both had 10 payment rows at snapshot time. Later synthetic runs added records. This was a database-only cold restore, independent of the proposed scheduled dump process.
- On an empty disposable database only, point DATABASE_URL at postgresql://audit@127.0.0.1:54818/postgres. Never tunnel this port to a real database. Tests intentionally create persistent synthetic records, modify settings and use temporary upload directories. Install locked packages in both folders, generate the backend Prisma client, run migrations and build both projects. Provide jsdom 31.2.0 in the test environment. Run from backend with node tests/staging.cjs and node --experimental-vm-modules tests/forms.cjs. The latter executes the compiled Vite bundle and uses real HTTP requests to the isolated Express API. It remounts jsdom with persisted auth state, checks rendered text, logs out, checks the database session, signs back in, and repeats for seven forms. It is not a browser refresh or mobile test.
- The initial payment form remount check failed because the test expected the row on the visible page. Searching by the unique invoice number located it, and reruns passed. Pagination itself remains unverified.
- Compose YAML and backup shell syntax checked. The existing database health check uses pg_isready. The repository declares crm_database and crm_uploads with restart unless-stopped for the database and application. No proof of the live mounts was obtained. No external database added.

### Final staging test output

```text
PASS role grants and revocation
PASS login/logout and profile readback
PASS client project task CRUD, activities, notification read and dashboard count
PASS client, invoice, PDF, cancellation, duplicate and concurrent payments
PASS employees CRUD, archive and activity rows
PASS calendar CRUD, archive and activity rows
PASS recovery, session invalidation and single use code
PASS document v1/v2, invalid PDF, byte comparison, archive and revoked role
PASS form, API, DB and remount clients
PASS form, API, DB and remount projects
PASS form, API, DB and remount tasks
PASS form, API, DB and remount invoices
PASS form, API, DB and remount payments
PASS form, API, DB and remount employees
PASS form, API, DB and remount calendar
PASS settings form readback
```

## Release and rollback

1. Resolve open acceptance items. Confirm production commit, actual mount names, PostgreSQL version, SMTP, routing and free disk. Review backup retention and restore monitoring before enabling the scheduled-backup profile. It writes locally every 24 hours without automatic deletion and does not protect against VPS loss.
2. Before any live changes, pause writes in a maintenance window. Capture the exact image digest and configuration, a consistent custom database dump and matching upload archive. Encrypt and copy off-host. Verify checksums and restore into a separate isolated environment. Compare row counts and document checksums. Never use reset, drop or db push on production.
3. Build the immutable candidate and test it on a sanitized copy. Exercise all modules, negative permissions, mobile layouts, restarts and redeployment. Confirm the initial migration is already tracked on any populated database. Do not apply it blindly.
4. Obtain explicit approval for merge and deployment. Keep existing volume names. Plan for all sessions to require login again. Do not rerun the seed against populated data. Run non-mutating health checks after release and repeat write tests on staging.
5. On failure, stop writes, preserve post-cutover changes, route back to the recorded image with the same compatible volumes and recheck health and balances. If data recovery is needed, restore into separate volumes, reconcile newer transactions and verify files before an approved switchover. Never overwrite the only production copy.

## Changed files relative to PR #1

- Dockerfile
- backend/src/middleware/auth.ts
- backend/src/middleware/errorHandler.ts
- backend/src/middleware/upload.ts
- backend/src/routes/api.ts
- backend/src/routes/security.ts
- backend/src/utils/email.ts
- backend/src/utils/token.ts
- backend/tests/forms.cjs
- backend/tests/staging.cjs
- compose.production.yaml
- frontend/package-lock.json
- frontend/package.json
- frontend/src/App.tsx
- frontend/src/components/layout/Sidebar.tsx
- frontend/src/components/layout/TopBar.tsx
- frontend/src/features/ai/AIChatWidget.tsx
- frontend/src/features/auth/LoginPage.tsx
- frontend/src/features/calendar/CalendarPage.tsx
- frontend/src/features/dashboard/DashboardPage.tsx
- frontend/src/features/documents/DocumentsPage.tsx
- frontend/src/features/employees/EmployeesPage.tsx
- frontend/src/features/invoices/InvoicesPage.tsx
- frontend/src/features/reports/ReportsPage.tsx
- frontend/src/features/reports/export.ts
- frontend/src/features/settings/Access.tsx
- frontend/src/features/settings/SettingsPage.tsx
- frontend/src/services/dataService.ts
- frontend/src/types/index.ts
- AUDIT.md
