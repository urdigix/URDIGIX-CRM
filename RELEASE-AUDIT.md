# URDIGIX CRM release audit · 13 December 2026

**Hold deployment.** Reviewed merged PR #1, the subsequent fixes through main 5593111 and the previous AUDIT.md. Only current-run results count below. Live checks were read-only. All writes used disposable local databases or the review branch. No production migrations, deployments, credential changes, restarts or test records.

## Findings

16 distinct confirmed defects grouped by cause. Critical 0, high 4, medium 9, low 3. A PASS applies to the stated check only. A verification gap alone is not counted as a confirmed defect.

|ID|Severity|Before and cause|After and evidence|
|---|---|---|---|
|1|High|FAIL Calendar rendered an agenda and inert arrows with no month model|PASS Current month, weekday grid, today, navigation, event display and reload in three engines|
|2|High|FAIL Calendar converted wall time using the browser zone. API accepted zero duration|PASS IST round trip from a New York browser, positive duration enforced. Existing records left untouched|
|3|High|FAIL Required assignee text was discarded before the task POST|PASS Linked employee user ID persisted through API and restore. End-to-end picker assignment NOT TESTED|
|4|High|FAIL INR reports summed currencies together and ranked clients by invoiced amounts instead of receipts|PASS Completed INR receipts now drive totals. Three exports matched PostgreSQL. Mixed currency fixture NOT TESTED|
|5|Medium|FAIL Dashboard literally rendered May 2024 on production and had no date controls|PASS IST current month, custom period and invalid ranges tested|
|6|Medium|FAIL Charts aggregated all dates and suppressed single-point area markers. No useful empty feedback|PASS Scoped daily project and receipt series, task counts and empty-period feedback. Point-by-point visual reconciliation NOT TESTED|
|7|Medium|FAIL Both View All buttons lacked handlers and recent projects inherited alphabetical order|PASS Both links navigated. Projects now sorted by creation date, ties within one day unresolved|
|8|Medium|FAIL Header only saved query state|PASS Debounced six-service lookup and read-only detail dialog. Synthetic QA-URD client opened by Enter and closed with Escape. Every entity and role combination NOT TESTED|
|9|Medium|FAIL Free-text foreign keys required a unique normalized name. Duplicate names could not be selected|PASS Creation through ID selectors with client-dependent projects and invoices. Duplicate-name UI fixture NOT TESTED|
|10|Medium|FAIL Shared modal handled Escape without dialog semantics, initial focus, tab containment or restoration|PASS Dialog and Escape exercised. Full keyboard and screen-reader sweep NOT TESTED|
|11|Medium|FAIL Shared input labels lacked associations. Multiple view and assistant icons lacked names|PASS Shared field labels and action names added. Playwright used accessible selectors. Full WCAG review NOT TESTED|
|12|Medium|FAIL Creation forms kept submit enabled while requests were pending|PASS Pending guards and disabled controls added to seven create flows. Rapid double-click UI test NOT TESTED|
|13|Medium|FAIL Narrow layouts overflowed during sidebar transitions, four-column tablet board layout and chart resizing|PASS Width matrix below after adjusting grid breakpoints, wrapping, transition and chart bounds|
|14|Low|FAIL Settings advertised SMTP configuration and fixed role powers despite dynamic permission grants|PASS Descriptions aligned with available panels. Unconfigured mail returned 503|
|15|Low|FAIL Lint command lacked installed ESLint and configuration|PASS Frontend ESLint now runs with TypeScript parser and core recommended checks. TypeScript covers name resolution. Unused-variable lint disabled|
|16|Low|FAIL External Inter stylesheet failed in isolated browser runs|PASS Bundled Inter Variable and removed Google Fonts dependency|

## Test ledger

Before implementation, all 12 existing staging API test groups passed. Production displayed the obsolete range. Other baseline UI failures above were established from source and the supplied reproductions, without production writes. During development, Enter closed the newly focused dialog, a picker test raced its network response and narrow layouts overflowed. Preventing Enter's default activation, waiting for data and fixing layout constraints resolved those failures. Baseline lint failed because ESLint was absent.

After changes, 14 staging API groups passed on a clean PostgreSQL 16.16 database. Two date unit tests and nine DOM groups passed. Both production builds, TypeScript and frontend lint passed. Vite warned about large chunks. Prisma warned that package.json configuration is deprecated. Backend has no dedicated lint script. No claim of full feature coverage.

