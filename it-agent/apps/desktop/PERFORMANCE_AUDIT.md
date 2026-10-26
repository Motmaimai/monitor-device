# Desktop app — startup-to-tray & performance audit

Scope: `it-agent/apps/desktop` (Electron + electron-vite, React 19 renderer).
Based on reading the actual source, not assumptions. Findings marked
**confirmed** are read directly from code; those marked **needs profiling**
are hypotheses that require measurement on a real Windows host.

---

## A. Architecture overview

**Processes**
- **Main** (`src/main/*.ts`) — Node/Electron. Owns the `BrowserWindow`, the
  tray, settings persistence, all `systeminformation` access, the sensor /
  CPU-clock bridges, the agent client, and the auto-updater. The renderer is
  fully sandboxed (`contextIsolation: true`, `sandbox: true`, `nodeIntegration:
  false`) and reaches the OS only through the preload bridge.
- **Preload** (`src/preload/index.ts`) — the single IPC surface
  (`sysapi`, `updater`, `agent`); every call is one explicit method, each
  subscription returns an unsubscribe function.
- **Renderer** (`src/renderer/**`) — React UI. Live telemetry flows in through
  one `onStats` push and is fanned out with `useSyncExternalStore`
  (`lib/live.ts`) so only subscribed components re-render.

**Startup with Windows**
- The login item is registered via `app.setLoginItemSettings({ openAtLogin,
  args: ['--hidden'] })` (`applyLoginItem`), gated by the `launchAtStartup`
  setting.
- On an auto-start the process sees `--hidden` → `launchHidden = true` →
  **no splash is created** and the main window is created with `show: false`
  and never revealed (the splash-fallback reveal is guarded by
  `if (splashWindow)`, which is null on a hidden start). Result: silent to tray,
  no window flash.
- A single-instance lock (`requestSingleInstanceLock`) routes a second launch
  to `second-instance → showMainWindow()`.

**Tray & window**
- Tray: Open / Check for Updates / Quit, left-click toggles the window.
- Close button: with `closeToTray` (default on) and a tray present, the window
  hides instead of quitting; otherwise it closes. `minimizeToTray` (default on)
  hides on minimize. `Quit` sets `isQuitting` and calls `app.quit()`;
  `before-quit` tears down every timer/stream/tray.

**Desktop ↔ agent-service / backend**
- The desktop does **not** talk to the backend directly. Device monitoring and
  server sync are done by the separate Windows service
  `ITAgentBackgroundService` (apps/agent-service). The desktop is a local UI +
  control client that talks to the agent over loopback HTTP (`127.0.0.1:54321`)
  and keeps a Server-Sent-Events `/events` stream open for push notifications
  and lock-screen commands, with single-flight reconnect backoff 2 s → 30 s.
- **Consequence for this audit:** slowing the desktop's *local* UI polling does
  not reduce device-monitoring accuracy — that is the service's job, untouched
  here.

**Important background jobs**
- Main telemetry poll (`startPolling`).
- Sensor bridge (`sensors.ts`, long-lived PowerShell, 3 s cadence, Windows).
- CPU-clock bridge (`cpuclock.ts`, long-lived `typeperf -si 2`, Windows).
- Agent SSE stream + reconnect (`agent.ts`).
- One-shot: update check at launch (packaged), splash fallback timer.

---

## B. Findings

| Priority | File / module | Finding | Impact | Proposed fix | Status |
|---|---|---|---|---|---|
| High | `main/index.ts` `startPolling` | Runs the full `getDynamic()` and pushes `statsUpdate` to the renderer every `refreshMs` (default **2 s**) **even when the window is hidden in the tray**. For an app designed to live in the tray this is the dominant idle cost (main-process SI work + a hidden renderer re-rendering charts). | CPU wasted continuously while idle in tray | Visibility-aware cadence: foreground = `refreshMs`; background (hidden/minimized) = 15 s. Only `webContents.send` when the window is actually visible. Tray tooltip + threshold notifications still run. | confirmed |
| High | `main/sysinfo.ts` `getDynamic` | Calls `si.cpu()` **every poll** purely for `brand` + base `speed`, which are static for the session. | Repeated expensive WMI/sys call every 2 s | Fetch once and cache (`getCpuBase`). | confirmed |
| Medium | `main/sysinfo.ts` `getDynamic` | Calls `si.cpuTemperature()` **every poll** although the `sensors.ts` stream already supplies `cpuTemp` on most Windows machines (LHM/ACPI); the SI value is only a fallback. On Windows `si.cpuTemperature()` shells out and is slow. | Redundant expensive call every poll | Call only when `sensors.cpuTemp == null`. | confirmed |
| Medium | `main/sysinfo.ts` `getDynamic` | Calls `si.fsSize()` **every poll**; volume capacity changes slowly. | Repeated disk/WMI enumeration every 2 s | Cache with a 30 s TTL. | confirmed |
| Medium | `main/sysinfo.ts` `getDynamic` | Calls `si.cpuCurrentSpeed()` **every poll** although the `typeperf`-derived `liveCpuGHz` is the primary source on Windows and the SI call is only a fallback. | One extra call per poll | Call only when `liveCpuGHz` returns null. | confirmed |
| Medium | `renderer/.../TaskManager.tsx` (processes poll, ~L544) | `setInterval(load, max(refreshMs,3000))` runs `si.processes()` (expensive) with **no single-flight guard** (can overlap if a call runs long) and **keeps polling while the window is hidden**. | Overlapping heavy calls; wasted work in tray | Add a `busy` guard and skip when `document.hidden`. | confirmed |
| Low | `main/index.ts` `startPolling` | `setInterval` with a `busy` flag *drops* ticks when a poll runs long (rather than pacing). | Minor j/itter | Convert to a self-pacing recursive `setTimeout` (also removes overlap by construction). | confirmed (folded into High-1) |
| Low | `main/tray.ts` | Left-click toggles; there is no explicit double-click handler (Scenario 3 asks for double-click → show). | Minor UX | Add `tray.on('double-click', onShowWindow)` (additive). | confirmed |
| Low / note | `main/sensors.ts` (3 s), `main/cpuclock.ts` (2 s) | Long-lived helper processes keep sampling at 2–3 s even when hidden. Each is a *single* process (cheap), and their output feeds the tray tooltip and threshold notifications, so cadence is left unchanged to preserve monitoring accuracy. | Small constant background cost | Left as-is; possible future throttle-when-hidden. | needs profiling |

