# Audit events and catalog search

> Retention update: the subsequent [monthly backup and restore module](backup-and-restore.md) supersedes the original retain-only backup policy below. AuditLog is now purged only through verified, per-document archival and can be restored from the management UI. Standalone range cleanup remains disabled.

## Behavior and API

Audit is now an event stream rather than a copy of every HTTP request. Successful asset reads, list polling and software rule previews are excluded. Auth attempts, authenticated mutations, denied/failed API requests, USB decisions and enforcement failures, audit inspection and CSV exports are recorded. Request IDs are server-generated and returned in `X-Request-Id`. Client forwarding headers are not trusted independently of Express's configured proxy policy.

New records include schema version, event/request IDs, timestamp, authenticated actor, action, resource, outcome, severity, source, bounded field changes and context. Failures include an HTTP status and coarse failure code. Login failures may include an explicitly unverified attempted username. Bodies, cookies, tokens, raw query strings and arbitrary response payloads are not captured. Historical payloads remain in the database but are excluded from the API presentation. Existing records are not rewritten or given fabricated change evidence.

Only `admin` and `staffAdmin` can access these endpoints; previous general read access is intentionally restricted:

- `GET /api/audit-log/list`: `view=activity|legacy|all`, literal `q`, `actor`, `action`, `resource`, `ip`, `outcome`, ISO `from/to`, `page`, `items` (max 100). Default view: new events, last seven days. Returns result, pagination and filtered outcome counts.
- `GET /api/audit-log/read/:id`: redacted event details; successful inspection itself produces an audit event.
- `GET /api/audit-log/health`: pending delivery, latest delivery time and degraded storage indicators. Polling is not audited.
- `POST /api/audit-log/export`: same query filters, CSV capped at 5,000 records, formula-safe cells; export is audited. This is a summary export, not a raw database backup.

The frontend provides outcome counters, filters, URL-backed pagination, legacy separation, a detail drawer and before/after evidence. Part, Factory, Tool Version and Software Check share a responsive search toolbar. Their list endpoints use allowlisted fields, escaped literal patterns, validated enums and bounded pagination. `isCheck=false` survives search, refresh and pagination.

## Evidence coverage

- Factory, Part, Tool Version and Software Check create/update/delete: allowlisted fields, with compare-and-set checks for update/delete to avoid attributing a concurrent change to the current actor. A conflict returns HTTP 409 and requires refresh.
- Generic Device update/delete: device management information and removal state, not full inventory.
- Administrator create/update/delete: account identity, role/access/options and enable/removal state, with compare-and-set on update/delete; no password material.
- System setting updates: keys and bulk write counts; values deliberately omitted because they may contain credentials.
- Factory map create/update: map identity, revision, areas and sampled placement changes; no raster bytes.
- Software exceptions: saved license list before/after. These existing device saves are not transactionally serialized; this limitation is included in event metadata.
- USB decisions and failed enforcement: object, decision, reason, policy state and reporting provenance. An agent report is not presented as an authenticated administrator.
- Bulk deletion: requested count, modified count and up to 30 requested IDs; not per-object before/after proof. Other operations retain action/outcome/request metadata but do not claim field-level evidence.

Arrays are limited to 30 entries with an explicit truncation marker; strings and nesting are also bounded. Do not treat a truncated event as a full inventory snapshot.

## Persistence and operations

HTTP completion hands the event to `backend/services/auditStore.js`. It serializes a bounded queue to `backend/private/audit-outbox`, flushes each temporary file, then renames it before database delivery. MongoDB delivery retries every ten seconds in batches of 100 using event-ID upserts. A unique partial index protects replay idempotence. Index creation is explicitly attempted even if autoIndex is disabled; deployment credentials must permit it. Disk capacity is capped at 10,000 pending files and the in-memory spool writer at 500 waiting events. Overflow and disk/DB errors surface through health and backend stderr. Failed delivery retains the durable file. The process must have persistent writable private storage; mount it persistently in containers and grant restrictive Windows ACLs to the service account.

This is failure-tolerant delivery, not an atomic business transaction plus audit commit: process termination between the business write/HTTP completion and durable spool write can lose an event. Disk exhaustion can also prevent spooling. Multiple processes must each have a separate persistent outbox directory configured through `AUDIT_OUTBOX_DIR`; the default path is intended for a single backend process. For stronger guarantees, move the outbox into the business transaction and deliver to an independent append-only collector. The current database and filesystem remain writable by privileged operators; this implementation does not provide WORM storage or cryptographic event-chain integrity.

Monthly audit backups now use private, uniquely named `jsonl.gz` files, backpressure-aware streaming and a count/time-range/SHA-256 manifest. Source records are retained. The old audit cleanup function incorrectly deleted DeviceHistory; it is now a no-op and is no longer called by the audit backup job. DeviceHistory's independent retention flow is unchanged. No TTL or destructive audit migration is introduced. Establish an explicit retention/archive policy and independent backup verification before enabling any future purge. SHA-256 detects file changes when checked against a trusted manifest; it is not a signature.

Health alerts should be monitored outside the web UI as well. Review permissions on historical log data and backups because old logging may have captured sensitive request bodies. No historical data was deleted by this change.

## Validation

`backend/test/auditLog.test.js` exercises noise exclusion, failed HTTP-200 operations, redaction, spoofed forwarding headers, legacy presentation, query validation, literal search and disabled rules, login attribution, durable replay/storage failure, update conflicts, role restriction, export limits, non-destructive cleanup and backup checksum/content. Tests use mocks and temporary files, not the application database. Run `npm.cmd test` in backend, scoped frontend ESLint and `npm.cmd run build:production` in frontend. Live browser/database validation is still needed before deployment.

Design reference: [OWASP Logging Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Logging_Cheat_Sheet.html), particularly event context, exclusion of credentials, access control and testing logging failures.
