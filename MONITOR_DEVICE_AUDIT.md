# Monitor Device — Frontend / API Audit

Scope: `frontend/` (monitoring UI) and the parts of `backend/` it calls. Everything below was
verified by reading the code in this repository; nothing was inferred from other projects.
No database could be reached from the audit environment, so response shapes were derived
from the handlers and schemas, not from live responses.

## 1. Architecture

| Layer | Stack (verified) |
|---|---|
| Frontend | React 18, Vite 4, antd 5 + `@ant-design/pro-components`, Redux (thunk) + per-module React contexts, axios, react-router 6, `@ant-design/plots` (installed, unused by monitoring pages), ExcelJS export |
| Backend | Express 4, Mongoose 8 (MongoDB), JWT auth (`isValidAdminToken`), role table in `middlewares/permission.js`, node-cron jobs in `cron.js` |
| Agents | Electron/Node agents post to `/api-public/*` (`device/create`, `device/heartbeat/:id`, `device/status/:id`, …). They do **not** call any `/api/device/*` endpoint. |

Request flow: page → `request.*` helper (`frontend/src/request/request.js`, axios, token header,
`successHandler`/`errorHandler` notifications) → `/api/<entity>/<action>` →
`isValidAdminToken` → `hasPermission(...)` → controller under
`backend/controllers/appControllers/deviceController/`.

### Device status (how "online" really works)

* Agents call `POST /api-public/device/heartbeat/:id` → sets `isOnline = <body.online>` and `lastSeen = now`.
* `cron.js › checkDeviceOnlineStatus` runs every 2 min (setting `check_device_online`) and sets
  `isOnline = false` where `lastSeen < now − 10 min` (`OFFLINE_TIMEOUT`).
* Device table (`utils/helpers.js › statusDevice`) shows online only if `isOnline && now − lastSeen ≤ 10 min`.
* Dashboard (`summary-status`), device-list counters (`summary-count`), the `isOnline` list filter
  and the Excel export used the **raw** `isOnline` flag.

So the same device could be "online" on the dashboard and "offline" in the table for up to the
cron interval (longer if the cron is stopped or reconfigured). This is the main data-correctness defect.

## 2. Frontend route inventory

| Route | Role | Purpose | Classification |
|---|---|---|---|
| `/` | admin | Fleet dashboard (`DashboardModule`) | Monitoring overview |
| `/device` | admin, tracker | Device inventory (`MonitorPanelModule/DataTable`) with factory/part tree | Inventory |
| `/device/monitor/:id` | admin | Device detail: KPIs, console, remote viewer, policy toggles, system tabs | Device detail |
| `/device/history/:id` | admin | Snapshot history + change detection | History |
| `/device/create`, `/device/update/:id` | admin | Device record edit | Admin form |
| `/software-device` | admin, tracker | Fleet software inventory + violation level | Fleet inventory / report |
| `/office-device` | admin, tracker | Office licences per device | Fleet inventory / report |
| `/windows-device` | admin, tracker | Windows licence/edition per device | Fleet inventory / report |
| `/service-device` | admin | Windows services across fleet | Fleet inventory / report |
| `/software-check`, `/usb-while-list`, `/tool-version`, `/factory`, `/part` | admin | Reference-data CRUD | Settings |
| `/audit-log` | admin | Audit trail | Admin |
| `/admin`, `/employee`, `/settings*`, `/email*`, `/profile` | admin | ERP template pages | Out of monitoring scope |
| `/tracking` | both | Lightweight device lookup | Inventory (secondary) |
| `/login`, `/logout`, `*` | – | Auth / 404 | – |

## 3. API integration matrix (monitoring scope)

