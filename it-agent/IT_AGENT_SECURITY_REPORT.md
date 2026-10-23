# IT-Agent security report

Source-code review of `it-agent/` (agent-service, desktop, packaging, installer,
local/backend communication). Severity reflects evidence in the code plus the pre-conditions an
attacker would need; assumptions are stated. All findings were reviewed on a Linux container, so
Windows-specific exploitability is reasoned from the code, not demonstrated on Windows.

Severity: Critical / High / Medium / Low / Informational.

## Summary

| ID | Title | Severity | Status |
|---|---|---|---|
| F-1 | Local API exposed to the network and to web pages, unauthenticated | Critical | Fixed |
| F-2 | Service failed to install correctly; files in a user-writable location | High | Fixed |
| F-3 | Privileged operations reported success on failure | High | Fixed |
| F-4 | Desktop trusted the agent directly from the renderer | Medium | Fixed |
| F-5 | Process-termination guards acted across all sessions | Medium | Fixed |
| F-6 | Config writable/overwritable with no validation | Medium | Fixed |
| F-7 | Vulnerable/unused dependencies | Medium | Fixed |
| F-8 | Backend → agent channel unauthenticated and cleartext | High | Residual (needs backend change) |
| F-9 | `exec-cmd` runs commands as LocalSystem | High | Mitigated (restricted to the backend) |
| F-10 | Hard-coded personal data and cleartext default server | Low | Partially fixed |
| F-11 | PowerShell/argument quoting | Low | Fixed |

## F-1 — Local API exposed to the network and to web pages (Critical, fixed)

**Evidence (before):** `createLocalServer` enabled `cors()` with no origin restriction and bound
to `0.0.0.0:54321`; no route checked the caller. The router exposed privileged operations
(system policy changes, command execution, screen lock) and data (full inventory, installed apps,
config).

**Impact:** Any host that could reach the device on TCP 54321 could invoke those operations
against a LocalSystem service. Because CORS was `*` and no origin/same-site check existed, a web
page the user merely visited could also drive the API from the browser (cross-site request /
DNS-rebinding class). This is the most serious finding.

**Fix:** Each route declares an access policy — loopback (desktop), configured-backend-address, or
public (health only). Requests carrying browser markers (`Origin` / `Sec-Fetch-Site`) are refused
on every route. Added a JSON body-size limit and a 404 default. Verified by tests (browser
headers → 403; non-backend source → 403 on hooks and data routes; health stays open) and against
the packaged build under Wine.

**Residual:** backend-address matching is not authentication (see F-8).

## F-2 — Service installation and file location (High, fixed)

**Evidence (before):** `installer.nsh` created the service with `sc.exe create` pointing at
`node.exe`, which cannot act as an SCM service (fails with error 1053), and did not check the
result. The app was installed per-user, so the privileged service's files lived where a standard
user could replace them; the generated service command line was unquoted.

**Impact:** The intended background service did not run (monitoring depended on a user-session
copy the desktop spawned); and had a LocalSystem service run from a user-writable path, a standard
user could have replaced the executed files — a local privilege-escalation pattern.

**Fix:** WinSW hosts node.exe as the service; per-machine install into Program Files; config/logs
in `%ProgramData%\ITAgent` with an ACL granting write only to SYSTEM and Administrators and
read to Users; quoted paths in the service definition. The installer verifies the service is
running and aborts with a message on failure instead of reporting success.

## F-3 — Privileged operations reported success on failure (High, fixed)

**Evidence (before):** the policy functions wrapped their registry/service calls in
`try { … } catch (e) {}` and always returned 200. The backend records `device.options` from that
success, so the database said a device was locked when the change had not applied.

**Fix:** failures propagate as HTTP 500/501; config and the backend state change only on a real
success. USB-lock (never implemented) and network-lock (broken and self-defeating) now return 501.

## F-4 — Desktop trusted the agent from the renderer (Medium, fixed)

**Evidence (before):** the renderer called `http://localhost:54321` directly; the CSP allowed that
origin.

**Impact:** widened the agent's browser-reachable surface and coupled a privileged local service
to renderer-controlled requests.

**Fix:** the renderer uses `window.agent` (Electron IPC, sender-checked); the main process is the
only agent client; the CSP no longer allows the agent origin. The agent additionally refuses
browser-originated requests (F-1), so this holds even if the CSP were bypassed.

## F-5 — Process-termination guards acted across all sessions (Medium, fixed)

**Evidence (before):** the policy watchers parsed `tasklist` and ran `taskkill /IM <name>`, which
terminates every process of that name in every session — including the agent's own child
processes in session 0 (cmd.exe for exec-cmd, cscript.exe for licence scans).

