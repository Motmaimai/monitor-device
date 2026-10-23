# Authorization (RBAC) audit — Phase 1

Status: **Phase 1 (audit + plan only). No application code is changed by this document.**
Scope: `backend/` and `frontend/`. Device "department" in this system = a device's
`info.factory` and `info.part`; a user's department membership = `Admin.option`.

Legend for facts: **[verified]** read directly from source (path:line cited); **[assumption]**
inferred, needs confirmation.

---

## 1. Executive summary

The system has **action-level** authorization (role → create/read/update/delete) enforced on the
backend via `middlewares/permission.js`, but it has **no backend data-scope (department)
authorization**. Department restriction for `staff`/`tracker` exists **only in the frontend**,
which pre-fills factory/part search parameters from the logged-in user's `option`. Those
parameters are ordinary, user-removable query filters, and **no backend controller reads
`req.admin.option`** [verified: repo-wide grep — the only `.option` references are login,
admin create/update, and the frontend].

Consequences (all **[verified]** from the code):

- A `staff` or `tracker` user can read, list, search, export, and view dashboard aggregates for
  **every department's** devices by calling the API directly or removing the factory/part filter.
- Single-record endpoints (`read/:id`, `update/:id`, `delete/:id`, `deleteList`, `ping`,
  `exec-cmd`, `systeminformation`, `installed-apps`, block/unblock, start/stop-remote,
  device-history) perform **no ownership check** — classic IDOR by changing the id.
- `exec-cmd` (remote command relay to a device) is gated by `hasPermission('read')`, so any
  read-capable role (including `tracker`, `readOnly`) can trigger a remote command on **any**
  device.
- Dashboard/summary/report endpoints apply no scope, leaking cross-department totals.

The task's target rules (staff/tracker restricted to own department for view **and delete**) are
**not** currently implemented: staff/tracker cannot delete at all (they lack the `delete`
action), and no endpoint scopes by department. Completing RBAC therefore requires adding a
**data-scope layer**, not rewriting authentication or the action-level checks.

---

## 2. Existing architecture and authorization flow

Stack **[verified]**: backend Express 4 + Mongoose 8 (MongoDB), JWT (header `token`); frontend
React 18 + Redux + react-router 6 + antd 5.

Request flow for a protected API:

```
HTTP (header: token)
  └─ isValidAdminToken            controllers/coreControllers/authJwtController/isValidAdminToken.js
        • jwt.verify(token)       → payload is { id } only (login.js: jwt.sign({ id }))
        • Admin.findOne({_id,removed:false}); reject if !admin or isLoggedIn===0
        • req.admin = admin        ← role & option are always fresh from DB (no stale role in token)
  └─ hasPermission(action)        middlewares/permission.js
        • roles[req.admin.role].includes(action)  OR  req.admin.role === 'admin'
        • else 403
  └─ controller                   ← NO department / ownership check anywhere
        • query uses req.query / req.params / req.body only
```

Role → action table **[verified: middlewares/permission.js]**:

```
admin:      create, read, update, delete, download, upload   (+ bypass: role==='admin' passes any check)
staffAdmin: create, read, update, delete, download, upload
staff:      create, read, update,         download, upload   (no delete)
createOnly: create, read,                 download, upload   (no update, no delete)
readOnly:         read,                    download
tracker:          read
```

Notes **[verified]**:
- `hasPermission()` with no argument checks for action `'all'`, which no role lists, so only the
  `role === 'admin'` bypass passes → **admin-only**. Used by admin create/update/delete,
  password-update, admin photo (`routes/coreRoutes/coreApi.js:24,33,40,55`).
- Therefore **only `admin`** can create users or change a user's `role`/`option`
  (`adminController/update.js` sets `role` and `option` from the body). `staffAdmin` **cannot**
  manage users despite the "full access" expectation — discrepancy D-7.
- Role/`option` live only in the DB and are reloaded every request, so a role or department change
  takes effect on the user's next request (no token refresh needed) — this satisfies test
  scenario 14 on the backend. Logout relies on `isLoggedIn`/`loggedSessions`.
- `tracker` login enforces an IP allow-list (`admin.access[].ip4`) before issuing a token
  (`login.js:45-59`) — a tracker-specific control to preserve.

