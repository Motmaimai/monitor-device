<div align="center">

# IT Team Tracking Tool

**Centralized monitoring, inventory, policy and USB control for a Windows device fleet.**

A full-stack platform to register, monitor and govern Windows workstations from a single
web console — live hardware telemetry, software & license inventory, software‑violation
tracking, role‑based administration, and a secure **USB Device Control & Approval**
workflow enforced on the endpoint by a background Windows service.

</div>

---

## Table of contents

- [Overview](#overview)
- [Architecture](#architecture)
- [Components](#components)
- [Key features](#key-features)
- [Technology stack](#technology-stack)
- [Repository structure](#repository-structure)
- [Getting started](#getting-started)
- [Configuration](#configuration)
- [USB Device Control & Approval](#usb-device-control--approval)
- [Security model](#security-model)
- [Build & release](#build--release)
- [Documentation](#documentation)
- [License](#license)

---

## Overview

The system lets an IT team **see and control** every managed Windows computer from one place:

- Each workstation runs a lightweight **agent** (a background Windows service plus an optional
  desktop app) that reports hardware, installed software, Office/Windows licensing and online
  status to the server, and **enforces policies** pushed back to it.
- A central **backend API** stores devices, factories/parts (organisational units), software
  blacklists, USB access decisions and audit logs, and exposes them to the admin console.
- A React **admin console** gives operators dashboards, inventories, per‑device actions and the
  USB approval workflow, all behind **role‑based access control**.

The design principle throughout is **backend is the source of truth, the agent enforces, the UI
only interacts** — clients can never grant themselves privileges.

---

## Architecture

```
                         ┌─────────────────────────────┐
                         │      Admin Console (SPA)     │
                         │   React 18 + Ant Design 5    │
                         └───────────────┬─────────────┘
                                         │  HTTPS / JWT (token header)
                                         ▼
                         ┌─────────────────────────────┐
                         │          Backend API         │
                         │  Express 4 + Mongoose        │──────► MongoDB
                         │  JWT auth · RBAC · cron       │
                         └───────┬─────────────┬────────┘
            api-public (agent)   │             │  LAN hooks (block / exec / lock)
                                 ▼             ▼
   ┌───────────────────────────────────┐   (backend → agent over the device's LAN IP)
   │     Windows Device (endpoint)     │
   │                                   │
   │  ┌─────────────────────────────┐  │   loopback HTTP 127.0.0.1:54321 + SSE
   │  │  agent-service (SYSTEM)      │◄─┼─────────────┐
   │  │  Windows Service, Node/TS    │  │             │
   │  │  • inventory / heartbeat     │  │     ┌───────┴───────────────┐
   │  │  • policy enforcement        │  │     │  Desktop app (user)   │
   │  │  • USB detection + enforce   │  │     │  Electron + React 19  │
   │  └─────────────────────────────┘  │     │  tray · USB prompt    │
   │                                   │     └───────────────────────┘
   └───────────────────────────────────┘
```

- **Agent → server**: the service calls `api-public/*` to register, send inventory, heartbeat,
  licensing, and to check/report USB devices.
- **Server → agent**: the backend reaches the agent on the device's LAN IP for hooks
  (lock screen, run command, policy toggles).
- **Service ↔ desktop**: same machine only, over loopback HTTP with a Server‑Sent‑Events stream;
  the sandboxed desktop renderer never talks to the OS or the backend directly.

---

## Components

| Component | Path | Runtime | Role |
|---|---|---|---|
| **Backend API** | `backend/` | Node.js + Express 4 + MongoDB | Business logic, auth, RBAC, data, audit, cron |
| **Admin console** | `frontend/` | React 18 + Vite + Ant Design 5 | Dashboards, inventory, device actions, USB approval |
| **Agent service** | `it-agent/apps/agent-service/` | Node (TypeScript) Windows Service | Inventory, heartbeat, **policy & USB enforcement** |
| **Desktop app** | `it-agent/apps/desktop/` | Electron + React 19 | Tray app, system viewer, registration, USB prompt |
| **Update server** | `electron-update-server/` | Node + Express | Hosts desktop auto‑update artifacts (generic provider) |
| **Legacy clients** | `clientinfo/`, `clientinfo_w7/` | — | Older collector clients (Win7 and general) |

---

## Key features

### Fleet monitoring & inventory
- Live metrics (CPU, RAM, disk I/O, network, temperature) and a full static hardware/software
  inventory per device, gathered via `systeminformation`.
- Online/offline status via periodic **heartbeat**; organisational grouping by **Factory / Part**.
- Microsoft **Office / Windows licensing** inventory.
- **Recover‑by‑MAC**: after a machine is reinstalled, the previous registration
  (user / factory / part) is pulled back from the server by MAC address — no retyping.

### Software compliance
- A central **software blacklist** (`SoftwareCheck`) with smart, whole‑word matching and
  exclude rules.
- Per‑device **software‑violation** reporting, with **per‑device license exceptions**: a
  blacklisted app (e.g. WinRAR) can be marked licensed on one specific machine without affecting
  others, so it stops being flagged.

### Endpoint policy
- Per‑device block toggles enforced by the agent: Settings, Install, Task Manager, Network,
  Bluetooth.
- Remote actions: lock screen, run command, and a remote viewer (VNC) from the console.

### USB Device Control & Approval
A complete **default‑deny** USB mass‑storage control workflow — see the dedicated section
[below](#usb-device-control--approval).

### Administration & security
- **Role‑based access control** across six roles (admin, staffAdmin, staff, createOnly,
  readOnly, tracker).
- **Audit logging** of security‑relevant decisions (USB approve/reject/revoke, enforcement
  failures, …).
- JWT authentication; agents authenticate to a separate `api-public` surface and can never set
  approval state.

---

## Technology stack

**Backend** — Node.js, Express 4, MongoDB + Mongoose (with `mongoose-autopopulate`), JWT
(`jsonwebtoken`), Joi validation, `node-cron`, Helmet, CORS, Swagger UI, WebSocket (`ws`).
Built on the open‑source **IDURAR** ERP/CRM foundation.

**Frontend** — React 18, Vite, Ant Design 5, Redux + `redux-thunk`, React Router 6, with
`react-vnc` (remote viewer) and `react-use-websocket`.

**Agent service** — TypeScript compiled to Node, run as a Windows Service via **WinSW**; a
loopback Express API, Server‑Sent Events, `node-cron`, and `systeminformation`. Agent
**protocol v2**.

**Desktop app** — Electron (via `electron-vite`), React 19, Ant Design, `electron-updater`
(generic provider) and `electron-store`.

---

## Repository structure

```
monitor-device/
├── backend/                     # Express + Mongoose API (source of truth)
│   ├── controllers/             # app/core/middleware controllers
│   ├── models/                  # Mongoose schemas (Device, UsbWhitelist, Admin, …)
│   ├── routes/appRoutes/        # appApi.js (admin, JWT) · publicApi.js (agent)
│   └── middlewares/             # auth (isValidAdminToken), permission (RBAC)
├── frontend/                    # React + Vite admin console
│   └── src/
│       ├── pages/               # UsbWhileList (USB Control), Device, Dashboard, …
│       ├── modules/             # DataTable, device monitor panels
│       └── apps/components/     # navigation, layout
├── it-agent/
│   ├── apps/agent-service/      # Windows service (TS) — enforcement layer
│   │   ├── src/services/        # backgroundService, systemService, usbService
│   │   └── src/api/             # localServer (loopback), events (SSE), access
│   └── apps/desktop/            # Electron desktop app (tray, viewer, USB prompt)
├── electron-update-server/      # generic auto-update host for the desktop app
├── clientinfo/ · clientinfo_w7/ # legacy collector clients
└── docs/ + *_AUDIT.md / *_PLAN.md
```

---

## Getting started

> Prerequisites: **Node.js 20+**, **MongoDB**, and (for the agent/desktop) **Windows** with
> administrator rights. `pnpm`/`npm` both work; examples use `npm`.

### 1. Backend API

```bash
cd backend
npm install
# create backend/.env (see Configuration): DATABASE, JWT_SECRET, PORT_DEV/PORT_PRO, PORT_AGENT
npm run setup            # seed the initial admin / settings
npm run dev              # dev on PORT_DEV (default 8003)
```

### 2. Admin console

```bash
cd frontend
npm install
# set VITE_BACKEND_SERVER to the backend URL (e.g. http://localhost:8003/)
npm run dev
```

### 3. Agent service (Windows)

```bash
cd it-agent/apps/agent-service
npm install
npm run build            # compile src → dist
# install/run as the Windows service ITAgentBackgroundService (SYSTEM) via the installer
```

### 4. Desktop app (Windows)

```bash
cd it-agent/apps/desktop
npm install
npm run dev              # or: npm run build:win  (produces an NSIS installer)
```

### 5. Update server (optional)

```bash
cd electron-update-server
npm install && npm start
```

---

## Configuration

**Backend** (`backend/.env`):

| Variable | Purpose | Example |
|---|---|---|
| `DATABASE` | MongoDB connection string | `mongodb://127.0.0.1:27017/monitor` |
| `JWT_SECRET` | JWT signing secret | — |
| `PORT_DEV` / `PORT_PRO` | API port (dev / production) | `8003` / `8000` |
| `PORT_AGENT` | Agent loopback port the backend calls | `54321` |
| `NODE_ENV` | `development` or `production` | — |

**Frontend** (`frontend/.env`):

| Variable | Purpose | Example |
|---|---|---|
| `VITE_BACKEND_SERVER` | Backend base URL (must end with `/`) | `http://localhost:8003/` |

**Agent** — configuration lives in `config.json` under `%ProgramData%\ITAgent` (service) and
holds the server URL, device identity and cached policies. The desktop auto‑update server is set
in the desktop `electron-builder.yml` / `package.json` `publish` block (generic provider).

---

## USB Device Control & Approval

A centralized, **default‑deny** control for **USB mass storage** (flash drives, external disks,
UAS "BOX" enclosures). Non‑storage devices (keyboards, mice, webcams, NICs, hubs) are **never**
touched.

**Workflow**

1. **Detect** — the agent watches the USB device layer (WMI device‑change + mass‑storage class
   `08`), so a device is seen even when its disk is blocked and never mounts.
2. **Default‑deny** — an unknown device is recorded as `pending` and blocked; the desktop shows a
   prompt to request approval. The user can request, but can **never** self‑approve.
3. **Approve / Reject / Revoke** — an admin decides in the console. Decisions are race‑safe,
   audited, and carry who/when/why.
4. **Enforce** — the agent applies the decision per physical device (by serial, per computer)
   with `Enable-PnpDevice` / `Disable-PnpDevice`, and reports back whether it actually succeeded.
5. **Restore** — an accidentally revoked device can be re‑approved to restore access.

**Two states are kept deliberately separate** so "approved" is never mistaken for "actually
enforced":

| Dimension | Field | Owner | Values |
|---|---|---|---|
| Server decision | `status` | backend/admin | `pending · approved · rejected · revoked` |
| Agent reality | `enforcement.state` | agent only | `DISCOVERED · APPLYING · APPLIED · ENFORCEMENT_FAILED` |

**Important limits** (documented, not worked around): enforcement requires the service to run as
**SYSTEM/admin**; it is reactive (a brief window before a new device is disabled); revoking does
**not** force‑close file handles already open on a mounted volume; and per‑serial allow‑listing
relies on per‑device enable/disable, which is re‑applied on each insertion. A `usb-rollback.ps1`
admin script re‑enables devices the agent disabled when removing enforcement.

See **[`USB_CONTROL_IMPLEMENTATION_PLAN.md`](./USB_CONTROL_IMPLEMENTATION_PLAN.md)** for the full
design, Windows‑mechanism analysis and schema.

---

## Security model

- **Backend is authoritative.** The admin UI and the agent/desktop never decide access; they
  request, and the backend grants.
- **Separate surfaces.** Admin endpoints require a JWT (`token` header) and a permitted **role**;
  agents use the `api-public` surface scoped to their own device and cannot set approval state.
- **Least privilege on the endpoint.** The desktop renderer is sandboxed (context isolation, no
  Node integration) and reaches the OS only through the service over loopback; IPC is restricted
  to the app's own main window.
- **Auditability.** Security‑relevant actions are written to the audit log with actor, time and
  reason.
- **Fail‑closed.** When the backend is unreachable or a device can't be fully identified, USB
  stays blocked — connectivity problems never open access.

---

## Build & release

- **Backend**: `npm run production` (serves on `PORT_PRO`, default 8000).
- **Frontend**: `npm run build:production` → static assets.
- **Agent service**: `npm run build` (tsc → `dist/`); packaged with WinSW as
  `ITAgentBackgroundService`.
- **Desktop app**: `npm run build:win` → NSIS installer; auto‑updates from the configured generic
  update server (`electron-updater`).

---

## Documentation

| Document | Scope |
|---|---|
| [`USB_CONTROL_IMPLEMENTATION_PLAN.md`](./USB_CONTROL_IMPLEMENTATION_PLAN.md) | USB control design, Windows enforcement analysis, schema |
| [`docs/authorization-audit.md`](./docs/authorization-audit.md) | RBAC audit (six roles, defects, target matrix) |
| [`MONITOR_DEVICE_AUDIT.md`](./MONITOR_DEVICE_AUDIT.md) · [`MONITOR_DEVICE_CHANGELOG.md`](./MONITOR_DEVICE_CHANGELOG.md) | Monitor‑device audit & changelog |
| [`it-agent/IT_AGENT_AUDIT.md`](./it-agent/IT_AGENT_AUDIT.md) | Agent architecture, service identity, limits |
| [`it-agent/IT_AGENT_COMMUNICATION_CONTRACT.md`](./it-agent/IT_AGENT_COMMUNICATION_CONTRACT.md) | Agent ↔ desktop ↔ backend protocol |
| [`it-agent/apps/desktop/PERFORMANCE_AUDIT.md`](./it-agent/apps/desktop/PERFORMANCE_AUDIT.md) | Desktop startup‑to‑tray & performance audit |

---

## License

This project builds on the open‑source **IDURAR** ERP/CRM foundation. See
[`LICENSE`](./LICENSE) and [`LICENSE_EE`](./LICENSE_EE) for the applicable terms, and
[`SECURITY.md`](./SECURITY.md) / [`CODE-OF-CONDUCT.md`](./CODE-OF-CONDUCT.md) /
[`CONTRIBUTING.md`](./CONTRIBUTING.md) for project policies.

---

<div align="center">
<sub>IT Team Tracking Tool — centralized Windows device monitoring, policy and USB control.</sub>
</div>