| Frontend page | API endpoint | Method | Parameters | Response fields used | Backend handler | Issues | Proposed action |
|---|---|---|---|---|---|---|---|
| Dashboard | `device/summary-status` | GET | – | `online`, `offline` | `summaryStatus.js` | Raw `isOnline`; devices with `isOnline` null counted in neither bucket | Use shared status definition; `offline = total − online`; add `total` |
| Dashboard | `device/summary-alert` | GET | – | `hostname, ip4, cpu, ram` | `summaryAlert.js` | Includes **offline** devices with their last (stale) CPU/RAM; `$divide` by `mem.total = 0` aborts the whole aggregation (500) | Only online devices; guard division; add `lastSeen` |
| Dashboard | `device/summary-top-install-softWare` | GET | – | `list[{name,total}]`, `total` | `summaryTopInstallSoftWare.js` | Counts program **entries**, not devices (x86+x64 registry duplicates → >100 %) | Count distinct devices |
| Dashboard | `device/summary-top-install-window` | GET | – | `list[{windowsVersion,total}]`, `total` | `summaryTopInstallWindow.js` | Groups by licensing-service version (≈ build) — label only | Keep; label as build |
| Dashboard | `device/summary-top-install-office` | GET | – | `list[{officeName,total,devices}]`, `total` | `summaryTopInstallOffice.js` | Counts office entries, not devices | Count distinct devices |
| Dashboard | `device/summary-device-infringing` | GET | – | device rows + violated software | `summaryDeviceInfringing.js` | Re-evaluates rules live; may differ from stored `softwareInfringement` flag used by list filter | Keep; label as live evaluation; document |
| Dashboard, Device tree | `device/summary-report` | GET | – | `[{factory,id,count,child[{part,id,count}]}]` | `summaryReport.js` | `$unwind` drops devices without factory/part → totals don't add up to fleet size | Keep shape; expose `unassigned` via new overview endpoint |
| Device list | `device/list` | GET | `page, items, ip4, mac, hostname, version, factory, part, isOnline, softwareInfringement` + any other key → regex | full device documents, `pagination{page,pages,count}` | `paginatedList.js` | Raw `isOnline` filter; user input compiled into `RegExp` (regex injection / ReDoS); invalid ObjectId throws (500); returns entire documents (installed programs, services, USB…) for a 10-column table; `page` returned as string; no sort | Shared filter builder; effective-status filter; escape input; validate ids; opt-in `view=summary` projection; opt-in `q`, `sortBy`, `sortOrder` |
| Device list | `device/summary-count` | GET | same as list | `online`, `infringement` | `summaryCount.js` | Duplicated filter parser that **differs** from list (MAC not normalised) so counter ≠ list; raw `isOnline`; sequential awaits | Use the same filter builder; effective status |
| Device list | `device/check-installed-apps/:id` | GET | – | the device's stored `program` list | `checkInstalledApps.js` | Frontend sets loading only after response; row search filtered an already-filtered list and crashed on rows without `DisplayName` | Fix in UI |
| Device list | `device/deleteList` | POST | `{ids}` | – | CRUD `removeList` | No confirmation in UI | Confirm dialog |
| Device list | `device/block-*`, `unblock-*` | POST | – | updated device | `block*.js` | No confirmation, list not refreshed | Refresh after action |
| Device list | `device-history/scan-change` | GET | – | change list | `scanChange.js` | – | Keep |
| Device list | `device/software-violations/:id` | GET | – | violations | `softwareViolations.js` | – | Keep |
| Device list export | `device/list?items=<total>` | GET | filters | full documents | `paginatedList.js` | Exports raw `isOnline` | Use effective status |
| Device list export by part | `factory/listAll`, `part/listAll` ×F, `device/listAll` ×F×P | GET | – | – | – | `part/listAll` re-fetched for every factory; F×P sequential requests | Fetch parts once |
| Device detail | `device/read/:id` | GET | – | full document (autopopulated factory/part) | CRUD `read` | – | Keep |
| Device detail | `device/systeminformation/:id`, `installed-apps/:id`, `exec-cmd/:id`, `start/stop-remote/:id` | GET/POST | – | live agent data | various | – | Keep |
| Device detail | (rendering) | – | – | `mem`, `fsSize`, `time.uptime` | – | **RAM % hard-coded to 75**; "Disk usage (C:)" is actually the sum of all volumes; uptime labelled "days" but formatted `Xd Yh Zm`; snapshot age not shown | Compute from data; label correctly; show snapshot time |
| Device history | `device-history/list` | GET | `page, items, device, created[]` | snapshots | CRUD `paginatedList` | UI sends dayjs strings for `created`; handler does `new Date(parseInt(x)).toISOString()` outside `try` → `RangeError`. Because the CRUD wrappers do not return the handler promise this is an **unhandled rejection that terminates the Node process** (reproduced: one request took the backend down) | Send epoch ms range; make CRUD wrappers return their promise |
| Device history | `device-history/check-change-detail/:id` | GET | – | diff | `checkChangeDetail.js` | – | Keep |
| Software / Office / Windows / Service pages | `device/software-device`, `office-device`, `windows-device`, `service-device` | GET | `factory, part` | per-item device lists | respective handlers | Whole-fleet `$unwind` aggregations computed per request; export-by-part re-fetches parts per factory | Keep logic (risky to rewrite); fix N+1 export; shared page shell |
| Search forms | `factory/search`, `part/search`, `tool-version/search` (AutoCompleteAsync) | GET | `q, fields` | – | CRUD `search` | – | Keep |

All `/api/device/*` endpoints above are consumed only by this frontend (repository-wide search:
no agent, cron or desktop app calls them). `/api-public/*` (agents) is not modified.

## 4. Design / usability issues

