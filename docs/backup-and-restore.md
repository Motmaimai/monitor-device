# Monthly backup and restore

## Management interface

Open **Backup & restore** at `/backups`, or **Settings → Cron Settings**. Both use the same management workspace. Only verified `admin` and `staffAdmin` sessions can list archives, change schedules, start an archive, import legacy files or restore documents. Operations run in the backend and continue when the browser closes. The UI polls active operations and shows archive count, compressed size, verification status, deleted document count, failures and the latest restore result.

Default schedules are day 1 at 00:00 for DeviceHistory and day 1 at 01:00 for AuditLog, in `Asia/Bangkok`. Select day 1–28, hour, minute and timezone; the server calculates the next execution. Supported zones are `Asia/Bangkok`, `Asia/Ho_Chi_Minh` and `UTC`. The tracking-device cron is a separate setting and remains independent of backup.

The first save migrates schedule configuration to a single `Setting` document with key `backup_configuration`. Saving timezone and both schedules is atomic. Legacy schedule values are read until this configuration exists. Invalid/non-monthly legacy expressions fall back to monthly defaults and produce a visible warning. Generic setting endpoints reject modifications to backup keys; use the dedicated backup API. Cron reload requests are serialized so simultaneous saves cannot leave an older schedule active. The installed node-cron version has `stop()` but no `destroy()`; stopping/reconfiguring now supports that API.

In production, schedules initialize at server startup. Saving configuration also activates them in the current development session. Startup and hourly reconciliation at minute 15 retry a current-month schedule whose configured execution time has already passed. Successful scheduled runs are deduplicated by collection and local schedule month. If another worker is busy, the deferred run is retried by reconciliation. If the backend returns before this month's configured date/time, the next scheduled run includes older missed data.

## Archive → verify → purge

Each run selects **all records with `created` before the start of the current month in the configured timezone**, including older months missed during downtime. Example: a run on 18 November 2026 in UTC+7 archives records before `2026-10-31T17:00:00Z`. The current month is retained. Records without a valid date do not qualify automatically.

1. Acquire a database-backed global lease shared by backup, import and restore workers. Heartbeat renewal runs every 20 seconds with a two-minute expiry. Each destructive batch checks the lease.
2. Read the selected collection through its native MongoDB cursor, preserving BSON values and avoiding schema population or save hooks. `_id` ordering avoids a moving pagination cursor based on mutable inventory values.
3. Stream canonical Extended JSON lines through gzip into a temporary private file. Each document must round-trip through BSON serialization without a type/content change. Flush and rename the complete file.
4. Verify its SHA-256, compressed byte count, complete gzip decompression, record parsing and total count. Persist and flush a manifest, then mark the archive verified in the database.
5. Stream the verified archive again and issue bounded `deleteOne` batches. Every filter includes the document ID and a literal whole-document equality expression with binary collation. A record changed since it was copied, or a newly arrived record absent from the archive, is not removed by a broad date-range deletion. The UI reports documents not deleted separately; these include changed or already absent records. Comparison uses MongoDB value equality, not a cross-collection point-in-time transaction.
6. Record completion and write an audit event. A partial database failure preserves the verified archive for restoration and marks the operation failed. It does not remove the backup file.

The previous range-only cleanup functions are disabled, and all compatibility backup entry points delegate to the verified manager. No job can use the old “file exists → delete the entire month” shortcut. Production data was not archived or purged during implementation or automated tests.

Deletion reduces the active query dataset and makes MongoDB allocation reusable. It does **not** promise an immediate reduction in OS-visible database file size; filesystem reclamation is a separate database maintenance concern.

## Restore and legacy archives

Restore verifies the complete file and manifest again before its first database write. Native upserts use `_id` with `$setOnInsert`, preserving dates, ObjectIds and BSON numeric/binary types while avoiding timestamp-resetting model hooks. Existing records are never overwritten. AuditLog's unique partial `eventId` index is ensured before restore; conflicting IDs are skipped and counted. Write-concern and other errors mark restoration failed. Repeating a restore adds only records still missing, which also supports retrying an interrupted restore. The latest attempt's counts can be partial after a transport failure; retry is the safe reconciliation path. Restore completion/failure is independently audited.

