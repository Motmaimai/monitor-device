# IT-Agent audit

Scope: `it-agent/apps/agent-service` and `it-agent/apps/desktop`, their communication, packaging
and Windows service installation. `backend/` and `frontend/` were read only to confirm contracts.
Companion documents: `IT_AGENT_COMMUNICATION_CONTRACT.md`, `IT_AGENT_SECURITY_REPORT.md`,
`IT_AGENT_TEST_MATRIX.md`, `IT_AGENT_CHANGELOG.md`.

Environment: Linux container (no Windows). Windows-only behaviour (Service Control Manager, UAC,
sessions, registry) was established from the code and, where noted, Wine; everything else was
executed. See the test matrix for what still needs a Windows run.

## 1. Architecture

```
 Windows session 1..n                         Session 0 (services)
 +-------------------------------+            +---------------------------------------+
 | ITAgentSystem.exe (Electron)  |  HTTP+SSE  | ITAgentBackgroundService.exe (WinSW)  |
 |  renderer -IPC-> main --------+--127.0.0.1-->  node.exe dist/index.js (LocalSystem)|
 |  (React/antd)    agent.ts     |  :54321    |  Express API :54321 (0.0.0.0)         |
 |                  sc query ----+--> SCM      |  cron jobs -> backend api-public      |
 +-------------------------------+            +-------------------^-------------------+
                                                                  | HTTP /hook/* (LAN)
                                                            backend (Express, :8000)
```

| Component | Stack (verified) | Entry point | Responsibility |
|---|---|---|---|
| agent-service | Node 20 (bundled `node-runtime/node.exe` v20.20.0), TypeScript, Express 5, node-cron, systeminformation, get-installed-apps | `src/index.ts` → `dist/index.js` | Inventory/heartbeat/licence sync to backend; carries out backend commands (policies, `exec-cmd`); serves the local API |
| desktop | Electron 43, React 18 + antd 5, electron-vite, electron-updater | `src/main/index.ts` | UI for the logged-in user; registers the device; shows notifications; relays service state |