* Floating rounded sidebar with heavy shadow and `#cccccc` light-mode body; inconsistent card radii (8/12), ad-hoc inline colours, emoji in section titles.
* Dashboard: two counters with no total, no definition of "online", no last-updated time, no refresh, errors silently dropped (`if (result.success)` only), factory section rendered as dozens of icon cards (`Col span={3}`) — not usable for many parts.
* Device list: 18 grouped columns with multi-line text cells; status shown as icon-only coloured tags (no text, inaccessible); counters rendered as fake buttons; table remounted on every render (`key={uniqueId()}`) which drops expanded rows and re-renders the whole table; **Refresh** passes the click event as pagination (resets to page 1/10 items and does not refetch when params are unchanged); bulk delete has no confirmation; no quick search, no sorting.
* Device detail: fixed `span={12}` layout (no responsiveness), fabricated RAM %, stale metrics shown as live for offline devices.
* No shared loading / empty / error state components.

## 5. Data-correctness and contract issues (root causes)

1. **Inconsistent online definition** (dashboard vs table vs filter vs export) — no shared definition; cron lag. *Severity: high.*
2. **Filter parser duplicated** between `paginatedList` and `summaryCount` with diverging behaviour (MAC normalisation). *High.*
3. **Unescaped regex** from query strings in list/summary filters (`new RegExp(userInput)`) — a crafted value can error or cause catastrophic backtracking on the server. *High (security / availability).*
4. **History date filter crash** (see matrix). *High (feature broken).*
5. **High-usage alert includes offline devices** and can 500 on `mem.total = 0`. *Medium.*
6. **Top software / office counts entries, not devices.** *Medium.*
7. **Factory report hides unassigned devices.** *Medium.*
8. **RAM % fabricated, disk/uptime mislabelled on device detail.** *High (misleading).*
9. **500 responses include the raw `error` object** — may leak internals. *Low–medium.*
10. **Any CRUD list/read error crashes the backend** — `createCRUDController` wrappers call the async handlers without returning the promise, so a synchronous throw (e.g. `?device=x` → `new ObjectId('x')`) is an unhandled rejection and Node exits. Reachable by any user with `read`. *Critical (availability); found while verifying the history fix.*
11. **Whole app mounted twice on every page load** — `Localization` started antd `ConfigProvider` with `locale`/`direction` `undefined` and set them in an effect; the change remounted the tree, so every API request was sent twice (measured with Playwright). *Medium (performance).*
12. **System tabs never refresh** — every `components/System/*Item` reads `siData` once (`useEffect(..., [])`): selecting another history snapshot or running "Check network" kept showing the first data. *High (wrong data shown).*
13. **Light theme unreadable / global style leaks** — hard-coded `#e5e7eb` text in `InfoCard`/`InfoList` and policy rows, `.ant-layout { background: #f9fafc !important }`, a global `* { font-weight: 700; font-family: Nunito !important }`, `RightElement/style.css` setting `.ant-space-item { width: 100% }` for the whole app, and `whileBox` (typo) so light panels had no background. *Medium (usability).*
14. **Per-user factory/part restriction is UI-only**: `Admin.option` is sent to the client at login and applied as search params, but no backend handler reads it, so a restricted user can query any factory directly. *High, pre-existing, auth-model decision — documented, not changed here.*

### Other pre-existing issues found (not changed — outside scope or need a decision)

* `backend/.env` is committed with `DATABASE`, `JWT_SECRET`, `KEY`, `SECRET` values. Rotate them and stop tracking the file.
* `login.js` reads `admin.role` before checking `admin` exists → unknown username gives 500 instead of 404.
* `utils/helpers.js › isDate` uses `dayjs` without importing it (throws if called).
* Login page calls `api-public/tool-version/last-version` without a catch → unhandled `AxiosError` when no tool version exists.
* `DashboardModule/components/ViolationBarChart.jsx` / `ViolationDonutChart.jsx` are not imported anywhere.
* Generic CRUD `paginatedList`/`listAll` still compile query values into `RegExp` unescaped (device list now uses the escaped builder).

## 6. Database protection confirmation

No model, schema, index, migration, seed or setup file is changed by this work.
`backend/models/**`, `backend/setup/**` and all collections are untouched; new backend code
only reads (`find`, `countDocuments`, `aggregate`). No migration/reset/seed command was run.

## 7. Risks and limitations

* **No history of status changes is stored** (only the current `isOnline`/`lastSeen` and device
  snapshots in `devicehistories`, which are deleted monthly by cron). Uptime/availability trends
  over time therefore cannot be shown truthfully and are not implemented.
* CPU/RAM/disk values are the **last snapshot** uploaded by the agent, not a time series.
* Fleet inventory endpoints (`software-device`, etc.) aggregate the whole fleet per request; at
  thousands of devices they will be slow. A cached/materialised report would need new storage
  (out of scope: no schema changes).
* Baseline: the frontend production build fails because `src/style/docs/setup.pdf` is git-ignored
  (`*.pdf` in root `.gitignore`); ESLint reports 371 pre-existing problems; there are no automated
  tests in `frontend/` or `backend/`.
* No running MongoDB / backend was available, so endpoints were not exercised against real data.