Frontend flow **[verified]**:
- `router/PrivateRoute.jsx` gates only on `localStorage.isLoggedIn` — **no role check**.
- `router/AppRouter.jsx` chooses `trackerRouter` (reduced routes) when `current.role === 'tracker'`,
  else `adminRouter` (full route set). So `staff`, `createOnly`, `readOnly` all receive the **full
  admin route set** in the UI; the backend `hasPermission` is what actually blocks their writes.
- Department UX: `DeviceSearchForm.jsx:16`, `MonitorPanelModule/SearchTable.jsx:45`,
  `SoftwareList.jsx:296`, `ServiceList.jsx:192`, `WindowsList.jsx:136` read `authCurrent.option`
  and set `factory`/`part` as search params. This is cosmetic and user-removable.
- `MonitorPanelModule/index.jsx:31` hides the factory side panel for `tracker`.
- No centralized permission helper exists on the frontend (role checks are inline and sparse).

Department data model inconsistency D-6 **[verified]**:
- `Admin.option` schema is an **array** of `{ key, value }` (`models/coreModels/Admin.js:42`), and
  every frontend consumer iterates it as an array (`option.forEach(e => e.key === 'part')`).
- But `forms/AdminForm.jsx:18-22` binds `name={['option','factory']}` / `['option','part']`,
  submitting an **object** `{ factory, part }`, and `adminController/update.js` stores
  `req.body.option` verbatim. The two shapes disagree, so a trusted "which department is this
  user in?" lookup must normalize both before it can be used for scoping.

---

## 3. Backend API inventory (device-data endpoints)

All under `/api` behind `isValidAdminToken` + `hasPermission(...)`. "Dept scope today" = none
unless noted. Handlers in `controllers/appControllers/deviceController/` and the shared
`createCRUDController/`.

| Module / feature | Method & endpoint | Required action | Dept scope today | Defect | Target | Risk |
|---|---|---|---|---|---|---|
| Device list | GET `/device/list` | read | none (query only) | Cross-dept list for staff/tracker | DEPT-SCOPED | P0 |
| Device search | GET `/device/search` | read | none | same | DEPT-SCOPED | P0 |
| Device filter | GET `/device/filter` | read | none | same | DEPT-SCOPED | P0 |
| Device listAll (export source) | GET `/device/listAll` | read | none | Cross-dept export | DEPT-SCOPED | P0 |
| Device detail | GET `/device/read/:id` | read | none, no ownership | IDOR | DEPT-SCOPED (own) | P0 |
| Device update | PATCH `/device/update/:id` | update | none, no ownership | IDOR write | DEPT-SCOPED (own) | P0 |
| Device delete | DELETE `/device/delete/:id` | delete | none, no ownership | IDOR delete (admin/staffAdmin only today) | DEPT-SCOPED (own) | P0 |
| Device bulk delete | POST `/device/deleteList` | delete | none | Bulk cross-dept delete | DEPT-SCOPED (own) | P0 |
| Device create | POST `/device/create` | create | n/a (new) | — | ALLOW per action | P2 |
| Counts above list | GET `/device/summary-count` | read | none | Cross-dept totals | DEPT-SCOPED | P0 |
| Dashboard overview | GET `/device/summary-overview` | read | none | Cross-dept aggregate | DEPT-SCOPED | P1 |
| Dashboard status | GET `/device/summary-status` | read | none | same | DEPT-SCOPED | P1 |
| High-usage alert | GET `/device/summary-alert` | read | none | same | DEPT-SCOPED | P1 |
| Factory/part report | GET `/device/summary-report` | read | none | Cross-dept tree | DEPT-SCOPED | P1 |
| Top software/office/window | GET `/device/summary-top-install-*` | read | none | Cross-dept aggregate | DEPT-SCOPED | P1 |
| Software violation summaries | GET `/device/summary-software-violation`, `/summary-device-infringing` | read | none | Cross-dept | DEPT-SCOPED | P1 |
| Fleet software/office/windows/service | GET `/device/{software,office,windows,service}-device` | read | factory/part from query only | Cross-dept inventory | DEPT-SCOPED | P0 |
| Live system info | GET `/device/systeminformation/:id` | read | none, no ownership | IDOR | DEPT-SCOPED (own) | P1 |
| Installed apps | GET `/device/installed-apps/:id`, `/check-installed-apps/:id` | read | none | IDOR | DEPT-SCOPED (own) | P1 |
| Remote command relay | POST `/device/exec-cmd/:id` | **read** | none, no ownership | Read role runs commands on any device | DEPT-SCOPED (own) + raise action | P0 |
| Ping | GET `/device/ping/:id` | read | none | IDOR (low impact) | DEPT-SCOPED (own) | P2 |
| Block/unblock (6 each) | POST `/device/(un)block-*/:id` | create | none, no ownership | Cross-dept control | DEPT-SCOPED (own) | P1 |
| Start/stop remote | POST `/device/(start|stop)-remote/:id` | create | none | Cross-dept remote | DEPT-SCOPED (own) | P1 |
| Software violations (device) | GET `/device/software-violations/:deviceId` | read | none | IDOR | DEPT-SCOPED (own) | P2 |
| Device history list/read/etc. | GET `/device-history/{list,read/:id,filter,listAll,check-change*}` | read | none | Cross-dept history | DEPT-SCOPED (via parent device) | P1 |
| Device history delete | DELETE `/device-history/delete/:id` | delete | none | IDOR | DEPT-SCOPED | P2 |

