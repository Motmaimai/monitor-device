# Monitor Device — Implementation Plan

Derived from `MONITOR_DEVICE_AUDIT.md`. Mandatory items fix incorrect data or broken
behaviour; optional items improve usability. No database structure changes anywhere.

## 1. Prioritised work items

| # | Priority | Item | Files | Approach | Risk | Validation |
|---|---|---|---|---|---|---|
| 1 | Mandatory | Single online definition | `backend/utils/deviceStatus.js` (new), `cron.js`, `frontend/src/utils/deviceStatus.js` (new), `utils/helpers.js` | `online = isOnline && lastSeen ≥ now − 10 min` (the cron's existing `OFFLINE_TIMEOUT`); backend summaries and filters use it; cron imports the same constant | Low — same rule the table already used | `node` unit check of conditions; UI and counters agree |
| 2 | Mandatory | Shared device filter builder | `backend/utils/deviceSearch.js` (new), `paginatedList.js`, `summaryCount.js` | One parser; escape regex input; validate ObjectIds (400 instead of crash); same param names as today | Medium — touches the main list | Node script builds filters for every param; list/counter equality |
| 3 | Mandatory | Fix summaries | `summaryStatus.js`, `summaryAlert.js`, `summaryTopInstallSoftWare.js`, `summaryTopInstallOffice.js` | Effective status; online-only alerts with safe division; distinct-device counts; drop `error` object from 500s. Field names unchanged; new fields only added | Low | Pipeline review + `node --check`; aggregation run if a Mongo binary is available |
| 4 | Mandatory | Overview endpoint | `summaryOverview.js` (new), `deviceController/index.js`, `routes/appRoutes/appApi.js` | `GET /api/device/summary-overview` — one `$facet` aggregation: total, online, offline, never-reported, offline-by-last-seen buckets, infringing, OS/hardware changed, unassigned, high usage (online only), latest heartbeat | Low — additive | Same as 3 |
| 5 | Mandatory | History date filter | `HistoryDeviceItem.jsx` | Send `[startOfDay.valueOf(), endOfDay.valueOf()]` | Low | Build + request shape review |
| 6 | Mandatory | Device detail data | `MonitorDeviceItem.jsx`, `DeviceKpiOverview.jsx`, `DeviceHeaderCard.jsx` | Real RAM %, per-volume disk with largest-volume KPI, correct uptime unit, "snapshot as of" + offline warning | Low | Build; null/zero handling by inspection |
| 7 | Mandatory | Device list defects | `MonitorPanelModule/DataTable.jsx` | Stable table (no random key), working refresh, delete confirmation, expand loading, refresh after block/unblock, stale-response guard, export uses effective status, export-by-part fetches parts once | Medium | Build; manual code-path review |
| 8 | Optional (high value) | Lean list payload + quick search + sort | `paginatedList.js`, `DataTable.jsx`, `pages/Device/index.jsx` | Opt-in `view=summary` projection, `q` (hostname/IP/MAC/user, escaped), `sortBy`/`sortOrder` whitelist; defaults unchanged for other callers (Tracking page, export) | Low — opt-in | Request review |
| 9 | Optional | Design system + shell | `style/partials/monitor.css` (new), `apps/ErpApp.jsx`, `apps/components/Navigation.jsx`, `layout/*` | CSS tokens (light/dark) mirrored in antd `ConfigProvider` tokens; flush sidebar; neutral page background | Low (visual) | Build; visual review not possible without backend |
| 10 | Optional | Shared monitor components | `components/Monitor/*` (new) | `PageHeader`, `StatTile`, `StatusBadge`, `DataState`, formatters | Low | Build |
| 11 | Optional | Dashboard redesign | `modules/DashboardModule/*` | KPI strip from overview, status + last-seen distribution, attention panels, top lists, factory/part table incl. unassigned, refresh + last updated, visible errors | Low | Build |
| 12 | Optional | Fleet inventory pages | Software/Office/Windows/Service modules | Shared page header & spacing only (logic kept) | Low | Build |

Deferred (documented, not implemented): backend enforcement of per-user factory/part scope
(auth decision), status-change history/availability trends (needs new storage), caching of
whole-fleet inventory aggregations.

## 2. API changes (all backward compatible)

* `GET /api/device/summary-overview` — **new**.
* `GET /api/device/summary-status` — same fields; values use effective status; adds `total`.
* `GET /api/device/summary-count` — same fields; same filters as `list`; effective status.
* `GET /api/device/summary-alert` — same row fields; online devices only; adds `lastSeen`.
* `GET /api/device/summary-top-install-softWare`, `…-office` — same fields; `total` per item is now distinct devices.
* `GET /api/device/list` — existing params unchanged except `isOnline` now uses effective status and inputs are escaped; new optional `view=summary`, `q`, `sortBy`, `sortOrder`; `pagination.page` returned as a number; invalid ids → 400.

Contracts are documented in `MONITOR_DEVICE_CHANGELOG.md`.

## 3. Design-system approach

Reuse antd 5 (already the UI kit). Tokens defined once as CSS custom properties in
`style/partials/monitor.css` and the same values passed to `ConfigProvider` so antd components
and custom elements match. Compact algorithm kept. Rules: 4 px spacing grid; radius 6 (controls)
/ 8 (panels); 1 px borders instead of shadows; status colours used only for status; tabular
numerals for metrics; monospaced font for IP/MAC/IDs; every status shows text + colour.

## 4. Sequence

1. Docs (this file, audit) → 2. backend helpers + endpoint fixes → 3. tokens, shell, shared
components → 4. dashboard → 5. device list → 6. device detail/history → 7. fleet pages →
8. lint diff vs baseline, production build, backend module load / aggregation smoke → 9. changelog.

## 5. Acceptance criteria

* Dashboard, list counters, list filter, status column and export agree on online/offline.
* No fabricated values on device detail; unavailable data shown as "—", zero shown as 0.
* History date search returns 200.
* No new ESLint errors in changed files relative to baseline; production build succeeds
  (with the git-ignored PDF placeholder noted in the audit).
* No changes under `backend/models`, `backend/setup`, or any migration.
