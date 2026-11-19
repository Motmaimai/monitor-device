# Installation and deployment

[Documentation home](../README.md)

## Requirements

- MongoDB reachable by the backend. The repository does not declare a minimum server version; validate the chosen server against Mongoose 8 and backup requirements.
- Backend: `package.json` declares Node **20.9.0** and npm **10.2.4**. Frontend declares npm **10.2.4**. These are manifest declarations, not a recommendation to retain an unsupported runtime indefinitely.
- Desktop: Node **>=20.19.0**. Use separate build environments if respecting the backend's exact engine declaration. The repository has no single root package or workspace installer.
- Windows is the target for service installation, USB enforcement, Windows/Office collection and endpoint command execution. Elevation is required to install the service and apply privileged policies.
- Desktop packaging needs the service's dependencies, compiled service, WinSW host and a Windows Node runtime at `it-agent/apps/agent-service/node-runtime/node.exe`. Verify this runtime exists and is suitable before packaging; the WinSW fetch script does not provision Node.
- PDF generation uses `html-pdf`/PhantomJS. Installation must provide its platform binary. Validate PDF rendering on the deployment OS.

Examples use PowerShell and start at the repository root unless stated otherwise. `npm.cmd` avoids PowerShell script execution-policy issues. No setup command below was run against a live database as part of documentation work.

## Backend

```powershell
cd backend
npm.cmd install
```

Create `backend/.env` with placeholders replaced locally:

```dotenv
DATABASE=mongodb://127.0.0.1:27017/monitor_device_dev
JWT_SECRET=replace-with-a-long-random-local-secret
PORT_DEV=8003
PORT_PRO=8000
PORT_AGENT=54321
NODE_ENV=development
```

`server.js` loads `.env`, then `.env.local`; dotenv does not override values already set. No safe `.env.example` was found during this review. Do not copy another deployment's credentials or commit populated environment files.

For a **new database**, inspect `backend/setup/setup.js` and its config inputs before considering `npm.cmd run setup`. A current mismatch blocks a reliable unchanged bootstrap: Admin requires `username`, but the seed account does not provide it. The script also contains a fixed bootstrap password. Have the deployment maintainer reconcile the seed with the current schema and provide unique credentials before running it on a disposable database. This documentation update does not modify the seed or create an account. The setup script is not an idempotent migration; `npm.cmd run reset` is destructive and is not an installation step.

```powershell
npm.cmd run dev
```

For an existing database, skip setup. Back up first and review index/data migrations individually. `npm.cmd run ensure-indexes` is available; duplicate-audit and cleanup scripts have different operational effects and require review before execution.

## Web console

In a second terminal:

```powershell
cd frontend
npm.cmd install
```

Create `frontend/.env.dev`:

```dotenv
VITE_BACKEND_SERVER=http://localhost:8003/
PORT=5173
```

The trailing slash is required: the client concatenates `api/`, `api-public/` and `download/`. Frontend `VITE_*` values are public build configuration, never secrets.

```powershell
npm.cmd run dev
```

For production, create `frontend/.env.production` using the intended backend base URL, then:

```powershell
npm.cmd run build:production
```

Host `frontend/dist` with SPA fallback. `npm.cmd run preview` is for checking a build locally, not a production service manager. Vite's development proxy covers `/api`; other surfaces use the configured backend URL. HTTPS, CORS and cookie behavior must be tested for the chosen deployment origin.

## Windows service and desktop

```powershell
cd it-agent/apps/agent-service
npm.cmd install
npm.cmd run build
node dist/index.js
```

The last command is an optional foreground development run. Stop it before starting the installed service: both use the same port. An unprivileged process does not have the same policy-enforcement capabilities as the SYSTEM service.

In another terminal, from the repository root:

```powershell
cd it-agent/apps/desktop
npm.cmd install
npm.cmd run dev
```

Configure the management server and assignment through the desktop Agent panel. Installed service config is `%ProgramData%\ITAgent\config.json`; development falls back to `%APPDATA%\it-agent-service\config.json`. Do not publish these files. Desktop startup at login is a user preference; it is independent of the service's automatic boot startup.

Build the Windows installer:

```powershell
npm.cmd run build:win
```

This invokes `build:agent`, which compiles/packages the sibling service and downloads/verifies WinSW. Run the resulting NSIS installer on a test workstation and verify `ITAgentBackgroundService` starts. The service definition runs automatically and restarts after failures. Installer/service details are in [the communication contract](../it-agent/IT_AGENT_COMMUNICATION_CONTRACT.md).