Reference-data endpoints (`factory`, `part`, `software-check`, `tool-version`, `usb-while-list`,
`audit-log`) are action-gated and out of the device-department scope; `factory/part listAll` are
also exposed unauthenticated on `/api-public` (used by the agent) — **[verified]**.

**Agent endpoints** `routes/appRoutes/publicApi.js` are intentionally **unauthenticated**
(device agents post inventory/heartbeat). They are not part of RBAC and must not be changed here;
their own hardening was done in the it-agent audit.

---

## 4. Frontend permission handling inventory

| Area | File | Current behavior | Defect | Target |
|---|---|---|---|---|
| Route auth | `router/PrivateRoute.jsx` | localStorage `isLoggedIn` only | No role gating; relies on backend | Keep; add role-aware guards (P2) |
| Route set by role | `router/AppRouter.jsx` | tracker→reduced, everyone else→full admin routes | readOnly/createOnly/staff see admin UI pages | Reflect effective perms (P2) |
| Sidebar | `apps/components/Navigation.jsx:196` | tracker vs admin items | Non-tracker low-priv roles see all items | Permission-driven menu (P2) |
| Device table actions | `modules/MonitorPanelModule/DataTable.jsx` | edit/delete/monitor/block menu for all | Shows actions the backend will 403 | Gate by permission (P2) |
| Dept filter (UX) | `DeviceSearchForm.jsx`, `SearchTable.jsx`, `*List.jsx` | pre-fills factory/part from `option` | Security relies on it; user-removable | Keep as UX only; backend enforces |
| Admin role/option form | `forms/AdminForm.jsx` | submits `option` as object | Shape mismatch with schema/consumers (D-6) | Normalize |
| Current user | `redux/auth/*`, `selectAuth` | stores login result incl. role/option | — | add `can()` helper (P3) |
| Error handling | `request/errorHandler.js` | shows server message; no 403/401 routing to a Forbidden state | No dedicated forbidden/session-expired UX | Add 403 handling (P2) |

---

## 5. Current six-role permission matrix (as implemented today) — **[verified]**

Values: ALLOW / DENY / GLOBAL (all departments) / NONE.

| Capability | admin | staffAdmin | staff | createOnly | readOnly | tracker |
|---|---|---|---|---|---|---|
| App/module access (UI) | full | full | full admin routes | full admin routes | full admin routes | reduced (tracker routes) |
| Device list/detail | ALLOW GLOBAL | ALLOW GLOBAL | ALLOW **GLOBAL** | ALLOW GLOBAL | ALLOW GLOBAL | ALLOW **GLOBAL** |
| Device create | ALLOW | ALLOW | ALLOW | ALLOW | DENY | DENY |
| Device update | ALLOW GLOBAL | ALLOW GLOBAL | ALLOW GLOBAL | DENY | DENY | DENY |
| Device delete / bulk | ALLOW GLOBAL | ALLOW GLOBAL | **DENY** | DENY | DENY | **DENY** |
| Block/unblock, remote | ALLOW GLOBAL | ALLOW GLOBAL | ALLOW GLOBAL | ALLOW GLOBAL | DENY | DENY |
| exec-cmd (read-gated) | ALLOW GLOBAL | ALLOW GLOBAL | ALLOW GLOBAL | ALLOW GLOBAL | **ALLOW GLOBAL** | **ALLOW GLOBAL** |
| Dashboard / summaries | ALLOW GLOBAL | ALLOW GLOBAL | ALLOW GLOBAL | ALLOW GLOBAL | ALLOW GLOBAL | ALLOW GLOBAL |
| Reports / exports | ALLOW GLOBAL | ALLOW GLOBAL | ALLOW GLOBAL | ALLOW GLOBAL | ALLOW GLOBAL | ALLOW GLOBAL |
| Device history | ALLOW GLOBAL | ALLOW GLOBAL | ALLOW GLOBAL | ALLOW GLOBAL | ALLOW GLOBAL | ALLOW GLOBAL |
| User/role management | ALLOW (admin-only) | **DENY** | DENY | DENY | DENY | DENY |
| Department (factory/part) mgmt | ALLOW (delete admin-only; update needs `update`) | partial | partial | DENY | DENY | DENY |
| Tracker monitoring (`/tracking`, reduced UI) | n/a | n/a | n/a | n/a | n/a | ALLOW |

