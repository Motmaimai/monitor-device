<div align="center">

# Monitor Device

**Windows endpoint inventory, monitoring and IT administration for factory environments.**

React web console · Node.js API · MongoDB · Electron desktop · Windows background service

![React](https://img.shields.io/badge/React-18_web_%7C_19_desktop-149eca)
![Node.js](https://img.shields.io/badge/Backend-Node.js-43853d)
![MongoDB](https://img.shields.io/badge/Database-MongoDB-47a248)
![Electron](https://img.shields.io/badge/Desktop-Electron-47848f)

</div>

Monitor Device helps IT teams identify workstations, inspect hardware/software inventories,
review configuration changes, locate devices on factory maps and administer endpoint policies.
The Windows service collects data and enforces supported policies; the desktop provides the
interactive user interface. Remote desktop is an experimental WebRTC implementation.

This documentation describes source present in the repository. **Implemented does not mean
production-certified or verified on every Windows configuration.** Important authentication,
authorization and remote-operation limitations are documented below.

## Contents

- [Overview](#overview)
- [Key features](#key-features)
- [Architecture](#architecture)
- [Technology stack](#technology-stack)
- [Repository structure](#repository-structure)
- [Installation and configuration](#installation-and-configuration)
- [API documentation](#api-documentation)
- [Database and data lifecycle](#database-and-data-lifecycle)
- [Security architecture](#security-architecture)
- [Screenshots and UI preview](#screenshots-and-ui-preview)
- [Deployment and recovery](#deployment-and-recovery)
- [Development and verification](#development-and-verification)
- [Troubleshooting](#troubleshooting)
- [Suggested improvements](#suggested-improvements)
- [Documentation index](#documentation-index)
- [License and maintainers](#license-and-maintainers)

## Overview

The intended operators are factory IT administrators and support teams managing Windows
workstations assigned to a Factory and Part. Inventory includes processor, memory, disks,
network, firmware, operating system, installed applications and collected licensing metadata.
Dashboards and reports support fleet review; endpoint operations support investigation.

The web frontend calls the backend, which stores management records in MongoDB. The service
posts inventory/heartbeat data and exposes LAN hooks for backend-initiated actions. Electron
communicates with the local service and supplies the user-session host for remote desktop.
Factory and Part are currently separate references on a device; Part does **not** yet contain
a Factory reference. Assignment is not a complete asset custody or lifecycle workflow.

## Key features

Status definitions: **Implemented** = concrete code/UI exists; **Partial** = important capability
or deployment verification is missing; **Planned** = proposal only; **Deprecated** = legacy
path retained for compatibility, not the preferred interface.

| Module                               | Description                                                                                        | Status                                                             |
| ------------------------------------ | -------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------ |
| Device management                    | Search, assignment, identity review, hardware/network/OS inventory and exports                     | Implemented                                                        |
| Endpoint monitoring                  | Heartbeat, online/offline evaluation, latest resource readings and desktop local monitoring        | Implemented; not a continuous centralized metrics database         |
| Snapshot history                     | Device snapshots, hardware/software change views and comparison endpoints                          | Implemented; snapshot writes are path-dependent                    |
| SoftwareCheck                        | Multi-attribute blacklist matching, rule preview, re-evaluation and per-device approved exceptions | Implemented; matching is not proof of unlicensed use               |
| Windows and Office                   | Collected product/license information and fleet inventory views                                    | Implemented; no purchased-license entitlement ledger               |
| USB control                          | Storage-device discovery, request/approve/reject/revoke and enforcement feedback                   | Implemented; Windows privilege/hardware validation required        |
| Factory map                          | Local floor-plan images, Part regions, zoom clustering and drag/drop positions                     | Implemented                                                        |
| Audit log                            | Structured events, filtering, export and durable delivery spool                                    | Implemented; not immutable/WORM storage                            |
| Backup and restore                   | Monthly DeviceHistory/AuditLog archival, verified purge and insert-only restore                    | Implemented; not full-system backup                                |
| Email notifications                  | SMTP settings, SoftwareCheck incident outbox, retries, preview/test and delivery history           | Implemented; disabled until configured                             |
| Remote commands                      | Synchronous command execution plus start/stream/cancel lifecycle                                   | Implemented; permission review required                            |
| Remote desktop                       | Consent-based WebRTC capture, signaling and optional native input backend                          | Partial / experimental                                             |
| Endpoint restrictions                | Backend/service policy hooks; some older menu actions removed                                      | Partial; availability varies by Windows privilege/context          |
| Administration                       | Users, action-based roles, profile, settings and tool versions                                     | Implemented; complete Factory/Part data scoping remains incomplete |
| Asset lifecycle / incident ownership | Purchase, handover, repair, license allocation and ticket ownership                                | Planned as suggested improvements, not implemented product claims  |

See the [feature evidence matrix](FEATURES.md) for source files, API families, pages and models.

## Architecture

```mermaid
flowchart LR
  Web[React web console] -->|HTTP API and SSE| API[Express backend]
  API --> DB[(MongoDB)]
  Service[Windows agent service] -->|Inventory and heartbeat HTTP| API
  API -->|LAN HTTP hooks| Service
  Desktop[Electron user session] <-->|Loopback HTTP and SSE| Service
  Web <-->|WebRTC screen and input| Desktop
  API --> Archive[Private backup archives and audit spool]
  API --> SMTP[SMTP delivery]
```

HTTPS is a deployment responsibility; the source also supports HTTP and contains environment-specific
defaults. WebRTC media and data use their protocol encryption. That does not authenticate every HTTP
surface or replace access controls. The older JPEG/WebSocket relay also remains in source.

The [architecture guide](docs/ARCHITECTURE.md) includes device data flow, agent lifecycle, database
relationships, alert delivery and remote command diagrams, with actual boundaries and limitations.

## Technology stack

Versions below are **package.json declarations**, not a single platform release or an installed-version audit.

| Layer           | Declared technology                                                                     | Purpose                                     |
| --------------- | --------------------------------------------------------------------------------------- | ------------------------------------------- |
| Web frontend    | React `^18.2.0`, Ant Design `^5.11.0`, Redux `^4.2.1`, Vite `^4.5.0`                    | Management console                          |
| Backend         | Node engine `20.9.0`, Express `^4.18.1`, Mongoose `^8.0.1`                              | API and persistence                         |
| Background jobs | node-cron `^3.0.3`, Nodemailer `^9.0.3`                                                 | Scheduled work and email                    |
| Reports         | Pug `^3.0.2`, html-pdf `^3.0.1` / PhantomJS                                             | Device PDF and legacy document templates    |
| Agent service   | TypeScript `^5.0.0`, Express `^5.2.1`, systeminformation `^5.33.13`, node-cron `^4.6.0` | Inventory, local API and policy enforcement |
| Desktop         | Electron `^43.7.3`, React `^19.2.8`, Ant Design `^6.5.2`, TypeScript `^6.0.3`           | Interactive endpoint application            |
| Packaging       | electron-builder `^26.15.3`, electron-vite `^5.0.0`, WinSW `2.11.0` fetch pin           | Desktop installer and Windows service       |
| Database        | MongoDB; minimum server version not declared                                            | Operational records and snapshots           |

Backend/frontend manifests retain upstream package version `3.0.0-beta.14`; desktop is `1.2.8`.
The service package is `1.0.0`, while its reported agent version is `1.2.8` in `src/version.ts`.
These values serve different components; no unified Monitor Device release version is established.

## Repository structure

```text
monitor-device/
├── backend/
│   ├── controllers/           # Domain operations, CRUD adapters and report handlers
│   ├── routes/                # Auth, admin API, agent API, downloads, maps and backup
│   ├── models/                # Mongoose core and application schemas
│   ├── services/              # Audit spool, backup, email and remote relay services
│   ├── utils/                 # Search, matching, identity and report helpers
│   ├── views/pdf/             # Pug document templates
│   ├── scripts/               # Index, identity, migration and preview utilities
│   ├── setup/                 # Bootstrap scripts; review before running
│   ├── test/                  # Node test runner suites
│   ├── cron.js
│   └── server.js
├── frontend/src/
│   ├── pages/                 # Routed inventory, map, audit, backup and settings pages
│   ├── modules/               # Domain UI and table/form workflows
│   ├── components/            # Shared monitor, settings and remote interfaces
│   ├── redux/                 # State and authentication
│   └── request/               # HTTP client conventions
├── it-agent/
│   ├── apps/agent-service/    # TypeScript service, Windows scripts and WinSW definition
│   ├── apps/desktop/          # Electron main/preload/renderer and installer resources
│   └── IT_AGENT_*.md          # Agent contracts, audits and test matrix
├── docs/                      # Architecture and module-specific operations/design notes
├── FEATURES.md                # Source-backed feature inventory
├── CONTRIBUTING.md
├── SECURITY.md
└── LICENSE / LICENSE_EE       # Root licensing terms; desktop has its own LICENSE
```

There is no root package manifest or root CI workflow. Desktop-local `.github/workflows/`
contains manual CI/release definitions inherited from the standalone application; GitHub does
not discover those nested files as root workflows in this monorepo. Generated files, dependencies,
uploads, private archives and temporary outputs are deliberately omitted from this tree.

## Installation and configuration

Follow the [installation guide](docs/INSTALLATION.md) for prerequisites, safe environment examples,
fresh-database bootstrap, frontend startup, Windows packaging and production operation.

| Component                      | Install and development commands, from its directory                  |
| ------------------------------ | --------------------------------------------------------------------- |
| `backend/`                     | `npm install` → configure environment → `npm run dev`                 |
| `frontend/`                    | `npm install` → configure `.env.dev` → `npm run dev`                  |
| `it-agent/apps/agent-service/` | `npm install` → `npm run build` → optional `node dist/index.js`       |
| `it-agent/apps/desktop/`       | `npm install` → `npm run dev`; Windows packaging: `npm run build:win` |

Review bootstrap scripts before execution. Existing databases must not be reset to follow a quickstart.
Backend and desktop engine requirements differ; installation is not a single root-level command.
Fresh bootstrap currently needs maintenance: the setup account omits the required `username` field.

## API documentation

The [API guide](docs/API.md) describes verified routes, actual authentication boundaries and sample
payloads. `/api-docs` serves the repository's Swagger document, but route source remains authoritative;
Swagger completeness is not certified. Admin clients use a JWT in the **`token`** header.

Agent routes under `/api-public` and downloads are not automatically protected by that admin middleware.
Treat their deployment boundary as part of the security review, not as an authentication guarantee.

## Database and data lifecycle

Mongoose schemas define Device, DeviceHistory, SoftwareCheck, Factory, Part, UsbWhitelist,
AuditLog, FactoryMap, BackupRecord and mail state/outbox models, plus core accounts/settings.
Snapshots refer to Device; map locations/regions and USB decisions refer to managed entities.
Relations are application references, not database-enforced foreign keys.

Device indexes support online-status, Factory/Part and canonical identity queries. USB approval
uses the device-plus-USB identity index. Check individual schemas and [database architecture](docs/ARCHITECTURE.md#database-relationships)
before adding indexes or migrations. No general snapshot TTL should be assumed.

Monthly archival removes only verified matching historical records after archive verification;
restore inserts missing records without overwriting current ones. Restored history can be archived
again. MongoDB allocation reuse does not guarantee an immediate reduction of OS-visible files.
See [backup and restore](docs/backup-and-restore.md) for exact retention and recovery behavior.

## Security architecture

- Administrator authentication uses JWT and account/session checks. Action permissions come from backend roles.
- Agent local routes distinguish loopback desktop callers, configured backend source addresses and health access; browser-origin requests are restricted by the local access middleware.
- USB management is opt-in and defaults off. When enabled, storage defaults to denial unless the server decision and identity verification allow it. Switching USB management modes requires online Client Password verification. Enforcement success is recorded separately from approval.
- Structured audit events omit sensitive payloads and can spool through database outages; storage is not tamper-proof.
- SMTP passwords are masked in settings responses. Device PDF selects report fields and excludes full product keys/passwords.
- Remote capture runs in the logged-in desktop session, with consent; a Session 0 service cannot supply the interactive desktop by itself.

**Known boundaries:** backend Factory/Part data scope is incomplete; agent APIs are not uniformly authenticated
with per-device credentials; downloads are mounted separately from admin auth; the legacy synchronous command
endpoint uses read permission; older WebSocket relay code needs review. Do not expose these surfaces beyond
the intended network boundary without remediation. Source-based findings are detailed in
[security and operations](docs/OPERATIONS.md) and the [authorization audit](docs/authorization-audit.md).

## Screenshots and UI preview

Current verified web-console screenshots are not maintained in the repository. Existing desktop screenshots
under `it-agent/apps/desktop/screenshots/` show upstream SysPeek branding/version and must not be presented
as the current Monitor Device UI. No customer floor plan or user-uploaded image is republished here.

Screenshots to capture from a sanitized deployment: dashboard, device inventory/details, resource monitoring,
history comparison, SoftwareCheck, USB approval, factory map, audit, backup, remote session and desktop Agent panel.

## Deployment and recovery

[Installation and deployment](docs/INSTALLATION.md#production-operation) covers production environment setup,
the optional PM2 configuration, reverse-proxy requirements and persistent storage. The source does not include
a verified turnkey HA deployment. Process-local remote sessions and archive volume sharing need explicit planning.

[Operations](docs/OPERATIONS.md) covers logs, failure diagnosis, backup boundaries and access controls.
Historical [desktop auto-update notes](it-agent/apps/desktop/docs/AUTO_UPDATE.md) retain upstream
GitHub-feed descriptions; current packaging uses a generic feed. Follow the current configuration
and installation guide when preparing a release.

## Development and verification

Use [AGENTS.md](AGENTS.md) for scoped implementation conventions and [CONTRIBUTING.md](CONTRIBUTING.md)
for existing contribution guidance. Check manifests rather than assuming a root build or test command.

```powershell
# Run in backend/
npm.cmd test

# Run in frontend/
npm.cmd run lint
npm.cmd run build:production

# Run in it-agent/apps/agent-service/
npm.cmd test

# Run in it-agent/apps/desktop/
npm.cmd run verify
```

For a new inventory field, update the collector, backend schema/ingestion, snapshot/comparison behavior,
projection and UI, then check consumers and tests. Agent ingestion must not overwrite server-owned approvals.
For a new SoftwareCheck rule, use the existing schema and preview engine; the mail worker consumes evaluated
findings rather than a separate name-matching implementation. Review data migration/index implications explicitly.

Build/release scripts are component-local. `release` scripts may publish artifacts; use `build:win` for a local
Windows package and inspect the update manifest before any authorized publication. Native Windows policies,
remote input, DPI and recovery require actual workstation tests; mocked suites do not establish those behaviors.

## Troubleshooting

See the [problem/cause/action table](docs/OPERATIONS.md#troubleshooting). Start with service status, last heartbeat,
server configuration, logs and network reachability. Do not disable USB protection merely to make tests pass.

## Suggested improvements

These are recommendations, not committed roadmap items: complete backend data scoping; per-device agent
credentials; hardened command/download boundaries; remote reconnection/quality telemetry; entitlement-based
license management; owned incident workflows; staged agent rollout; full-system backup and restore exercises;
sanitized screenshots and maintained CI checks. Existing design plans describe intent, not completion evidence.

## Documentation index

- [Feature evidence matrix](FEATURES.md)
- [Architecture and diagrams](docs/ARCHITECTURE.md)
- [Installation, environment and deployment](docs/INSTALLATION.md)
- [API reference](docs/API.md)
- [Operations, security and troubleshooting](docs/OPERATIONS.md)
- [Agent communication contract](it-agent/IT_AGENT_COMMUNICATION_CONTRACT.md)
- [Agent config recovery and protected USB switch](docs/agent-config-usb-security.md)
- [Agent test matrix](it-agent/IT_AGENT_TEST_MATRIX.md)
- [Software detection v2](docs/software-detection-v2.md)
- [Software email alerts](docs/software-email-alerts.md)
- [USB security audit](docs/usb-security-audit.md)
- [Device identity and duplicate review](docs/device-duplicate-audit.md)
- [Device history workspace](docs/device-history-workspace.md)
- [Factory map](docs/factory-map-module.md)
- [Audit log v2](docs/audit-log-v2.md)
- [Backup and restore](docs/backup-and-restore.md)
- [Settings and profile](docs/settings-profile-workspace.md)
- [Remote desktop design and limits](docs/remote-desktop-design.md)
- [Inventory performance](docs/inventory-backend-perf.md)

## License and maintainers

Read [LICENSE](LICENSE) and [LICENSE_EE](LICENSE_EE) for root terms and upstream restrictions.
The desktop component has a separate [MIT license](it-agent/apps/desktop/LICENSE). This repository
must not be described as uniformly MIT-licensed. Package metadata retains IDURAR and SysPeek upstream
attribution; it does not establish the current Monitor Device maintenance team. A current maintainer
contact and release/support policy were not verified. Preserve upstream notices when distributing changes.
