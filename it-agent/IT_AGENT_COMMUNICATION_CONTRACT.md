# IT-Agent communication contract

Applies to agent protocol **2** (`GET /status → protocolVersion`), shipped by the desktop
installer together with the desktop app. Source of truth:
`apps/agent-service/src/api/localServer.ts` (routes), `apps/agent-service/src/api/access.ts`
(who may call), `apps/agent-service/src/api/events.ts` (event stream),
`apps/desktop/src/main/agent.ts` (desktop client), `apps/desktop/src/shared/ipc.ts` (types).

## 1. Transports

| Link | Transport | Notes |
|---|---|---|
| Desktop renderer → desktop main | Electron IPC (`ipcRenderer.invoke`), channels `agent:*` | Sender checked (`fromMainWindow`). Renderer has no network access to the agent (CSP `connect-src 'self'`). |
| Desktop main → agent | HTTP/1.1 + JSON on `127.0.0.1:54321` | Plain Node `http` client, no `Origin` header. |
| Agent → desktop main | Server-Sent Events, `GET http://127.0.0.1:54321/events` | One stream per desktop session; reconnect with backoff 2 s → 30 s. |
| Backend → agent | HTTP/1.1 + JSON on `<device default IPv4>:54321` | Backend uses axios from the server host. Unauthenticated (backend unchanged); restricted by source address. |
| Agent → backend | HTTP(S) to `config.server` (`api-public/*`) | Default `http://100.100.155.248:8000` (plain HTTP). 60 s timeout. |
| Desktop main → Windows SCM | `sc.exe query ITAgentBackgroundService` | Read-only, works for standard users. |

The agent listens on **all interfaces** (`0.0.0.0:54321`) because the backend connects to the
device's LAN address. Access is therefore enforced per route (§3).

## 2. Envelope and errors

Every HTTP response (except `/events`) is JSON:

```json
{ "success": true,  "result": <any>, "message": "<text>", ...extra }
{ "success": false, "result": null,  "message": "<text safe to show>", "error": "<CODE>" }
```

| HTTP | `error` | Meaning | Desktop `AgentErrorCode` |
|---|---|---|---|
| 200 | – | success | – |
| 400 | `VALIDATION_FAILED` | bad input, malformed JSON | `VALIDATION_FAILED` |
| 403 | `ACCESS_DENIED` | caller not allowed / browser request | `ACCESS_DENIED` |
| 404 | – | unknown endpoint | `AGENT_ERROR` |
| 409 | `NO_DESKTOP_SESSION` | lock-screen with no desktop connected | `AGENT_ERROR` |
| 413 | – | body over 256 KB | `VALIDATION_FAILED` |
| 500 | `OPERATION_FAILED` | operation failed on the device (message has the reason) | `AGENT_ERROR` |
| 501 | `NOT_SUPPORTED` | operation not available in this agent | `NOT_SUPPORTED` |
| 502 | `OPERATION_FAILED` | agent could not reach / was refused by the server | `SERVER_ERROR` |

Desktop-only codes: `UNREACHABLE` (connection refused/reset: service not running), `TIMEOUT`,
`BUSY` (a registration is already running).

The desktop IPC layer never rejects for agent problems; it resolves
`AgentResult<T> = { ok: true, data, message? } | { ok: false, error: { code, message } }`.

## 3. Access policies

| Policy | Allowed callers |
|---|---|
| `local` | Loopback (`127.0.0.0/8`, `::1`) |
| `backend` | Addresses of `config.server`'s host (IP literal, or DNS lookup cached 5 min) and entries of `config.hookAllowedSources` (IPv4/IPv6 address or IPv4 CIDR). Loopback only if the server itself is on this machine. |
| `any` | Everyone |

Global rules (all routes): requests carrying `Origin` or `Sec-Fetch-Site` (i.e. made by a web
browser) → 403. JSON body limit 256 KB. Unknown route → 404.