The frontend **cosmetically** narrows device lists to the user's `option` for every role that has
an `option` set, but this is not enforced and is removable.

---

## 6. Confirmed defects & security risks

| ID | Severity | Title | Evidence | Impact |
|---|---|---|---|---|
| D-1 | **Critical** | No backend department scope | no controller reads `req.admin.option` | staff/tracker read/list/export every department's devices |
| D-2 | **Critical** | IDOR on single-record device ops | `createCRUDController/{read,remove,removeList,update}.js`, device `:id` hooks | read/update/delete/command any device by id |
| D-3 | **High** | `exec-cmd` gated by `read` | `appApi.js:38` | readOnly/tracker run remote commands on any device |
| D-4 | **High** | Aggregate leakage | all `summary-*`, `*-device`, history endpoints | dashboards/reports reveal cross-department counts and records |
| D-5 | **High** | Block/unblock/remote cross-dept | `appApi.js:98-139` (`create`) | staff/createOnly control any device |
| D-6 | Medium | `option` shape inconsistency | `Admin.js:42` (array) vs `AdminForm.jsx:18` (object) | trusted department lookup is ambiguous; admin UI may not persist scope correctly |
| D-7 | Medium | `staffAdmin` lacks full access | `appApi`/`coreApi` admin routes use `hasPermission()`=admin-only | contradicts "admin and staffAdmin have full permissions" |
| D-8 | Medium | Frontend shows unauthorized actions | `AppRouter.jsx`, `DataTable.jsx`, `Navigation.jsx` | low-priv roles see admin pages/buttons that 403 (confusing, not a data breach) |
| D-9 | Low | 500 responses include raw `error` object | several controllers | internal detail leakage (partly fixed earlier for device summaries) |

Target-vs-current gaps that are **requirements, not defects** (need explicit sign-off before
implementing, since they change behavior):
- G-1: staff/tracker should be able to **delete own-department** devices — today they have no
  delete action at all. This is a permission **expansion**.
- G-2: staffAdmin "full access" implies user management — today admin-only (D-7).

---

## 7. Proposed target permission matrix

Values: ALLOW, DENY, DEPT-SCOPED (own factory/part), VERIFY (keep existing, confirm).

| Capability | admin | staffAdmin | staff | createOnly | readOnly | tracker |
|---|---|---|---|---|---|---|
| Device list/detail/search/export | ALLOW | ALLOW | DEPT-SCOPED | VERIFY (GLOBAL today) | VERIFY (GLOBAL today) | DEPT-SCOPED |
| Device create | ALLOW | ALLOW | ALLOW | ALLOW | DENY | DENY |
| Device update | ALLOW | ALLOW | DEPT-SCOPED | DENY | DENY | DENY |
| Device delete / bulk | ALLOW | ALLOW | DEPT-SCOPED **(G-1, expansion)** | DENY | DENY | DEPT-SCOPED **(G-1)** |
| Block/unblock, remote, exec-cmd | ALLOW | ALLOW | DEPT-SCOPED | DEPT-SCOPED | DENY (raise exec-cmd off `read`) | DENY |
| Dashboard / summaries / reports | ALLOW | ALLOW | DEPT-SCOPED | VERIFY | VERIFY | DEPT-SCOPED |
| Device history | ALLOW | ALLOW | DEPT-SCOPED | VERIFY | VERIFY | DEPT-SCOPED |
| User/role management | ALLOW | ALLOW **(G-2, decision)** | DENY | DENY | DENY | DENY |
| Department mgmt | ALLOW | ALLOW | DENY | DENY | DENY | DENY |
| Tracker monitoring | — | — | — | — | — | ALLOW (preserve) |