The desktop has overlapping electron-builder settings in `package.json` and `electron-builder.yml`, including installer scope. Inspect the effective generated configuration and test installation; do not infer the final installer behavior from one file alone. Signing, native input dependencies and the target Windows version need deployment validation. macOS/Linux desktop build scripts exist, but do not establish cross-platform support for Windows service/security functions.

## Environment reference

| Variable                    | Component / purpose                           | Required                                     | Safe example                                   |
| --------------------------- | --------------------------------------------- | -------------------------------------------- | ---------------------------------------------- |
| `DATABASE`                  | Backend MongoDB URI                           | Yes                                          | `mongodb://127.0.0.1:27017/monitor_device_dev` |
| `JWT_SECRET`                | Backend JWT signing                           | Yes                                          | Locally generated secret                       |
| `PORT_DEV` / `PORT_PRO`     | Selected backend listen port                  | Yes, for chosen mode                         | `8003` / `8000`                                |
| `NODE_ENV`                  | Selects port and production-only cron startup | Yes for deployment                           | `production`                                   |
| `PORT_AGENT`                | Backend-to-agent hook port                    | Optional; default 54321                      | `54321`                                        |
| `BACKUP_DIRECTORY`          | Durable managed archive storage               | Optional                                     | `D:/MonitorData/backups`                       |
| `AUDIT_OUTBOX_DIR`          | Durable audit delivery spool                  | Optional                                     | `D:/MonitorData/audit-outbox`                  |
| `BACKEND_PUBLIC_URL`        | Callback base URL used by remote sessions     | Optional; inspect remote controller fallback | `https://monitor.example.com`                  |
| `REMOTE_ICE_SERVERS`        | JSON WebRTC ICE configuration                 | Optional                                     | `[{"urls":"stun:stun.example.com:3478"}]`      |
| `REMOTE_SESSION_TIMEOUT_MS` | Remote inactivity timeout                     | Optional; default 60000                      | `60000`                                        |
| `VITE_BACKEND_SERVER`       | Web API/download base URL                     | Yes                                          | `https://monitor.example.com/`                 |
| `PORT`                      | Vite development port                         | Optional                                     | `5173`                                         |
| `IT_AGENT_DATA_DIR`         | Agent machine-wide config/log directory       | Set by installed service                     | `C:/ProgramData/ITAgent`                       |
| `IT_AGENT_PORT`             | Service listen port                           | Optional; default 54321                      | `54321`                                        |
| `IT_AGENT_USERS_DIR`        | Agent user-directory lookup override          | Optional; inspect config implementation      | Local test directory                           |

SMTP is configured through administrator-only Settings → Email notifications, stored as Setting records, not the variables above. See [email operations](software-email-alerts.md). Other optional integrations may have their own variables; this table covers the documented core deployment, not every experimental script.

## Production operation

Start from `backend/` with the environment set **before** Node starts:

```powershell
$env:NODE_ENV = 'production'
npm.cmd start
```

The existing `npm run production` command passes `NODE_ENV=production` as a Node argument; it does not set the environment. The root `Start.bat` also contains machine-specific legacy paths. Neither is a portable deployment procedure.

An optional PM2 configuration exists at `backend/ecosystem.config.js`; PM2 is not a declared dependency. If installed separately:

```powershell
$env:NODE_ENV = 'production'
pm2 start ecosystem.config.js
```

Use a reverse proxy with TLS and access restrictions. No turnkey reverse-proxy, container or CI deployment was verified in this repository. Preserve SSE streaming without buffering and with appropriate timeouts; support WebSocket upgrades if using the legacy relay. Ensure the backend can reach authorized agent LAN addresses; no outbound-only endpoint tunnel is established by this guide.

Production cron initializes device tracking, backup scheduling and online checks in `server.js`. The software-mail worker starts separately and is opt-in through settings. Review scheduler configuration before enabling a production process; development startup does not exercise every scheduled job.

Persist MongoDB, backup archives and audit spool across restarts. Archive/restore currently covers **DeviceHistory and AuditLog**, not a complete database recovery. Keep an independent copy of archive storage and test restores on an isolated environment. Multiple backend instances must share archive storage; remote session state remains process-local. See [backup operations](backup-and-restore.md).

Desktop updates use a generic update feed. Source contains deployment-specific server defaults: replace the agent default server and all desktop update-feed configuration consistently with your own addresses, without committing credentials. No separate `electron-update-server/` exists in the current root. Historical [desktop auto-update notes](../it-agent/apps/desktop/docs/AUTO_UPDATE.md) discuss an upstream GitHub feed; current build configuration takes precedence.
