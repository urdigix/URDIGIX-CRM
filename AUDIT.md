# URDIGIX CRM production-readiness review · 12 December 2026

**PARTIALLY WORKING. Production rollout BLOCKED.** Based on PR #1 at b88fb79, reviewed against main 4d83023. Production was backed up. No business records were edited, no live migrations ran and neither production container restarted. All write tests used synthetic records. A temporary isolated production copy was used only for restore, schema and consistency checks and was removed.

## Findings register

22 grouped findings, including PR #1 work. 14 have targeted fixes or checks verified. 8 are still open or require environment verification. Counts refer to the specific acceptance checks below. No full module has passed all release criteria.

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
|16|Data integrity edge cases|Active client and project dependencies now block archives with 409. Restored data checks found no outstanding balance discrepancies, unlinked completed payments or missing transaction IDs. Broader tax, discount, refund, pending and concurrent edit cases still need testing.|PARTIALLY WORKING|
|17|Password email transport|Disabled at owner request. The implementation has been tested with a mail substitute. Real delivery and provider configuration are deferred.|NOT TESTED|
|18|Production schema and staging persistence|Restored the logical backup in isolation. Combined row fingerprints agreed. Prisma reported no pending migrations or differences. Confirmed writable upload storage, live mounts and policies. Staging restart and replacement retained the test document and payments.|PASS|
|19|Production backups|Enabled daily local logical dumps in Coolify with rotation across seven weekdays. First manual run and isolated recovery passed. Checksums verified for a separate same-host database and upload archive. No private off-site destination connected. An unattended scheduled run and recurring upload backup remain unverified.|PARTIALLY WORKING|
|20|Coolify and network routing|Both HTTPS health checks returned 200 with valid certificates. Both application containers reported healthy. Earlier warning text was absent from visible dashboard checks. The separate real-time service is intentionally scaled to zero in the installed configuration. No shared infrastructure changes. Verify renewal and wider API routing before expanding access.|PARTIALLY WORKING|
|21|End-to-end acceptance|Compiled React tests passed search and status filtering across a 12-client batch with pages of 10 and 2. Narrow-screen layout adjusted. Real browser layout, complete permission matrix, remaining filter and validation cases and desktop/mobile visual acceptance are still open.|PARTIALLY WORKING|
|22|Startup and rollout|Prevented startup seed replay. Fresh installs require explicit admin bootstrap. Docker build and synthetic redeployment passed. Production merge, deployment and post-release checks await approval.|BLOCKED|

## Test matrix

C R U A mean create, read, update and soft archive. Results are bounded to the cases listed. All modules are PARTIALLY WORKING pending complete browser, permission and operational verification. Operations not listed are NOT TESTED. No destructive deletion of genuine data was attempted.

| Module | Verified subset | Remaining examples |
|---|---|---|
|Authentication|Login, logout, refresh rotation, stale token rejection, synthetic reset|Timed expiry, deferred real mail and concurrent devices|
|Dashboard|Client count vs database|Financial totals and charts|
|Clients|C R U A, search, filter, pagination, dependency check and re-login|Additional page boundaries and mobile layout|
|Projects|C R U A, search and re-login|Cross-client reassignment and pagination|
|Tasks|C R U A and re-login|Assignment, board movement and filters|
|Invoices|C R, due date U, cancellation, PDF header, search and re-login|Line editing, taxes, historical PDFs|
|Payments|C R, matching invoice U, race, search and re-login|Refunds, pending settlement, mixed currencies|
|Employees|C R U A, search and re-login|Linked account lifecycle, salary permissions|
|Calendar|C R U A and re-login|Timezone and attendee permissions|
|Documents|C R revision A, byte comparison|Browser upload, older version retrieval and malware scanning|
|Activities|R and automatic C for tested mutations|Coverage for every action and pagination|
|Reports|Three summary file formats read back|Browser downloads, reconciliation and exports by role|
|Notifications|Seeded notification R and mark-read U|End-to-end delivery and bulk read UI|
|Company Settings|Form save and reload, API read after login|Concurrent edits, mobile layout|
|User Roles and Permissions|R, permission grant and revoke, live 403|UI user-role assignment and full permission matrix|

## Reproduction and evidence

Node 24.24.0, Prisma 6.19.3, isolated PostgreSQL 16.16. Both npm builds passed. Vite emitted a chunk size warning. Docker verification used pinned application commit 9f4aa58de7419d1706adc0f5e4e4768bdcfe8821.

