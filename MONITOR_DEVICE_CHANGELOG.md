# Monitor Device — Changelog (frontend redesign & API audit)

See `MONITOR_DEVICE_AUDIT.md` for findings and `MONITOR_DEVICE_IMPLEMENTATION_PLAN.md` for the plan.
No database model, schema, index, migration or seed was changed (`git diff` of `backend/models`
and `backend/setup` is empty).

## 1. API changes (all backward compatible)

All endpoints below require the existing JWT (`isValidAdminToken`) and `hasPermission('read')`.
Error responses keep the existing shape `{ success:false, result, message }`; the raw `error`
object is no longer returned by the endpoints touched here.

**Online rule (all endpoints):** a device is *online* when `isOnline === true` **and**
`lastSeen >= now − 10 min` (`backend/utils/deviceStatus.js`, also used by `cron.js`). *Offline*
is every other non-removed device.

### `GET /api/device/summary-overview` — new
Consumers: Dashboard.
```
result: {
  generatedAt: Date, onlineWindowMinutes: number (10), usageAlertPercent: number (60),
  total, online, offline: number                      // offline = total − online
  offlineByLastSeen: { lessThan1Day, from1To7Days, from7To30Days, moreThan30Days, unknown }: number
  infringing: number          // softwareInfringement flag from the last agent upload
  osChanged, hardwareChanged: number   // isOsChanged / isHardwareChanged on the last upload
  unassigned: number          // missing info.factory or info.part
  highUsage: number           // online and (CPU or RAM) ≥ usageAlertPercent, last upload
  lastHeartbeatAt: Date|null  // max lastSeen
  osDistribution: [{ name: string|null, total }]   // top 10 by osInfo.distro
  agentVersions: [{ version: string|null, total }] // top 10 by info.version
}
```
One `$facet` aggregation; no parameters.

### `GET /api/device/list`
Consumers: Device inventory, Excel export, `/tracking`.
* Unchanged params: `page`, `items`, `ip4`, `mac`, `hostname`, `version`, `factory`, `part`,
  `device`, `softwareInfringement`, `created[]`, `updated[]`, any other field = "contains".
* Changed: `isOnline=true|false` uses the online rule (was the raw flag). User text is regex-escaped.
  MAC input is normalised (`AA-BB…`, `aabb…` → `aa:bb…`). Invalid ObjectId / boolean / date range → **400**
  (was an uncaught error).
* New, optional: `view=summary` (projection of the fields the table/export read), `q` (hostname,
  username, default-interface IP or MAC), `sortBy` ∈ `created|updated|lastSeen|hostname|username|version`,
  `sortOrder` ∈ `asc|desc`. Defaults unchanged (`created desc`, full documents).
* `pagination.page` is now a number (was the raw query string).

### `GET /api/device/summary-count`
Consumers: Device inventory counters. Same params as `list` (shared builder). `online` uses the
online rule. Fields unchanged: `{ online, infringement }`.

### `GET /api/device/summary-status`
`{ online, offline }` now use the online rule and always add up; adds `total`.

### `GET /api/device/summary-alert`
Same row fields (`_id, hostname, ip4, cpu, ram`) plus `lastSeen`. Only online devices; `ram` is `null`
when `mem.total` is 0/missing (previously the whole request failed with "can't $divide by zero").

### `GET /api/device/summary-top-install-softWare`, `…-office`
Same fields; `total` per item is now the number of **distinct devices** (was the number of entries).

### Generic CRUD (`createCRUDController`)
No contract change. Wrappers now return the handler promise so errors become a JSON 500 instead
of terminating the process.

## 2. Backend files

| File | Change |
|---|---|
| `utils/deviceStatus.js` (new) | Online window, filters and aggregation expression |
| `utils/deviceSearch.js` (new) | Shared, escaped, validated device filter builder |
| `controllers/appControllers/deviceController/summaryOverview.js` (new) | Overview endpoint |
| `…/paginatedList.js` | Shared builder, `view`/`q`/`sort`, numeric page, 400 on bad input |
| `…/summaryCount.js`, `summaryStatus.js`, `summaryAlert.js`, `summaryTopInstallSoftWare.js`, `summaryTopInstallOffice.js` | See §1 |
| `…/deviceController/index.js`, `routes/appRoutes/appApi.js` | Register `summary-overview` |
| `cron.js` | `OFFLINE_TIMEOUT` reads the shared constant (same 10 min) |
| `controllers/middlewaresControllers/createCRUDController/index.js` | `return` handler promises |

## 3. Frontend

