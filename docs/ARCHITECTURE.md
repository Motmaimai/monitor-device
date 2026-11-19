# Architecture and data lifecycle

[Documentation home](../README.md)

## Device data flow

```mermaid
flowchart LR
  OS[Windows hardware and OS] --> Collector[Service inventory collector]
  Collector -->|Registration or inventory HTTP POST| Ingest[Backend device controllers]
  Ingest --> Match[SoftwareCheck evaluation]
  Match --> Device[(Device)]
  Ingest -->|Registration snapshot| History[(DeviceHistory)]
  Tracking[Backend tracking cron] -->|LAN agent collection| OS
  Tracking --> Device
  Tracking -->|Tracking snapshot| History
  Device --> API[Query APIs]
  History --> API
  API --> UI[React dashboards and history]
```

The diagram distinguishes current Device records from historical snapshots. Ingestion sanitizes
server-owned license/violation fields. Registration and backend tracking explicitly create history;
the current inventory POST does not itself demonstrate one snapshot for every upload.
Backend queries use projections/cursors in selected paths to reduce inventory payload cost.

## Agent lifecycle

```mermaid
flowchart TD
  Boot[Windows service startup] --> Config[Load machine config]
  Config --> Local[Start local HTTP API and event stream]
  Local --> Jobs[Initialize USB watchers and jobs]
  Jobs --> Registered{Device ID exists?}
  Registered -->|No| Register[Collect inventory and register]
  Register -->|Success| Persist[Persist device ID and inventory hash]
  Register -->|Failure| Retry[Record failure; retry on heartbeat]
  Retry --> Registered
  Registered -->|Yes| Heartbeat[Send heartbeat]
  Persist --> Heartbeat
  Heartbeat --> Scheduled[Inventory, license and config jobs]
  Scheduled --> Heartbeat
```

This is registration/configuration, **not** a per-device cryptographic authentication handshake.
Jobs do not overlap with themselves. Errors update connectivity state and structured logs.
The service starts a heartbeat immediately, then schedules heartbeat/config refresh every five
minutes, inventory at minutes 10 and 40, license scan at minute 20, and USB policy sync every
minute (`backgroundService.ts`). Inventory hashing/time checks further govern uploads.
Backend online evaluation uses a ten-minute window (`utils/deviceStatus.js`); scheduled status
maintenance is production-gated. Desktop local telemetry has a separate sampling lifecycle.

Service startup is independent of user login. Electron supplies tray/UI, enrollment assistance,
USB requests and interactive remote capture; it does not replace the installed service.
The local listener also accepts backend LAN requests, so it is not a loopback-only server.

## Database relationships

```mermaid
erDiagram
  FACTORY |o--o{ DEVICE : assigned
  PART |o--o{ DEVICE : assigned
  DEVICE ||--o{ DEVICE_HISTORY : snapshots
  DEVICE ||--o{ USB_WHITELIST : decisions
  FACTORY ||--o{ FACTORY_MAP : maps
  FACTORY_MAP |o--o{ DEVICE : placements
  PART }o--o{ FACTORY_MAP : zone_references
  SOFTWARE_CHECK }o--o{ DEVICE : findings_and_exceptions
  DEVICE ||--o{ SOFTWARE_ALERT_MAIL : notifications
  ADMIN ||--o{ AUDIT_LOG : actor
```

These are logical Mongoose references/embedded identifiers, not enforced relational constraints.
FactoryMap zones may reference multiple Parts; its placements embed device references.
SoftwareCheck IDs appear in cached findings and license exceptions. Audit actor data is an
event snapshot, not necessarily a populated account reference. The diagram intentionally has no
Factory→Part parent relation because the Part schema does not define one.

Other operational records: core Setting/Email, ToolVersion, BackupRecord and SoftwareMailState.
Model names are used here; Mongoose normally derives collection names. Existing Switch and
DeriveHistory models are not evidence of fully implemented management modules.

Important indexes include device identity and Factory/Part/online lookup indexes; unique
device+USB identity; FactoryMap device placement uniqueness; mail event key and delivery polling
indexes. Audit event uniqueness and backup leases have module-specific requirements. Consult
schemas before altering them. No universal TTL retention exists.

## Alert delivery workflow

```mermaid
flowchart TD
  Write[Inventory or license/rule changes] --> Evaluate[Evaluate enabled SoftwareCheck rules]
  Evaluate --> Approved{Approved exception or excluded severity?}
  Approved -->|Yes| Skip[No notification]
  Approved -->|No| Delta[Compare persistent finding fingerprints]
  Delta -->|Existing finding| Skip
  Delta -->|New finding and mail enabled| Outbox[Persist state and outbox]
  Outbox --> Claim[Worker claims delivery lease]
  Claim --> Recheck[Recheck current rules, licenses and recipients]
  Recheck -->|Resolved| Cancel[Mark skipped]
  Recheck -->|Still relevant| SMTP[Send SMTP]
  SMTP -->|Accepted| Sent[Record accepted recipients and sent status]
  SMTP -->|Failure| Retry[Backoff retry or mark failed]
```

The mail worker also reconciles periodically. It persists acceptance per recipient to avoid
resending to accepted recipients after a partial rejection. SMTP ambiguity/crash boundaries can
still duplicate delivery. This is notification delivery, not a ticket assignment/acknowledgment
workflow. Blacklist presence requires license verification rather than a legal conclusion.

## Remote command flow

```mermaid
sequenceDiagram
  participant UI as Web console
  participant API as Backend
  participant Agent as Windows service
  participant OS as Command process
  UI->>API: Start command with admin JWT
  API->>API: Check update action permission
  API->>Agent: LAN hook cmd/start
  Agent->>Agent: Check permitted backend source
  Agent->>OS: Spawn command with lifecycle limits
  Agent-->>API: Command identifier
  API-->>UI: Command identifier
  UI->>API: SSE stream by commandId
  API->>Agent: Subscribe to output
  Agent-->>UI: Output relayed through backend
  UI->>API: Optional cancel
  API->>Agent: Cancel hook
```

The diagram describes `execCmdStream.js`, not the older synchronous route, which still uses
read permission. Backend-to-agent reachability and source-address controls are required.
Process output streaming is not a general process/service management product.

## Remote desktop and scheduled work

WebRTC exchanges media/input between browser and Electron host; backend SSE/HTTP carries
signaling. Capture/input must run in the user's interactive Windows session, not Session 0.
Sessions are process-local; reconnect, ICE ordering and TURN availability need real network
testing. A legacy WebSocket/JPEG relay is also registered. See [remote design](remote-desktop-design.md).

Production backend jobs handle tracking, online evaluation and backup scheduling. Settings
control supported schedules. Audit uses a filesystem spool; backup archives reside on a
private persistent volume; email uses MongoDB state/outbox records. None implies a general
distributed job broker or exactly-once execution guarantee.
