# IT-Agent changelog

Audit and fixes for `it-agent/` (agent-service, desktop, packaging, installer). Companion
documents: `IT_AGENT_AUDIT.md`, `IT_AGENT_COMMUNICATION_CONTRACT.md`,
`IT_AGENT_SECURITY_REPORT.md`, `IT_AGENT_TEST_MATRIX.md`. No `backend/`, `frontend/` or database
change was made for this work.

## Defects fixed

**Service / installer**
- The service never ran as a service: `installer.nsh` registered `node.exe` with `sc.exe create`,
  which cannot host an SCM service; monitoring relied on a copy the desktop spawned as the user.
  → WinSW now hosts node.exe as `ITAgentBackgroundService` (automatic start, recovery actions).
- Per-user install put a LocalSystem service's files where a standard user could replace them.
  → per-machine install (Program Files); data in `%ProgramData%\ITAgent` with a restricted ACL.
- The installer ignored every result and could report success with no working service.
  → verifies the service is running; aborts with a message on failure.

**Agent service**
- Policy operations swallowed errors and always returned success. → honest 500/501; config and
  backend state change only on real success.
- USB-lock (empty) and network-lock (broken PowerShell, self-defeating) faked success. → 501.
- Process "guards" killed by image name across all sessions, including the agent's own children.
  → kill by PID in interactive sessions only.
- `initStates` (restore policies after restart) was never called. → called at start.
- Registration gave up if the server was down at boot. → retried on each heartbeat.
- A Windows licence scan ran as an un-awaited Promise; jobs could overlap; backend calls had no
  timeout. → awaited, single-flight, 60 s timeout, outcome recorded.
- No shutdown handling; no single-instance guard. → graceful stop; exit code 3 on port clash.

**Desktop**
- Renderer talked to the agent directly over HTTP. → Electron IPC through the main process.
- Registration merged the whole form body into agent config and reported success before the
  server confirmed. → validated fields only; saved after the server accepts.
- Connection chip reflected only two fetches; the hard-coded username was a real personal name.
  → real service/agent/backend state; username pre-filled from the saved registration.
- Packaged builds spawned their own agent as the user. → rely on the installed service (dev only).

## Security improvements

See `IT_AGENT_SECURITY_REPORT.md` for evidence and severity.
- Local API: per-route access policy (loopback / backend-address / public), browser-originated
  requests refused, JSON body-size limit. Closes the unauthenticated-network-exposure finding.
- `exec-cmd`: backend-only, input-validated, output-capped, process-tree kill on timeout, logged.
- Config writes validated; `server`/`device` cannot be set through `/information`; migration does
  not import a server address from user profiles.
- Dependencies: removed the session-0 remote-desktop code and its stack (`@nut-tree-fork/nut-js`,
  `electron`, `ws`, `node-notifier`, `cors`). `npm audit --omit=dev`: 9 moderate → 0.
- Structured JSON logging; no tokens/secrets logged.

## IPC / protocol changes

- Protocol version 2 (`GET /status`). New: `/status`, `/events` (SSE, loopback). Routes now carry
  access policies. `start-remote`/`block-usbstor`/`block-network` return 501.
- Desktop ↔ agent now goes over Electron IPC (`agent:*` channels) + the main-process HTTP client.
- Backend ↔ agent contract (routes, request bodies, success envelope) is unchanged; the backend
  treats the new 500/501 answers as failures and leaves `device.options` unchanged, which keeps
  the database consistent with the device. Full contract in `IT_AGENT_COMMUNICATION_CONTRACT.md`.

## Permission-related changes

- Service account LocalSystem (kept; justified). Desktop stays `asInvoker`.
- Session-0 UI (notifications, lock screen) moved to the desktop app in the user's session.
- `%ProgramData%\ITAgent` ACL: write for SYSTEM/Administrators, read for Users.
- Install/uninstall of the service requires elevation (NSIS per-machine); desktop runtime does not.

## Files changed

Agent service: `src/index.ts`, `src/api/localServer.ts`, `src/api/access.ts` (new),
`src/api/events.ts` (new), `src/config/agentConfig.ts`, `src/services/backgroundService.ts`,
`src/services/systemService.ts`, `src/utils/apiHelper.ts`, `src/utils/cmdExecutor.ts`,
`src/utils/logger.ts` (new), `src/version.ts` (new), `src/services/remoteService.ts` (removed),
`test/agent.test.js` (new), `package.json`, `scripts/fetch-winsw.mjs` (new),
`service/ITAgentBackgroundService.xml` (new).

Desktop: `src/main/index.ts`, `src/main/agent.ts` (new), `src/main/elevate.ts`,
`src/preload/index.ts`, `src/preload/index.d.ts`, `src/shared/ipc.ts`,
`src/renderer/src/lib/api.ts`, `src/renderer/src/Components/TaskManager/TaskManager.tsx`,
`build/installer.nsh`, `build/service-control.ps1` (new), `package.json`.

## Commands and tests run

- `npm test` (agent-service, node:test): 14/14 pass.
- Desktop ↔ agent IPC integration (real agent build, stubbed Windows collectors): pass.
- `npm run typecheck` (agent + desktop), `eslint` (0 new errors), `electron-vite build`: pass.
- `npm audit --omit=dev` (agent): 0 vulnerabilities.
- `electron-builder --win nsis --x64`: installer built (Wine toolchain); packaged agent starts
  under Wine and enforces access rules; WinSW SHA-256 matches the pin; `service-control.ps1`
  parses under PowerShell 7.
- Regression proof: the original build accepted a browser-origin `exec-cmd` and let `/information`
  overwrite `config.server`.

## Remaining risks / next steps

- Backend → agent authentication and HTTPS (needs a coordinated backend change) — recommended.
- `exec-cmd`: replace free-form commands with a named-operation allow-list — recommended.
- Windows verification still required: SCM registration, UAC, ACL enforcement, reboot-before-login,
  service recovery, install/upgrade/uninstall (procedure in `IT_AGENT_TEST_MATRIX.md`).
- Default backend server is plain HTTP (`http://100.100.155.248:8000`); revisit with F-8.
