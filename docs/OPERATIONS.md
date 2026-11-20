# Operations, security and troubleshooting

[Documentation home](../README.md)

## Security boundaries

Implemented controls and missing controls must be evaluated separately:

| Surface                | Current mechanism                                                                           | Limitation / operational action                                                                                               |
| ---------------------- | ------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| Admin HTTP API         | JWT `token` header, account/session validation, action roles                                | Department data scope is incomplete; inspect single-record and aggregate paths                                                |
| Agent ingestion        | Dedicated `/api-public` routes with input handling                                          | Not uniformly authenticated with per-machine credentials; isolate network access and plan enrollment/credential lifecycle     |
| Local service          | Loopback-only desktop routes, configured backend source checks, browser-header restrictions | Listener accepts LAN traffic; source address is not cryptographic identity; constrain firewall access                         |
| Remote commands        | Streaming lifecycle requires update permission; service validates backend source            | Legacy synchronous route still requires only read permission; use specialized command authorization before broader deployment |
| Download PDF           | Separate `/download` router                                                                 | Not mounted behind administrator JWT; review access controls and report data exposure                                         |
| Remote desktop         | Consent, nonce-based host signaling, WebRTC transport, visible host banner                  | Native input optional, Session 0 constraints, reconnect limits and process-local state; real Windows testing required         |
| Legacy WebSocket relay | Registered upgrade handler with device/type parameters                                      | Not evidence of an authenticated production relay; review or retire independently                                             |
| Audit                  | Structured evidence, redaction, disk outbox and admin UI guards                             | Does not establish tamper-proof retention or privileged-operator resistance                                                   |
| SMTP                   | Restricted settings controller and password masking                                         | Credential lives in Setting storage; database/backup access must be restricted                                                |
| Software compliance    | Rule evaluation and approved exceptions                                                     | A match is a policy finding, not proof of piracy or contractual noncompliance                                                 |
| Updates                | Generic feed, updater manifest and packaging scripts                                        | Source has deployment-specific feed defaults; certificate/signing readiness is not established                                |

Backend CORS currently reflects origins, and some CSP/default server values are environment-specific.
TLS, permitted origins, firewalling, public registration/download exposure, body limits and proxy
configuration need a deployment review. No SSO, MFA, complete data-scope enforcement or universal
agent authentication is claimed. See [root security policy](../SECURITY.md),
[authorization audit](authorization-audit.md) and [agent security report](../it-agent/IT_AGENT_SECURITY_REPORT.md).
Historical documents may describe earlier code; route/controller source takes precedence.

## USB operations

USB management now defaults off and must be enabled with online Client Password verification;
see [configuration recovery and protected operations](agent-config-usb-security.md).
When enabled, the control targets USB mass storage, not all USB peripherals. Decisions are per physical
USB identity and managed computer. Unknown storage is denied until approved with trustworthy
identity. Approval status is separate from `DISCOVERED`, `APPLYING`, `APPLIED` and
`ENFORCEMENT_FAILED` feedback. An approval record alone is not proof of enforcement.

Windows privilege, serial quality and device behavior matter. Enforcement is reactive and does
not guarantee existing file handles are closed when revoked. Do not disable protections for a
test. The administrator rollback utility is at
`it-agent/apps/agent-service/scripts/usb-rollback.ps1`; inspect its scope and use only during
an authorized rollback. See [USB audit](usb-security-audit.md).

## Logging and recovery

- Installed service: `%ProgramData%\ITAgent\logs`; installer writes `install.log`. WinSW rolls
  wrapper logs by size; application logging is separate. Config is machine-wide and ACL-protected by installer logic.
- Backend: process stdout/stderr plus structured AuditLog and filesystem audit outbox. Persist
  the spool directory; monitor `/api/audit-log/health` with an authorized account.
- SMTP: delivery history contains status, attempts and safe failure codes. It does not expose
  raw SMTP authentication messages. Review FAILED/SKIPPED causes before sending another incident.
- Backups: retain MongoDB metadata and archive files/manifests. Managed archives are private,
  verified before purge, and restorable through the administrator UI. They cover two historical
  collections only. An independent full-database/config/upload recovery procedure is still needed.

Do not start multiple service copies or point development agents at an operational database
without authorization. Validate failure recovery, restore time and disk capacity using an isolated
test environment. A restore is a write operation, not a passive archive preview.

## Troubleshooting