> If the backend reaches agents from an address other than the one in `config.server` (NAT,
> proxy, second NIC), add it to `hookAllowedSources` in `%ProgramData%\ITAgent\config.json`.
> Denied calls are logged as `access.denied` with the source address.

## 4. Operations

Timeouts: desktop values are enforced by `apps/desktop/src/main/agent.ts`; backend values are
those currently set in `backend/controllers/appControllers/deviceController/*` (most hook calls
have **no** timeout; recommended 10 s).

### 4.1 Desktop ↔ agent

| Operation | Direction | Request | Response `result` | Auth | Timeout | Failure handling | Implementation |
|---|---|---|---|---|---|---|---|
| IPC `agent:status` → `GET /status` | D→S | – | `AgentStatusInfo`: `protocolVersion`, `agentVersion`, `pid`, `startedAt`, `configReadable`, `device{registered,id}`, `registration{username,factory,part}`, `backend{server,lastHeartbeatAt,lastSuccessAt,lastError,lastErrorAt}`, `policies{…}`, `desktopSessions` | local | 5 s | Combined with SCM state into `AgentOverview`; UI polls 15 s and on reconnect | `localServer.ts` `/status`; `agent.ts getOverview` |
| IPC `agent:factories` → `GET /factory` | D→S→backend | – | `[{_id, name, …}]` (always an array) | local | 20 s | `SERVER_ERROR` when the server fails | `/factory`; `listFactories` |
| IPC `agent:parts` → `GET /part` | D→S→backend | – | `[{_id, name, …}]` | local | 20 s | as above | `/part`; `listParts` |
| IPC `agent:register` → `POST /information` | D→S→backend | `{ username: string 1-100, factory?: ObjectId, part?: ObjectId }` (other fields ignored) | `{ device: ObjectId }` | local | 180 s (collects full inventory) | One at a time (`BUSY`); config written only after the server accepted | `/information`; `register` |
| IPC `agent:recover` → `GET /recover` | D→S→backend | – | `{ found, saved?, mac, username?, factory?, part? }` | local | 20 s | Recovers a prior registration by this machine's MAC (`api-public/device/update-info-agent/:mac`), writes it to `config.json`, and returns it to prefill the form; a MAC the server has never seen is `found:false` (not an error) | `/recover`; `agent.ts recoverInfo` |
| `GET /usb/scan` | D→S | – | `{ devices: [{ usbId, name, manufacturer, serial, computer }] }` | local | 5 s | Currently-plugged unauthorized USB storage; the desktop polls this (~8 s) and prompts, so a prompt shows even if the SSE push is not delivered | `/usb/scan`; `agent.ts scanUsb` → `usbService.listUnauthorized` |
| `POST /usb/request` | D→S→backend | `{ usbId, requestedBy? }` | `{ status }` | local | 20 s | USB approval request; forwards to the backend scoped to this machine, never grants access | `/usb/request`; `agent.ts requestUsb` → `usbService.submitUsbRequest` |
| `GET /config` | D→S | – | full `config.json` | local | – | – (not used by the desktop UI) | `/config` |
| `POST /system` | D→S | object of `systeminformation` selectors | `si.get()` result | local | – | 400 if not an object (not used by the UI) | `/system` |
| `GET /events` | S→D | – | SSE stream (§5) | local | none (stream) | Reconnect 2→30 s; max 16 subscribers (503) | `events.ts`; `startAgentEvents` |
| `sc query` | D→SCM | – | `running/stopped/start_pending/stop_pending/paused/not_installed/unknown` | – | 5 s | `unknown` | `getServiceState` |

### 4.2 Backend → agent