Communication is a local HTTP API on `127.0.0.1:54321` (agent listens on `0.0.0.0` because the
backend connects to the device's LAN address). Direction and transport per operation are in
`IT_AGENT_COMMUNICATION_CONTRACT.md`.

## 2. Windows service identity, UAC and sessions

| Topic | Finding | Status |
|---|---|---|
| Service account | Runs as LocalSystem. Needed for the machine-wide (`HKLM`) policy writes and process control it performs; kept. | Documented |
| Service registration | `installer.nsh` ran `sc.exe create` with `node.exe` as the service binary. node.exe is not an SCM-aware service, so that service does not start (error 1053). The agent ran only because the desktop spawned a detached copy at every launch, as the logged-in user. | Fixed: WinSW hosts node.exe as `ITAgentBackgroundService` |
| Install location | Per-user (`%LOCALAPPDATA%`); a LocalSystem service pointed at files a standard user can replace. | Fixed: per-machine (Program Files), config in `%ProgramData%\ITAgent` with restricted ACL |
| Service command line | Unquoted path in the `sc create` arguments. | Fixed: WinSW XML with quoted `%BASE%`-relative paths |
| Desktop elevation | Runs `asInvoker` (no manifest elevation); correct. `relaunchAsAdmin` is opt-in for extra sensor fields. | Kept; PowerShell argument quoting hardened |
| Session 0 | The service imported Electron APIs (`desktopCapturer`, `BrowserWindow`, `screen`) and `rundll32 ... LockWorkStation` to show UI from session 0, which a service cannot do. | Fixed: UI actions (notifications, lock screen) delivered to the desktop app in the user session over an event stream |
| Auto-start | The intended service did not run at all, so nothing started at boot. | Fixed: WinSW `Automatic` start, recovery actions, single-instance guard |

## 3. Desktop control inventory

Traced from the control to its real effect. "Works" = verified by reading the full path (and, for
the registration panel and status, exercised against the real agent build over IPC).

| Control (file) | Intended action | Before | After |
|---|---|---|---|
| Register: Save & push (`TaskManager.tsx`) | Send this device's info to the backend | Direct `fetch` to the agent; merged the **whole** form body into agent config; reported success before the server confirmed | IPC → agent `/information`; only username/factory/part, validated; saved after the server accepts; single submit |
| Register: Sync (`TaskManager.tsx`) | Reload factory/part lists | `fetch` to agent; errors shown only as a generic toast | IPC; typed errors surfaced |
| Register: Load data (`TaskManager.tsx`) | Fetch lists on mount | `fetch`; raw `.result` assumed to be arrays | IPC; always arrays |
| Connection status chip | Show agent connectivity | Reflected only whether two `fetch`es succeeded; said nothing about the service | Separates service-not-installed / stopped / starting / running-but-silent / server-unreachable / monitoring |
| Username field default | Identify the user | Hard-coded personal name as the initial value | Pre-filled from the device's saved registration |
| Refresh-interval dropdown, Search, Show-system-drives, Tab bar (`TaskManager.tsx`) | Local UI state / settings | Work | Unchanged |
| Settings panel: theme, accent, refresh, drives, tray, startup, notifications, thresholds, export, relaunch-as-admin, check-updates (`SettingsPanel.tsx`) | Persist settings / actions via `sysapi` | Work | Unchanged (tray behaviour fixed earlier in this branch) |
| Topbar: check-updates, export, settings (`Topbar.tsx`); About links; Update banner (`UpdateBanner.tsx`) | `sysapi`/`updater` actions | Work | Unchanged |
| Live metrics, 19 system-info tabs (`App.tsx`, `Components/*`) | Read-only hardware/OS views over `sysapi` | Work | Unchanged |

No dead click handlers were found in the desktop UI; the defects were in what the handlers did
(wrong trust boundary, success reported before completion, status that did not reflect the
service), not missing handlers.

## 4. Agent-service functionality

| Feature | Finding | Status |
|---|---|---|
| Local API | Every route unauthenticated with permissive CORS; the privileged command and policy endpoints were reachable from any host on the network and from any web page the user opened. | Fixed: per-route policy (loopback / backend-address / public), browser requests refused, body size limit. See security report F-1. |
| Registration | Did not retry if the server was unreachable at boot; the device stayed unregistered until the process restarted. | Fixed: retried on each heartbeat until it succeeds |
| Heartbeat / inventory / licence / info jobs | Worked, but a Windows licence scan was dispatched as an un-awaited Promise; jobs could overlap; no timeouts on backend calls. | Fixed: awaited, non-overlapping, 60 s timeout, outcome recorded |
| Policy apply (lock/unlock settings, install, task manager, bluetooth) | Errors were swallowed and success always reported, so the backend recorded a device as locked when the registry write had failed. | Fixed: failures propagate; config updated only on success |
| USB-storage lock | Functions were empty but returned success. | Fixed: returns 501 (not implemented) |
| Network lock | The PowerShell pipeline was corrupted (a literal `\vert{}` instead of `|`), so it never ran; had it run it would also disconnect the agent from the server with no remote way to undo it. | Fixed: returns 501 |
| Process "guards" | Killed matching processes by image name across **all** sessions, including the agent's own child processes in session 0. | Fixed: kill by PID in interactive sessions only |
| State restore (`initStates`) | Defined but never called, so process-watcher policies were not re-applied after a restart. | Fixed: called at start |
| Remote desktop | Imported Electron APIs that do not exist under node.exe; could never run from the service. | Removed from the service; returns 501. Deps dropped. |
| Config | Per-user path; whole-body merge from the desktop could overwrite `server`/`device`. | Fixed: machine-wide path, validated writes, safe migration of the device identity |
| Shutdown | No signal handling; watchers and cron left running. | Fixed: graceful stop; single-instance guard (exit code 3 on port clash) |
| Logging | `console.error` with full error objects, no structure. | Fixed: one JSON line per event; no tokens/secrets logged |

## 5. Installer, packaging and lifecycle

Covered in detail in the changelog and the installer commit. Summary:

- Packaging bundles `node-runtime/`, `agent-service/dist/`, `agent-service/node_modules/`
  (without dev packages) and the WinSW host + XML. The service host is fetched at build time and
  checked against a pinned SHA-256.
- Install is per-machine with UAC elevation; registration, start, verification and removal are
  done by `service-control.ps1`, which reports failures so the installer can abort instead of
  reporting a false success.
- Upgrade stops the old service (and any stray user-session agent) before replacing files, then
  installs the new one; config and logs in `%ProgramData%\ITAgent` are preserved.
- Uninstall stops and removes the service and keeps the data directory.

## 6. Known limitations

- SCM registration, UAC prompts, reboot-before-login, service recovery and multi-session
  behaviour were not executed on Windows; they are reasoned from the code and the WinSW contract
  and are listed as "needs Windows verification" in `IT_AGENT_TEST_MATRIX.md`.
- Backend → agent calls remain unauthenticated (restricted only by source address) and over plain
  HTTP; closing that gap needs a coordinated backend change and is recorded as a residual risk,
  not changed here.
- Protocol 2 is not wire-compatible with the previous renderer-`fetch` desktop; desktop and agent
  are shipped together by the same installer, so mixed versions are not a supported state.