|Module|PASS|Other checks|
|---|---|---|
|Dashboard|PostgreSQL client count, INR receipts and outstanding amounts, range and links|NOT TESTED exhaustive project/invoice totals and chart values|
|Clients|Create, read, update, guarded archive, form remount, search, pagination 10/2, status filter, scalar sorting|NOT TESTED all duplicate and cancel paths|
|Projects|Create by client ID, update, guarded archive, remount|NOT TESTED all filters and card actions|
|Tasks|Create, update, archive, linked assignee readback, remount|NOT TESTED drag and drop or linked assignment through UI|
|Invoices|Duplicate number conflict, invalid dates and precision, due edit, cancellation, PDF header|NOT TESTED PDF visual accuracy, automatic overdue transitions, tax and discount workflows|
|Payments|Partial, full, negative, replay, excess and concurrent final payments|NOT TESTED reversal, refunds or settlement of pending transactions|
|Employees|Create, update, archive, remount, DB account link fixture|BLOCKED normal account provisioning has no verified employee-to-user linking UI|
|Calendar|Create, edit, archive, previous and next month, reload, private visibility, IST|NOT TESTED every all-day, attendee or cancellation path|
|Documents|Folder, linked file, download, invalid PDF, two versions, byte checks, archive and restore|NOT TESTED preview, move, rename, size boundaries, storage outage|
|Activities|Actor, entity, action and creation rows for nine linked records|NOT TESTED exhaustive sensitive-field and action coverage. Feed limited to 100|
|Reports|CSV, XLSX and PDF downloads and completed INR total|NOT TESTED physical printing, every breakdown, module and date filters|
|Settings|Company save and reload, permission grants and revocation, SMTP absent|NOT TESTED theme persistence and all UI permissions|
|Login/logout|Session rotation, logout, invalidation, password reset using test mail substitute|NOT TESTED elapsed-time expiry and real mail. Keep SMTP disabled|
|Notifications|Mark read and user isolation|NOT TESTED full mark-all and failure paths|
|Global search|Client result, Enter, Escape and detail dialog|NOT TESTED all keyboard, denied-module and error scenarios|
|User profile|Authenticated identity read and password reset|NOT TESTED profile edits and avatar|

All unlisted permutations of CRUD, validation, loading, errors, permissions, sorting, pagination, filters, cancellation and persistence are **NOT TESTED**. Scalar table columns support sorting. Custom-rendered cells do not automatically sort. Search uses existing protected list APIs, limits each module to eight matches and displays record details. It downloads whole permitted lists. Load-test large datasets before rollout. Navigation is authentication-gated, not fully role-filtered. Four non-super roles each passed client read denial, grant, write denial and revocation on synthetic grants. Super Admin executed the linked workflow. This does not certify the configured production role matrix.

## Database, money and recovery

Reviewed the Prisma schema and its one initial migration. PASS Fresh migration deployment, schema diff with no differences and restored migration status. No new migration. Existing indexed references cover client to projects/invoices, project to tasks/invoices, task assignee to user, optional employee to unique user, payment to invoice, activity actor, document uploader and event creator. Project on invoice and invoice on payment remain optional in the underlying schema. Invoice number and non-null transaction reference uniqueness remain in place. No backfill, production SQL or relationship inference by name. Existing session/preferences storage remains separate from business writes.

PASS Synthetic invoice ₹100 received ₹40 then ₹60. Only one concurrent final payment succeeded. Two payments and PAID were verified directly. Another linked invoice for ₹123.45 received ₹40.10 then ₹83.35. Outstanding fell to ₹83.35 then zero. Dashboard receipts progressed from ₹140.10 to ₹223.45. The invoice increment, status, payment and log share a transaction. A separate browser fixture exported ₹120 in CSV, XLSX and PDF, matching a Prisma aggregate. These are separate datasets. PostgreSQL uses Decimal for amounts. Browser aggregation uses integer paise with JavaScript number limits. Extreme totals and tax policy remain unverified.

Reporting choice for review: inclusive IST days by creation for clients, projects and tasks, issue date for invoices, payment date for receipts. Active counts use IN_PROGRESS projects created in range. Pending uses current unpaid amounts on issued SENT, VIEWED, PARTIALLY_PAID and OVERDUE invoices. Money summaries are INR only. Recent lists and the reports page remain independent of the dashboard period. This is not a historical balance snapshot. The permissions and payment status rules were retained.

PASS Fresh linked fixture, process shutdown, cold copy of the stopped PostgreSQL 16 cluster and test uploads, extraction to another directory and isolated database startup. restore.cjs verified client, project, employee, task, invoice, two payments, event, document, nine associated creation records and restored text bytes. Test provisioning linked the employee to a user directly through Prisma. DOM tests verified refresh/remount and logout/login separately. BLOCKED exact same workflow across a separate staging deployment, container replacement and full browser reopen. No Docker service or approved remote staging target was available.