**Design system:** `style/theme.js` (single palette → antd tokens + `--md-*` CSS variables, light/dark),
`style/partials/monitor.css`, `components/Monitor` (PageHeader, Panel, StatTile, StatusBadge,
DeviceStatus, DataState, Meter, Legend, RankedList, RefreshButton, UpdatedAt), `utils/format.js`,
`utils/deviceStatus.js`, `utils/factoryParts.js`, `hooks/useApi.js`. Legacy base CSS (`rest.css`,
`customAntd.css`) now follows the tokens: no forced bold/Nunito, no light background in dark mode,
flush 52 px header. Unused Google-font import removed.

**Shell:** fixed flush sidebar with active-item highlight; mobile drawer toggle visible above the
sticky header; removed mock help button (hard-coded badge "12").

**Pages:**
* Dashboard — KPI strip, status/last-heartbeat breakdown, high-usage and violation tables (preview +
  view all + export), Windows editions/builds, agent versions, top software/Office, factory/part
  table with unassigned count; tiles link to filtered device lists; errors shown with retry.
* Device inventory — status column (online/offline + heartbeat age), compact columns (device/user,
  factory/part, IP/MAC, Windows/build, CPU, memory, disk, agent version, flags, created), server
  sorting, debounced quick search, collapsible filters with active-count badge, counters that add up,
  delete confirmation, stable table, working refresh, policy actions reload the row, export from page 1,
  factory/part tree with "All devices" and selection synced to the URL.
* Device detail — header with identity/status/last heartbeat/last upload, offline notice, real
  CPU/RAM/disk/uptime/network KPIs, policy toggles with explicit state, system tabs labelled as
  snapshot vs live.
* Device history — working date filter, snapshot list + detail, change list with empty state.
* Software / Office / Windows / Service — shared header and filter panel, crash fixes, case-insensitive
  name filter, export-by-part only for non-empty factory/part pairs.

**Correctness fixes:** fake RAM 75 %, "Disk (C:)" summing all volumes, uptime unit; History date
crash; System tabs not refreshing; whole-app double mount (every request sent twice); stale list
responses overwriting newer ones; unencoded query values; crashes on failed requests / null data.

**Removed (confirmed unused):** `DashboardModule/DeviceFactory.jsx`, `DashboardModule/style.css`,
`DeviceModule/RightElement/AdditionalNote.jsx` + its global `style.css`, `components/KipCard`.

**i18n:** new keys added to `en_us.js` and `vi_vn.js`.

## 4. Compatibility

* Only this frontend calls `/api/device/*` and `/api/device-history/*` (repository-wide search);
  agents use `/api-public/*`, which is unchanged.
* `isOnline` filter and status counts change **values** (now heartbeat-aware); field names are unchanged.
* `pagination.page` type string → number; the frontend already `parseInt`s it.
* Requests that previously crashed (bad ObjectId, malformed dates, regex metacharacters) now get 400/500/200.

## 5. Tests executed

| Check | Result |
|---|---|
| Backend aggregation/list smoke test against a real `mongod` 8.3.7 (throwaway, synthetic data; script in session scratchpad) | **All assertions pass** (overview, status, alert, top lists, list/count agreement, MAC normalisation, escaping, 400 validation, `q`, sort, `view=summary`, default view unchanged) |
| Same script against the original code | Fails as the audit predicted: status 3/1 for 5 devices, alert 500 (`$divide by zero`), duplicate counts, raw `isOnline` filter, MAC formats unmatched, `hostname=(` throws |
| Real backend + Vite dev server + Playwright (Chromium headless shell), dark/light 1440 px, light 390 px | Dashboard, device list (incl. filtered, quick search → 1 row), detail, history (date search → 200, 2 rows; backend stays up), software, windows render; only remaining page errors are the pre-existing login-page tool-version 404 |
| API request count per page (Playwright) | Each endpoint requested once per page load (was twice) |
| `GET /api/device-history/list?device=x` | Before: backend process exited. After: 500, server keeps running |
| `node --check` on all changed backend files | Pass |
| `vite build --mode production` | Pass (requires the git-ignored `src/style/docs/setup.pdf`; a temporary placeholder was used and removed) |
| ESLint (`eslint src --ext js,jsx`) | 371 → 303 problems; **0 new errors** in any touched file (remaining ones pre-existing) |
| Automated test suites | None exist in `frontend/` or `backend/` |

Not verified: behaviour against production data volumes and the production MongoDB version; the
remote-desktop/console features (need a live agent); Excel file contents (downloads not opened).

## 6. Remaining issues / next steps

1. Enforce per-user factory/part scope (`Admin.option`) in the backend — currently UI-only.
2. Rotate and untrack the secrets in `backend/.env`.
3. Fix `login.js` null-admin 500; escape regex in generic CRUD list/search.
4. Status-change history / availability trends need new storage (not possible without schema work).
5. Fleet inventory endpoints aggregate the whole fleet per request; consider caching for large fleets.
6. Remaining pre-existing lint problems (303).