No memory leaks found: every renderer `setInterval` and IPC subscription in
components is cleaned up on unmount; `lib/live.ts` and the preload bridge are
process-lifetime singletons by design; `before-quit` disposes all main-process
resources.

---

## C. Timer & job inventory

| # | Location | Purpose | Current cadence | Runs when | Overlap risk | Action |
|---|---|---|---|---|---|---|
| 1 | `index.ts` `startPolling` | Live CPU/mem/net/disk → renderer, tray, notifications | `refreshMs` (2 s) | always (incl. hidden) | guarded (drops ticks) | **Change:** 2 s visible / 15 s hidden; recursive `setTimeout`; send to renderer only when visible |
| 2 | `sensors.ts` PowerShell | Temps/fans/power/GPU load | 3 s (`Start-Sleep`) | always (Win) | single process | keep |
| 3 | `cpuclock.ts` `typeperf` | Live turbo clock % | 2 s (`-si 2`) | always (Win) | single process | keep |
| 4 | `agent.ts` SSE `/events` | Push notifications, lock-screen | event-driven; reconnect 2→30 s | always | single-flight | keep |
| 5 | `index.ts` update check | Auto-update | **once** at launch + manual | launch (packaged) | n/a | keep |
| 6 | `index.ts` splash fallback | Reveal if renderer never signals | one-shot 15 s | non-hidden launch | n/a | keep |
| 7 | `TaskManager.tsx` ~L304 | Agent/service status | 15 s + `agent.onChanged` | panel mounted | none | keep |
| 8 | `TaskManager.tsx` ~L544 | Process list (`si.processes`) | `max(refreshMs,3000)` | Processes tab active | **unguarded** | **Change:** busy-guard + skip when `document.hidden` |

---

## D. Proposed scheduling policy

| Task group | Proposed cadence | Rationale | Evidence |
|---|---|---|---|
| Heartbeat / agent connectivity | SSE push (unchanged) + 15 s status poll while the agent panel is open | Connectivity is already event-driven; the poll is a cheap fallback while the panel is visible | confirmed design |
| Dynamic device metrics (CPU/mem/net/disk IO) | **Foreground:** `refreshMs` (default 2 s, min 1 s). **Background (tray/hidden):** 15 s | Live charts need ~1–2 s when visible; in the tray only tray tooltip + threshold notifications consume the data, and the notification debounce is 60 s, so 15 s still catches breaches comfortably | proposed, needs profiling for the exact background value |
| Static hardware metadata (CPU brand/base clock, FS capacity) | Cache; FS refresh ≥ 30 s | These change rarely or never within a session | confirmed |
| Backend synchronization | unchanged (owned by agent-service) | Out of desktop scope | confirmed |
| Agent-service status | 15 s + events (unchanged) | Already reasonable | confirmed |
| Update checking | launch + manual (unchanged) | No evidence periodic checks are needed | confirmed |
| UI refresh | push-driven via `useSyncExternalStore` (unchanged) | Already optimal | confirmed |
| Retry / reconnect | SSE backoff 2 s → 30 s, single-flight (unchanged) | Correct already | confirmed |

The 15 s background value is an engineering proposal, not a measured optimum;
it is a named constant (`BACKGROUND_REFRESH_MS`) so it can be tuned.

---

## E. Implementation checklist

Files changed in this pass:
- `src/main/index.ts` — visibility-aware, self-pacing poll loop; push to
  renderer only when visible; run tray/notify regardless of window state;
  re-sample immediately on reveal.
- `src/main/sysinfo.ts` — cache CPU base info; FS size 30 s cache; call
  `si.cpuTemperature()` / `si.cpuCurrentSpeed()` only as fallbacks.
- `src/main/tray.ts` — add double-click → show.
- `src/renderer/src/Components/TaskManager/TaskManager.tsx` — single-flight
  guard + pause process polling while `document.hidden`.

Compatibility / risk:
- No IPC channel, agent protocol, settings schema, or DB change. `getDynamic`'s
  return shape is unchanged.
- Non-Windows/dev: with no sensor/typeperf stream, the fallbacks (`si.cpu*`)
  still fire exactly as before, so dev behavior is preserved.
- Background cadence only affects the *local* UI poll; device monitoring (the
  agent service) is untouched.

Testing: `npm run typecheck`, `npm run lint`, `electron-vite build`, plus the
manual Windows checklist in the final report (auto-start hidden, tray, reopen,
single instance, timer non-duplication, no overlap, agent connectivity,
quit cleanliness).