Restored old data becomes queryable again and is eligible for a later monthly archive (or an explicitly requested manual run). The archive file remains available. This module backs up DeviceHistory and AuditLog documents, not the Device, Factory, Part, account or entire database collections referenced by them.

Known legacy directories are discovered by filename without reading whole archive contents: backend `backup/`, backend `private/audit-backups/`, and the process working directory's `backup/`. This includes `logs-YYYY-M.json.gz`, `logs-device-history-YYYY-M.json.gz`, `logs-audit-log-YYYY-M.json.gz`, and previous `audit-*.jsonl.gz` archives. Only ordinary files are accepted. The existing large `logs-2025-11.json.gz` file is therefore discoverable.

Select **Import legacy** to stream-convert and verify a file before enabling restore. JSON arrays are parsed incrementally, with bounded record size, instead of loading the entire backup into RAM. The source file and application documents are retained during conversion. Legacy dates/references are cast using the current collection schema. Legacy plain JSON already lost some BSON type information, which cannot be reconstructed reliably for arbitrary nested inventory values; the UI makes that limitation explicit. Interrupted conversion artifacts are preserved under separate names rather than overwriting the original source.

## Storage and operational contract

Managed storage defaults to `backend/private/backups/<UUID>/data.ejsonl.gz` and `manifest.json`, outside public static roots and ignored by Git. `BACKUP_DIRECTORY` can point to persistent storage. Each manifest includes archive ID, collection, format version, time boundary, count, byte size and SHA-256. The catalog is stored in `BackupRecord`; manifests can rebuild missing catalog entries. Progress is stored independently of the request. After a lease expires, stale workers are marked interrupted and verified archives remain restorable.

Use a durable volume and restrictive service-account ACLs. Multiple backend instances must see the **same** archive volume as well as the same database lease; a local path on separate hosts is insufficient. The service requires index creation and majority read/write privileges for its metadata and target collections. Maintain an independent copy of the archive volume: after purging, that volume holds the archived data. Checksums detect corruption against a trusted manifest; they do not provide signed manifests, encryption, WORM storage or protection against privileged operators changing both files. No automatic archive-file expiration is enabled, so disk growth needs operational monitoring.

The global lease limits overlapping workers under normal connectivity and is checked between batches; this is not a distributed transaction spanning filesystem, lease and collection writes. Database/network interruptions may leave partial purge/restore progress. Verified files and insert-only retry semantics are retained to recover safely. The backup is a set of per-document copies, not a transactionally consistent full-database snapshot.

## API

All routes are under `/api/backup` and require administrator access:

- `GET /list?kind=DeviceHistory|AuditLog&page=1&items=20` — bounded pagination, metadata and active operation.
- `GET /schedules` — effective schedules, timezone, next runs, migration warnings and scheduler status.
- `PATCH /schedules` — `{ timezone, DeviceHistory: { day, hour, minute }, AuditLog: { day, hour, minute } }`.
- `POST /run` — `{ kind }`; archives closed months and purges verified matches; returns HTTP 202.
- `POST /import/:id` — converts a discovered legacy archive; returns HTTP 202.
- `POST /restore/:id` — restores missing documents from a verified archive; returns HTTP 202.

There is no API accepting arbitrary file paths or allowing arbitrary collection names, and no archive download/public-file endpoint.

## Validation and references

`backend/test/backup.test.js` uses temporary files, fake native collections and injected failures. It covers schedule validation and atomic storage, timezone boundaries, BSON fidelity, file verification and disk failures, changed records, partial purge, corruption before restore, repeatable restores, global leases, deduplicated monthly runs, bounded batches, legacy conversion, catalog reconstruction, privileged access and cron reload behavior. Tests do not connect to the deployment database. Run the backend manifest's `npm.cmd test`, scoped frontend ESLint and `npm.cmd run build:production`. Live MongoDB/browser validation is still required before production rollout.

Format reference: [MongoDB Node driver Extended JSON](https://www.mongodb.com/docs/drivers/node/current/data-formats/extended-json/). Deletion semantics: [MongoDB deleteOne](https://www.mongodb.com/docs/manual/reference/method/db.collection.deleteone/).