**Fix:** parse `tasklist /FO CSV`, keep the session column, and terminate by PID only in
interactive sessions, never session 0 or the agent's own PID. Covered by a unit test.

## F-6 — Config writable/overwritable with no validation (Medium, fixed)

**Evidence (before):** `/information` merged the entire request body into the config file, so a
caller could set `server` or `device`; config lived in a user-writable per-user path.

**Impact:** redirecting `server` points the agent (and its uploads and command source) at an
attacker-chosen host.

**Fix:** `/information` accepts only username/factory/part, validated; `server`/`device` cannot be
set through it; config moved to the restricted machine-wide directory; reads reject non-object
JSON; migration only imports a server value from the SYSTEM-profile copy, not user profiles.

## F-7 — Dependencies (Medium, fixed)

**Evidence:** `npm audit --omit=dev` reported 9 moderate advisories, all from `@nut-tree-fork/*`,
`jimp`/`file-type`, and `node-notifier`→`uuid` — pulled in by the remote-desktop feature and the
old notifier.

**Fix:** removing the session-0 remote-desktop code let me drop `@nut-tree-fork/nut-js`,
`electron`, `ws`, `node-notifier` and `cors` from the service. `npm audit --omit=dev` is now clean
(0 vulnerabilities). The desktop had 0 production advisories and is unchanged dependency-wise.

## F-8 — Backend → agent channel unauthenticated and cleartext (High, residual)

**Evidence:** the agent authorises backend hook calls by source address only; traffic is plain
HTTP. The backend sends no credential (unchanged, out of scope to change unilaterally).

**Impact:** a host sharing or spoofing the backend's source address on the LAN could invoke hooks.
Source-address checks are a reduction of surface, not authentication.

**Recommendation:** add a shared secret or signed request between backend and agent, and move to
HTTPS. Requires a coordinated backend change; documented, not implemented. Mitigated meanwhile by
F-1 (loopback/backend-only) and `hookAllowedSources` for known deployments.

## F-9 — `exec-cmd` runs as LocalSystem (High, mitigated)

**Evidence:** `/hook/exec-cmd` runs a backend-supplied command line through `cmd.exe` as the
service account. This is remote administration by design. The blacklist (`format`, `shutdown`, …)
is substring-based and does not constrain an adversary.

**Mitigation applied:** the route is backend-only (F-1) and refuses browser requests; input is
length-limited and validated; output is capped; the process tree is killed on timeout; calls are
logged. The command capability itself is retained because the product depends on it.

**Recommendation:** replace the free-form command with an allow-list of named operations, and add
backend→agent authentication (F-8). Documented as the intended direction.

## F-10 — Hard-coded personal data and cleartext default server (Low, partial)

**Evidence:** the registration form defaulted the username to a real personal name; the default
`server` is `http://100.100.155.248:8000` (plain HTTP) in both the agent and the committed config
defaults.

**Fix (partial):** the username now pre-fills from the device's saved registration instead of a
hard-coded name. The default server address is unchanged (changing it needs deployment input) and
is flagged for HTTPS under F-8. Note: `backend/.env` committing secrets was raised in the earlier
backend audit.

## F-11 — Argument/quoting (Low, fixed)

**Evidence:** `relaunchAsAdmin` interpolated paths into a single-quoted PowerShell string without
escaping; `exec-cmd` passed the command to `cmd.exe` without the `/d /s` hardening.

**Fix:** PowerShell single-quote escaping; `cmd.exe /d /s /c "<cmd>"` with verbatim arguments and
`windowsHide`.

## Tests performed

- `npm test` in agent-service (node:test, 14 cases): access policies, browser-request refusal,
  input validation, honest failure codes, event delivery, session-aware process parsing, config
  migration. All pass.
- Desktop ↔ agent IPC integration (Node, real agent build, stubbed Windows collectors): service
  up/down, register validation + concurrency, event notification/lock delivery, restart
  reconnect, timeout. All pass.
- Confirmed the pre-fix behaviour by running the **original** committed build: browser-origin
  `exec-cmd` was accepted (CORS `*`), and `/information` from a foreign origin overwrote
  `config.server`.
- Packaged Windows installer built with electron-builder; agent started from the shipped node.exe
  under Wine and enforced the new access rules.

## Residual risks / not verified

- F-8 (backend auth), F-9 (command allow-list): design changes left as recommendations.
- No Windows host was available: SCM registration, UAC, ACL enforcement, reboot and service
  recovery are reasoned from code and need a Windows verification pass (`IT_AGENT_TEST_MATRIX.md`).