PASS Coolify showed running/healthy resources and named storage. Compose mounts PostgreSQL at /var/lib/postgresql/data and uploads at /app/uploads, with a read-only /uploads backup mount. The Dockerfile runs migrate deploy before startup and checks /api/health. Prisma uses a shared client. BLOCKED current production SQL, runtime mount-to-file checks, connection saturation and off-site recovery. The Coolify application backup screen showed no scheduled volume backups. This does not establish the status of separate database jobs. Compose has an optional scheduled-backup profile. No verifiable encrypted private S3 recovery point was found. The earlier AUDIT.md is historical. Confirm the independent database schedule, matching upload archive, retention and successful encrypted off-site recovery before release.

## Browser evidence

PASS Chromium 158, Firefox 162 and WebKit 27.2 each ran 12 routes × nine sizes, 324 page-size checks. Routes were dashboard, calendar, clients, projects, tasks, invoices, payments, employees, documents, activities, reports and settings. Sizes were 320×568, 360×800, 375×812, 390×844, 412×915, 768×1024, 1024×768, 1366×768 and 1920×1080. The check compares root, header and main scroll width with client width at each size. Search, date filtering, both dashboard links and calendar CRUD ran once per engine, not at every size. BLOCKED branded Chrome and Edge could not create their required process sockets. NOT TESTED real touch devices, virtual keyboards, every modal and picker, nested clipping, print layout and visual overlap. WebKit used test-only local HTTPS.

## Reproduction and rollback

1. Use Node 24 and an empty, disposable PostgreSQL database. Tests require the loopback audit URL enforced in the scripts. Never point the fixtures at shared data. Run npm ci in each app. In backend run npx prisma generate, npx prisma migrate deploy, npm run build and node tests/staging.cjs on a fresh database. The financial assertions assume no previous payments.
2. In frontend run npm run lint, npm run typecheck, npm run build and node --experimental-strip-types --test dates.test.mjs. Supply jsdom and Playwright through an isolated test runner with NODE_PATH. From backend run node --experimental-vm-modules tests/forms.cjs and node tests/browser.cjs. ENGINE selects firefox, webkit or chromium. TEST_TLS_DIR accepts a temporary localhost cert.pem and key.pem. EXPORT_DIR enables downloads. BROWSER_PATH selects an installed browser.
3. For a cold restore test, stop the isolated instance cleanly, copy its data and upload directories, start the extracted copy alone using the same PostgreSQL major version and loopback test URL, and run tests/restore.cjs with RESTORED_UPLOADS pointing at the extracted upload directory.
4. Before any approved release, verify a restorable paired backup, role matrix, outstanding financial policies, SMTP-off state, intended API host routing and a full staging replacement. Compose exposes specific API-host routes. The web client defaults to same-origin /api. Do not broaden routing without validating the intended topology.
5. After approval, deploy the reviewed image with existing named volumes. Check Prisma status, health, sign-in, read-only reconciliation, calendar and document download. On regression redeploy the prior known-good image against unchanged volumes. No down migration is required. Never reset or overwrite production. If data recovery is needed, restore paired backups into isolation, reconcile records and obtain explicit cutover approval.

## Changed files

- backend/src/routes/api.ts
- backend/tests/browser.cjs
- backend/tests/forms.cjs
- backend/tests/restore.cjs
- backend/tests/staging.cjs
- frontend/dates.test.mjs
- frontend/eslint.config.js
- frontend/index.html
- frontend/package-lock.json
- frontend/package.json
- frontend/src/components/charts/AreaChartWidget.tsx
- frontend/src/components/charts/BarChartWidget.tsx
- frontend/src/components/charts/DoughnutChartWidget.tsx
- frontend/src/components/common/DataTable.tsx
- frontend/src/components/layout/GlobalSearch.tsx
- frontend/src/components/layout/Sidebar.tsx
- frontend/src/components/layout/TopBar.tsx
- frontend/src/components/ui/Input.tsx
- frontend/src/components/ui/Modal.tsx
- frontend/src/components/ui/RecordPicker.tsx
- frontend/src/features/activities/ActivitiesPage.tsx
- frontend/src/features/ai/AIChatWidget.tsx
- frontend/src/features/calendar/CalendarPage.tsx
- frontend/src/features/calendar/dates.ts
- frontend/src/features/clients/ClientsPage.tsx
- frontend/src/features/dashboard/DashboardPage.tsx
- frontend/src/features/documents/DocumentsPage.tsx
- frontend/src/features/employees/EmployeesPage.tsx
- frontend/src/features/invoices/InvoicesPage.tsx
- frontend/src/features/payments/PaymentsPage.tsx
- frontend/src/features/projects/ProjectsPage.tsx
- frontend/src/features/reports/ReportsPage.tsx
- frontend/src/features/settings/SettingsPage.tsx
- frontend/src/features/tasks/TasksPage.tsx
- frontend/src/index.css
- frontend/src/main.tsx
- frontend/src/services/dataService.ts
- frontend/src/types/index.ts
- RELEASE-AUDIT.md