Scope rule (proposed): a user is **DEPT-SCOPED** iff their normalized `option` yields at least one
of `{factory, part}`. `admin`/`staffAdmin` are never scoped (full). For `createOnly`/`readOnly`,
**keep today's behavior**: global if they have no `option`, scoped if an `option` is set — this
neither expands nor removes their access and is marked VERIFY pending product confirmation.

Open decisions needed before Phase 2 touches these rows: **G-1** (grant staff/tracker
department-scoped delete) and **G-2** (give staffAdmin user management). The task statement asks
for G-1; I will implement the **scope** everywhere regardless, but will only **grant the delete
action** to staff/tracker on explicit approval.

---

## 8. Recommended authorization architecture

Keep authentication and the action-level `hasPermission` as they are. Add a **data-scope layer**
with four separated concerns, reusing the existing stack (no new dependency):

1. **Authentication** — unchanged (`isValidAdminToken`, `req.admin` fresh each request).
2. **Role authorization** — unchanged (`hasPermission(action)`); fix D-3 by moving `exec-cmd` and
   other device-control endpoints off the `read` action onto an appropriate action.
3. **Data scope** — new, centralized:
   - `middlewares/departmentScope.js` (new): `getDepartment(admin)` normalizes `option`
     (array-of-`{key,value}` **or** object) into `{ factory?, part? }`; `isUnscoped(admin)` is
     true for `admin`/`staffAdmin`. `deviceScopeFilter(admin)` returns a Mongo filter
     (`{ 'info.factory': ObjectId, 'info.part': ObjectId }` as applicable) or `{}` when unscoped.
   - A middleware `scopeDevices` that sets `req.deviceScope = deviceScopeFilter(req.admin)` and is
     mounted on every device-data route; `buildDeviceSearch`/`summary-*`/`*-device` aggregations
     merge `req.deviceScope` into their `$match`. **Deny-by-default**: a scoped user whose
     `option` resolves to nothing gets an empty result set, never "all".
   - `authorizeDeviceById(req, id)` helper for single-record ops: load the device, verify its
     `info.factory`/`info.part` is within `req.deviceScope`; if not, return **404** (consistent
     with the existing "document not found" shape, avoiding existence disclosure). Used by
     `read/update/delete/exec-cmd/systeminformation/installed-apps/block*/remote/...` and the
     history endpoints (scope via the parent device).
4. **Business rules** — unchanged (e.g. tracker IP allow-list, `removed:false`, deletion
   constraints). Scope is checked **before** the operation, against the real target record.

Frontend: a small centralized `can(action, user)` + `useDepartment()` helper and permission-driven
route/menu/action visibility, so the UI matches backend permissions. The backend remains the sole
security boundary; `option`-based filtering stays as UX only.

Why this shape: it is minimal, centralized (no duplicated role checks), applies scope at the
query level (per the brief), fixes IDOR via target-record authorization, and preserves all working
code (auth, action checks, tracker behavior, agent endpoints).

---

## 9. Prioritized implementation plan

**P0 — critical data exposure (do first, backend)**
- Add `departmentScope` helper + `scopeDevices` middleware; normalize `option` (D-6).
- Apply scope to `device/list,search,filter,listAll,summary-count` and the fleet
  `{software,office,windows,service}-device` queries (merge into `buildDeviceSearch` /
  aggregation `$match`). Covers D-1, D-4 (list/export/counts).
- `authorizeDeviceById` on `read/:id`, `update/:id`, `delete/:id`, `deleteList`, `exec-cmd/:id`.
  Covers D-2, and the exec-cmd part of D-3.
- Files: `middlewares/departmentScope.js` (new), `utils/deviceSearch.js`,
  `deviceController/{paginatedList,summaryCount,softwareDevice,officeDevice,windowsDevice,serviceDevice}.js`,
  `createCRUDController/{read,update,remove,removeList}.js` (or device-specific wrappers), `execCmd.js`.
  Tests: scenarios 3–10, 15.

**P1 — backend consistency**
- Scope the remaining summaries/reports (`summary-overview/status/alert/report/top-*/violation/
  infringing`) and device-history endpoints; scope block/unblock/remote/systeminformation/
  installed-apps via `authorizeDeviceById` (D-4, D-5).
- Move device-control endpoints off the `read` action where appropriate (D-3).
- Decide G-1/G-2 (requires approval); if approved, grant staff/tracker the scoped delete action.