- Applied 20261211000000_initial to an empty cluster. No new migration warranted by the clean schema comparison. Repeated migrate deploy reported no pending migrations. Prisma migrate diff reported no difference on original and restored databases. The public catalog contained 23 application tables plus migration history, 35 foreign keys, 24 primary keys and 114 indexes including migration history. Migration SQL defines 15 unique indexes. This establishes schema parity, not completeness of every business rule.
- Stopped the disposable database, made a physical archive, extracted to another directory, then started that copy separately. SHA-256 over application table names and ordered JSON rows matched on both sides at 96ef2a41c13aa3a8b8de48d078be0cf5e0467226abf1210f830594a17256d739. Both had 10 payment rows at snapshot time. Later synthetic runs added records. This was a database-only cold restore, independent of the proposed scheduled dump process.
- On an empty disposable database only, point DATABASE_URL at postgresql://audit@127.0.0.1:54818/postgres. Never tunnel this port to a real database. Tests intentionally create persistent synthetic records, modify settings and use temporary upload directories. Install locked packages in both folders, generate the backend Prisma client, run migrations and build both projects. Provide jsdom 31.2.0 in the test environment. Run from backend with node tests/staging.cjs and node --experimental-vm-modules tests/forms.cjs. The latter executes the compiled Vite bundle and uses real HTTP requests to the isolated Express API. It remounts jsdom with persisted auth state, checks rendered text, logs out, checks the database session, signs back in, and repeats for seven forms. It is not a browser refresh or mobile test.
- The initial payment form remount check failed because the test expected the row on the visible page. Searching by the unique invoice number located it, and reruns passed. Pagination itself remains unverified.
- Compose YAML and backup shell syntax checked. The existing database health check uses pg_isready. The repository declares crm_database and crm_uploads with restart unless-stopped for the database and application. Live mounts at /var/lib/postgresql/data and /app/uploads confirmed with Docker inspect. No external database added.

### Additional release checks

| Check | Outcome | Evidence |
|---|---|---|
| Production backup recovery | PASS | PostgreSQL custom dump parsed successfully, restored into a separate PostgreSQL 16 instance using a private Unix socket. Compared ordered row aggregates across 24 public tables. Both combined SHA-256 values matched. |
| Migration compatibility | PASS | Initial migration checksum matched source. Restored catalog showed 35 foreign keys and 114 indexes. On a separately restored disposable database Prisma migrate deploy applied nothing and migrate diff returned exit code 0. |
| Live runtime | PASS | Confirmed both named volume destinations and unless-stopped policies. Both containers reported healthy and zero restarts after staging cleanup. |
| Staging Docker replacement | PASS | Built the pinned commit, launched a network-isolated database and app using new volumes and ran 12 test groups. A synthetic text upload retained its ID and exact bytes after restarting the app and after removing and recreating both containers. Both payment rows and one PAID invoice remained. Temporary containers, test volumes and restored copies removed. |
| Off-site recovery | BLOCKED | No configured storage destination available. Local copies do not protect against loss of the host. |
| Production release | BLOCKED | Main and production unchanged. The existing live backup is a point-in-time snapshot. Refresh immediately before an approved release. |

### Final staging test output

```text
PASS session rotation and previous refresh/access rejection
PASS role grants and revocation
PASS login/logout and profile readback
PASS archive blocked while client and project have active children
PASS client project task CRUD, activities, notification read and dashboard count
PASS client, invoice, PDF, cancellation, duplicate and concurrent payments
PASS employees CRUD, archive and activity rows
PASS calendar CRUD, archive and activity rows
PASS recovery, session invalidation and single use code
PASS private calendar and notification isolation
PASS 11 permission checks after revocation
PASS document v1/v2, invalid PDF, byte comparison, archive and revoked role
PASS form, API, DB and remount clients
PASS form, API, DB and remount projects
PASS form, API, DB and remount tasks
PASS form, API, DB and remount invoices
PASS form, API, DB and remount payments
PASS form, API, DB and remount employees
PASS form, API, DB and remount calendar
PASS 12 synthetic clients, search, pages 10/2, status filter and database match
PASS settings form readback
```

## Release and rollback

1. Resolve open acceptance items. Confirm production commit, actual mount names, PostgreSQL version, SMTP, routing and free disk. The separate Compose scheduled-backup profile is disabled. Leave it disabled while the Coolify daily job is active to avoid duplicate local dumps. Configure retention, monitoring and encrypted off-host storage for both the database and uploads.
2. Before any live changes, pause writes in a maintenance window. Capture the exact image digest and configuration, a consistent custom database dump and matching upload archive. Encrypt and copy off-host. Verify checksums and restore into a separate isolated environment. Compare row counts and document checksums. Never use reset, drop or db push on production.
3. Build the immutable candidate and test it on a sanitized copy. Exercise all modules, negative permissions, mobile layouts, restarts and redeployment. Confirm the initial migration is already tracked on any populated database. Do not apply it blindly.
4. Obtain explicit approval for merge and deployment. Keep existing volume names. Plan for all sessions to require login again. Do not rerun the seed against populated data. Run non-mutating health checks after release and repeat write tests on staging.
5. On failure, stop writes, preserve post-cutover changes, route back to the recorded image with the same compatible volumes and recheck health and balances. If data recovery is needed, restore into separate volumes, reconcile newer transactions and verify files before an approved switchover. Never overwrite the only production copy.

## Changed files relative to PR #1

- AUDIT.md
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
- frontend/src/components/common/DataTable.tsx
- frontend/src/components/common/PageHeader.tsx
- frontend/src/components/layout/DashboardLayout.tsx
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
