# IT-Agent test matrix

Environment: Linux container, Node 22 (tests) / bundled Node 20 (packaged agent), Wine 9 for the
Windows binaries. **No Windows host was available**, so anything depending on the Service Control
Manager, UAC, Windows sessions or a reboot is marked *Blocked (needs Windows)* with the reasoning.

Automated suites:
- `apps/agent-service` → `npm test` (node:test, 14 cases).
- Desktop ↔ agent IPC integration harness (scratchpad; real agent build, Windows-only collectors
  stubbed) — reproducible, not committed.

Status: Pass / Fail / Blocked / N/A.

## A. Integration scenarios

| # | Scenario | Precondition | Steps | Expected | Actual | Status |
|---|---|---|---|---|---|---|
| 1 | Desktop starts, service running | agent up | `getOverview` | service `running`, api ok, protocol 2 | as expected (IPC harness) | Pass |
| 2 | Desktop starts, service stopped | agent down | `getOverview` | api error `UNREACHABLE`, UI "not answering" | as expected | Pass |
| 3 | Service starts after desktop | stream started first | start agent | stream connects, `onConnectionChange(true)` | reconnected within backoff | Pass |
| 4 | Service stops unexpectedly | stream connected | SIGINT the agent | `onConnectionChange(false)` | as expected | Pass |
| 5 | Service restart during use | stream connected | kill + restart agent | disconnect then reconnect | observed `[true,…,false,true]` | Pass |
| 6 | Desktop closes/reopens | — | `stopAgentEvents`/restart | clean teardown, new stream | as expected | Pass |
| 7 | IPC/agent unavailable | agent down | registration/list calls | typed `UNREACHABLE` result, no throw | as expected | Pass |
| 8 | IPC interrupted then restored | — | kill mid-run, restart | later calls succeed | as expected | Pass |
| 9 | Request timeout | agent accepts, never replies | `getOverview` against a hung socket | `TIMEOUT` after ~5 s | 5002 ms, `TIMEOUT` | Pass |
| 10 | Service returns an error | server 500 | `register` | `SERVER_ERROR` (502), config unchanged | as expected | Pass |
| 11 | Malformed/partial response | — | missing `result` / bad JSON | array-returning routes yield `[]`; bad JSON → error result | as expected | Pass |
| 12 | Rapid duplicate clicks | — | two `register` at once | second → `BUSY`, one upload | as expected | Pass |
| 13 | Concurrent requests | — | parallel list + status | both resolve independently | as expected | Pass |
| 14 | Outdated response | — | (desktop) single-flight per call | n/a by design (no stale overwrite) | reasoned | N/A |
| 15 | Invalid/unauthorized request to service | foreign source / browser headers | hooks + data routes | 403 | as expected (unit tests) | Pass |
| 16 | Standard user needs elevation | — | desktop runs asInvoker; privileged work in the service | no UAC for normal UI | reasoned from code | Blocked (needs Windows) |
| 17 | Offline / backend unavailable | agent up, no server | jobs run | failure recorded in `/status.backend.lastError`, retried | logged under Wine (`job.failed heartbeat`) | Pass (Linux/Wine) |
| 18 | Windows restart, service auto-starts | installed | reboot | service `Automatic`, starts before login | WinSW `startmode Automatic`; not executed | Blocked (needs Windows) |
| 19 | User logout / session switch | multi-session | lock/notify event | delivered per connected session; no cross-user leak (loopback-only stream) | reasoned | Blocked (needs Windows) |
| 20 | Desktop/service version differ | — | protocol 2 both sides | compatible; mixed versions unsupported | documented | N/A |

## B. Security checks (automated on Linux)

| # | Check | Expected | Status |
|---|---|---|---|
| B1 | Browser-origin request to any route | 403 `ACCESS_DENIED` | Pass |
| B2 | Non-backend source to a hook / data route | 403 | Pass |
| B3 | `hookAllowedSources` admits an extra CIDR | allowed | Pass |
| B4 | `/information` rejects non-username fields / bad ids | 400 | Pass |
| B5 | `/information` cannot set `server`/`device` | ignored; config keeps server | Pass |
| B6 | Oversized / malformed body | 413 / 400 | Pass |
| B7 | Unsupported policies (USB, network, remote) | 501, not false success | Pass |
| B8 | `exec-cmd` validation (empty, blacklist, bad cwd, length) | 400 / rejected | Pass |
| B9 | Session-aware process parsing keeps session 0 out | verified | Pass |
| B10 | Config migration takes device id but not a user-profile server | verified | Pass |
| B11 | Invalid config file not overwritten | verified | Pass |
| B12 | `npm audit --omit=dev` (agent-service) | 0 vulnerabilities | Pass |
| B13 | Original build accepted a browser-origin exec-cmd (regression proof) | reproduced | Pass |

## C. Packaging / lifecycle

| # | Check | Expected | Status |
|---|---|---|---|
| C1 | `electron-builder --win nsis --x64` | installer built; makensis compiled installer + uninstaller with the hooks | Pass (Wine toolchain) |
| C2 | Packaged layout matches the service XML (`node-runtime`, `agent-service/dist`, `service/`) | present; dev packages excluded | Pass |
| C3 | WinSW host SHA-256 matches the pin | `31dca0d9…aabf` | Pass |
| C4 | Shipped node.exe runs the agent | `/ping`, `/status` OK under Wine; browser request refused | Pass (Wine) |
| C5 | `service-control.ps1` parses | PowerShell 7 parser: 0 errors; ASCII-only | Pass |
| C6 | Agent typecheck / desktop typecheck + lint + build | clean | Pass |
| C7 | Fresh install registers + starts the service | — | Blocked (needs Windows) |
| C8 | Install over an older/running service | stop + replace + re-register | Blocked (needs Windows) |
| C9 | Install without admin rights | NSIS elevation prompt; clear failure if declined | Blocked (needs Windows) |
| C10 | Failed service install aborts setup | non-zero exit, message, no false success | reasoned from `installer.nsh`; Blocked (needs Windows) |
| C11 | Service crash → recovery | WinSW restart 10 s/60 s/5 min | Blocked (needs Windows) |
| C12 | Uninstall removes service, keeps data | — | Blocked (needs Windows) |

## Manual Windows verification procedure (for the blocked rows)

1. Build on Windows: `cd apps/desktop && npm run build:win`. Run the installer as a standard user
   → expect a UAC prompt; decline → expect a clear failure, no partial install.
2. Accept elevation → `sc query ITAgentBackgroundService` shows `RUNNING`, `START_TYPE AUTO_START`;
   `%ProgramData%\ITAgent\logs\install.log` ends with success.
3. `icacls "%ProgramData%\ITAgent"` → write only for `SYSTEM` and `Administrators`.
4. Open the desktop → status shows "monitoring"; stop the service (`sc stop …`) → status flips to
   "service stopped" within ~15 s; start it → reconnects.
5. Reboot without logging in; after boot `sc query` shows `RUNNING` and the backend receives a
   heartbeat. Then log in → the desktop connects.
6. `taskkill /F` the hosted node.exe → WinSW restarts it per the recovery schedule.
7. Install a second time over the running service → succeeds, device identity in
   `config.json` preserved.
8. Uninstall → service gone from `sc query`, `%ProgramData%\ITAgent` retained.
9. From another LAN host, `POST http://<device-ip>:54321/hook/exec-cmd` → 403.