| Problem                                | Possible cause grounded in implementation                                                    | Diagnostic / action                                                                                                      |
| -------------------------------------- | -------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| Backend cannot start                   | Missing DATABASE/port, MongoDB unreachable, incompatible runtime                             | Check selected environment and MongoDB connectivity; redact credentials from shared logs                                 |
| Fresh database setup fails             | Seed omits required Admin.username                                                           | Reconcile bootstrap with the current schema in a reviewed change; do not reset an existing database                      |
| Web calls wrong backend                | Missing trailing slash, wrong Vite mode or stale build-time URL                              | Inspect `.env.dev` / `.env.production`; rebuild and inspect browser network requests                                     |
| Login succeeds but later requests fail | JWT/session invalid, wrong origin/cookie setup, missing token header                         | Inspect sanitized response and request headers; verify account/session state and HTTPS/origin settings                   |
| Agent offline                          | Service stopped, wrong server URL, network failure or stale heartbeat                        | Check `Get-Service ITAgentBackgroundService`, service logs and backendState; compare lastSeen with the ten-minute window |
| Agent port already in use              | Foreground or older agent also running                                                       | Identify the owner of 54321; stop the duplicate through its normal lifecycle; service exits nonzero on EADDRINUSE        |
| Service install/start fails            | Missing bundled Node/WinSW, permissions or installer configuration conflict                  | Inspect installer log, XML paths and effective builder config; use elevated installer on a test host                     |
| Service error 1053                     | Bare node.exe registered directly instead of a service host                                  | Use the provided WinSW-backed installer, not direct `sc.exe` registration of Node                                        |
| Inventory appears stale                | Scheduled upload/hash logic, failed request or production tracking disabled                  | Check agent job logs, last successful upload and backend NODE_ENV; heartbeat does not imply a new snapshot               |
| USB approved but inaccessible          | Identity not verified, policy not refreshed, privileged enforcement failure                  | Compare server decision with agent enforcement state/logs; do not bypass policy to hide the failure                      |
| Remote fails or disconnects            | No interactive desktop, optional native input missing, ICE/TURN/network or signaling failure | Distinguish capture, consent, media and input; test two Windows endpoints and inspect selected ICE path                  |
| Commands fail                          | No default LAN interface, firewall/source policy or process error                            | Check agent address, PORT_AGENT, source allowlist and streamed error; do not loosen access globally                      |
| Email not sent                         | Disabled setting, SMTP configuration/authentication, resolved finding or retry backoff       | Check saved settings and delivery history; explicit Test sends real email                                                |
| PDF fails                              | Missing PhantomJS binary, unsupported runtime or malformed inventory                         | Check PDF tests and renderer dependency; report path uses temporary unique files instead of shared public output         |
| Backup unavailable after restart       | Missing/nonpersistent archive volume or metadata mismatch                                    | Restore the correct archive volume and inspect manifest/catalog; do not delete history manually                          |
| Production jobs absent                 | NODE_ENV not set before startup                                                              | Set environment before `npm start`; the legacy production script does not set it                                         |

## Development and release checks

Follow the [component commands](../README.md#development-and-verification),
[agent test matrix](../it-agent/IT_AGENT_TEST_MATRIX.md) and module-specific test notes.
Tests use mocks and temporary files for many failure cases; that is not Windows hardware,
browser E2E, live SMTP or deployment-load certification.

The most recent backend run preceding this documentation-only update reported **99 passed / 100 total**. The failing
`deprecated audit cleanup never deletes device history` test in `backend/test/auditLog.test.js`
calls an export on an empty fixture module. This is a known test defect observed during this work,
not a claim that all other operational behaviors are certified. Re-run before a release; counts
are a point-in-time observation and are not used for a coverage badge.

Before release: validate service installation/recovery, agent enrollment, USB approval/revocation,
Windows/DPI remote input, snapshot comparisons, backup restore, audit spool replay and the actual
update feed. Release commands can publish files; local documentation verification does not authorize
publishing or production data changes. No deployment was performed for this README update.

Desktop-local `.github/workflows/ci.yml` and `release.yml` define manual checks/builds for a
standalone desktop repository and use root-level npm commands. They are nested below the root
and are not active monorepo GitHub workflows as laid out here. Adapt working directories,
dependency caching and release destinations before promoting them to root workflows. No CI,
coverage or publication-success badge is asserted by the documentation.