**P2 — frontend consistency**
- `can()` helper; route guard + menu + action visibility reflect effective permissions; dedicated
  403/session-expired handling (D-8). Keep option filters as UX.

**P3 — hardening / observability**
- Normalize `AdminForm` option shape (D-6) end-to-end; stop returning raw `error` objects (D-9);
  add audit-log entries for denied cross-department attempts; broaden regression tests.

No database **schema** change is required: scoping reads existing `Admin.option` and device
`info.factory`/`info.part`. (D-6 is a data-shape normalization in app code, not a migration.)

---

## 10. Test strategy & acceptance criteria

Add backend integration tests (node:test, same pattern as the it-agent suite; run against an
in-memory/throwaway MongoDB — the `mongodb-memory-server`/local-mongod approach already used in
this repo). Fixtures: one admin, one staffAdmin, staff+tracker in dept A, staff in dept B,
createOnly, readOnly; devices in A and B.

Each of the task's 15 scenarios maps to a test; for every **negative** case assert **both** the
status code **and** that no unauthorized record is returned and no data changed (re-read the
target device after a blocked delete). Specifically: admin/staffAdmin see A+B (1,2);
staff/tracker list only their dept (3,5); staff/tracker cannot read/delete a B device — 404, and
the B device still exists (4,6,9); staff/tracker can delete an eligible own device if G-1 approved
(7); direct API calls without the frontend filter still scope (8); pagination/search/filter/bulk/
export/reports stay scoped (10); dashboard totals equal the scoped device count (11);
unauthenticated/invalid token → 401 (12); createOnly/readOnly behavior unchanged vs a baseline
captured before the change (13); a role/department change takes effect on the next request (14);
existing monitoring endpoints still succeed for authorized users (15).

Acceptance = all 15 pass, `npm`/lint/build clean where applicable, and a documented diff with no
schema change and no unrelated rewrite.

---

## 11. Unresolved questions & assumptions

1. **G-1**: Grant `staff` and `tracker` a department-scoped **delete** action? (Task says yes;
   it is an expansion of today's permissions — needs explicit approval.)
2. **G-2**: Should `staffAdmin` get user/role management (true "full access"), or is admin-only
   intentional?
3. **createOnly / readOnly scope**: keep "global unless an `option` is set" (my proposed VERIFY),
   or should they always be global, or always scoped? No existing rule establishes this
   **[assumption: preserve current behavior]**.
4. **Department definition**: scope on `factory`, `part`, or both when both are set? Proposed:
   match whatever keys the user's `option` contains (AND).
5. **exec-cmd action**: which action should gate remote command / block / remote-desktop —
   `update`? a new `control` action? (Avoid inventing a new action if `update`/`create` suffices.)
6. **404 vs 403** for out-of-scope single records: proposed **404** to avoid existence disclosure
   and match the existing not-found shape; confirm this is acceptable for the API consumers.

---

## 12. Files expected to change (Phase 2, on approval)

Backend (new): `middlewares/departmentScope.js`, `backend/test/authorization.test.js`.
Backend (edit): `utils/deviceSearch.js`; `deviceController/` — `paginatedList.js`,
`summaryCount.js`, `summaryOverview.js`, `summaryStatus.js`, `summaryAlert.js`, `summaryReport.js`,
`summaryTopInstall*.js`, `summarySoftwareViolation.js`, `summaryDeviceInfringing.js`,
`softwareDevice.js`, `officeDevice.js`, `windowsDevice.js`, `serviceDevice.js`, `execCmd.js`,
`systeminformation.js`, `installedApps.js`, `block*/unblock*/startRemote/stopRemote.js`,
`softwareViolations.js`; `createCRUDController/{read,update,remove,removeList}.js` (or device
wrappers); `deviceHistoryController/*`; `routes/appRoutes/appApi.js` (action fixes, mount
`scopeDevices`); possibly `middlewares/permission.js` (only if G-1/G-2 approved).
Frontend (edit): a new `utils/can.js` + `redux/auth` selector; `router/AppRouter.jsx`,
`PrivateRoute.jsx`, `apps/components/Navigation.jsx`, `modules/MonitorPanelModule/DataTable.jsx`,
`forms/AdminForm.jsx` (option shape), `request/errorHandler.js` (403/expired).

**Phase 1 ends here. No application code has been modified. Awaiting approval of the plan and the
open decisions (§11) before Phase 2.**