| Operation | Request | Response | Auth | Notes |
|---|---|---|---|---|
| `GET /ping` | – | message | any | health check |
| `GET /systeminformation` | – | `si.get(SYSTEM_OBJECT)` | backend | |
| `GET /installed-apps` | – | installed programs | backend | |
| `GET /tracking` | – | full inventory + config + office + windows licence | backend | used by backend cron |
| `POST /hook/violation` | `{ message: string }` (≤500 chars used) | `delivered: <n desktops>` | backend | 200 even with 0 desktops (`delivered: 0`) |
| `POST /hook/block-setting` / `unblock-setting` | – | `delivered` | backend | 500 with reason if the registry change fails |
| `POST /hook/block-install` / `unblock-install` | – | `delivered` | backend | |
| `POST /hook/block-task-manager` / `unblock-task-manager` | – | `delivered` | backend | |
| `POST /hook/block-bluetooth` / `unblock-bluetooth` | – | `delivered` | backend | |
| `POST /hook/block-usbstor` / `unblock-usbstor` | – | **501** | backend | never implemented (previously a false 200) |
| `POST /hook/block-network` / `unblock-network` | – | **501** | backend | disabled: would cut the agent off with no remote undo |
| `POST /hook/lock-screen` | – | 200 `delivered`, or **409** if no desktop | backend | not called by the current backend |
| `POST /hook/exec-cmd` | `{ cmd: string ≤4000, cwd?: absolute dir, timeout?: ms 1000–120000 }` | `{ stdout, stderr, exitCode, truncated }` (1 MB cap per stream) | backend | runs `cmd.exe /d /s /c` as **LocalSystem**; blacklist is not a security control |
| `POST /hook/start-remote` | – | **501** | backend | remote desktop cannot run in session 0 |
| `POST /hook/stop-remote` | – | 200 | backend | no-op |

The backend treats any non-`success` answer (or HTTP error) as a failure and does **not** update
`device.options` — so the new 500/501 answers keep the database consistent with the device.

### 4.3 Agent → backend (unchanged)

`api-public/device/create` (registration, retried on each heartbeat until it succeeds),
`device/heartbeat/:id` (every 5 min and at start), `device/inventory/:id` (:10 and :40, only
when the inventory hash changes), `device/license/:id` (daily), `device/update-info-agent/:mac`
(every 5 min), `factory/listAll`, `part/listAll`. Jobs never overlap themselves.

## 5. Events (agent → desktop)

```
retry: 5000

id: 7
event: notification
data: {"type":"notification","title":"Cảnh báo phần mềm vi phạm","message":"…"}

id: 8
event: lock-screen
data: {"type":"lock-screen"}

id: 9
event: status
data: {"type":"status","reason":"stopping"}

id: 10
event: usb-unauthorized
data: {"type":"usb-unauthorized","usbId":"2385_5734_SER123","name":"Kingston DataTraveler","manufacturer":"Kingston","serial":"SER123","computer":"ENG-WS-01"}
```

Keep-alive comment every 25 s. Every connected desktop (one per logged-in Windows session)
receives every event: notifications are shown in each session; `lock-screen` locks each
session that has the desktop running. Events are not queued for desktops that connect later.

## 6. Lifecycle and compatibility

* **Start order:** the desktop retries the event stream with backoff and polls `/status`, so it
  works whether the service starts before or after it. The UI distinguishes "service not
  installed / stopped / starting / running but not answering / server unreachable / monitoring".
* **Service restart:** desktop sees the stream end → reconnects; in-flight IPC calls resolve with
  `UNREACHABLE`/`TIMEOUT` (no retry for registration — the user retries).
* **Single instance:** a second agent process exits with code 3 (`EADDRINUSE`).
* **Versions:** desktop and agent ship in the same installer. Protocol 2 desktops need an agent
  that serves `/status` and accepts requests without `Origin`; protocol 1 desktops (renderer
  `fetch`) are refused by a protocol 2 agent (browser request) — mixed versions are not supported.
  The backend contract is unchanged (same routes, request bodies and success envelope).

## 7. Recommendations

1. Authenticate backend → agent calls (shared secret or signed request; needs a backend change).
   Source-address checks do not protect against hosts that share the backend's address.
2. Move backend ↔ agent traffic to HTTPS.
3. Add timeouts (10 s) to the backend's agent calls; several have none.
4. Remote desktop: implement in the desktop app (user session) with explicit user consent.
