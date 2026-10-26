# USB Device Control & Approval Management — implementation plan (Phase 1)

Grounded in the actual repository, not assumptions. Status tags: **exists** (in
the code today), **gap** (missing), **decision** (needs your call before build).

---

## 1. Current architecture (audited)

**Backend** — Express 4 + Mongoose/MongoDB. Auth by JWT in the `token` header
(`isValidAdminToken` → `req.admin`, role reloaded per request). Action-level
RBAC via `middlewares/permission.js` (`hasPermission('create'|'read'|...)`).
Two router groups: `routes/appRoutes/appApi.js` (admin, behind
`isValidAdminToken`) and `routes/appRoutes/publicApi.js` (`/api-public/*`, used
by the agent, no admin token). An `AuditLog` model + controller already exist
and are used elsewhere.

**Agent-service** (`it-agent/apps/agent-service`) — Node Windows service
`ITAgentBackgroundService`, compiled `src/`→`dist/`, run from `dist/`. Talks to
the backend over `config.server` (`api-public/*`) with `node-cron` jobs
(heartbeat 5 min, inventory `10,40 * * * *`, license hourly, update-information
5 min). Exposes a loopback HTTP API (`127.0.0.1:54321`, `localServer.ts`) with
access policies `local` (desktop) / `backend` (server hooks) and an SSE
`/events` stream pushed to the desktop. Enforcement for other locks is **HKLM
registry policies + in-memory process watchers**, re-applied on restart by
`initStates()` from `config.json` flags.

**Desktop** (`it-agent/apps/desktop`) — Electron. Renderer is sandboxed; it
reaches the agent only through the main process (`agent.ts` → loopback HTTP) and
receives agent pushes via the SSE `/events` bridge (notification / lock-screen
already flow this way). No direct backend access from the renderer.

**Frontend** — React 18 + Redux + antd 5 admin console; `request` helper wraps
the `token`-header API; list pages use a shared `DataTable`.

### What already exists for USB

| Piece | Where | State |
|---|---|---|
| USB device registry | `backend/models/appModels/UsbWhitelist.js` | **exists** — per-device rows with full identity (VID/PID/serial/usbId/class/bus/version…), `status: pending\|approved\|rejected`, `isCheck`, unique index `{device, usbId}` |
| Agent check-in / auto-register of a plugged USB | `usbWhileListController/usbCheck.js`, public `POST /api-public/usb-while-list/usb-check/:device` | **exists** — unknown device → created `pending`; returns `{allowed, status}`; default-deny for pending/rejected, allow only `approved` |
| Admin CRUD + list/filter/search | `appApi.js /usb-while-list/*` | **exists** (generic CRUD; no approve/reject/revoke semantics) |
| Device policy flags | `Device.options.blockUsb`; `deviceController/blockUSB.js` | **exists but non-functional** — calls the agent hook, which 501s |
| **Actual enforcement on Windows** | `agent-service systemService.ts lockUSB/unlockUSB` | **GAP** — both `throw NotSupportedError`; `/hook/block-usbstor` returns 501. **Nothing blocks USB today.** |
| USB arrival/removal detection in the agent | — | **GAP** — no watcher; `usbCheck` is only ever called if something posts to it |
| Desktop "unauthorized USB" notification + request button | — | **GAP** |
| Frontend USB admin module | — | **GAP** |
| APPROVED-vs-APPLIED / enforcement-status reporting | — | **GAP** |
| Approver / reason / decidedAt / distinct REVOKED | — | **GAP** (only pending/approved/rejected, no decision metadata) |
| USB-specific audit logging | — | **GAP** (generic AuditLog exists to reuse) |

So ~40% of the backend data layer exists; **the entire enforcement layer, the
decision metadata, the agent detection, the desktop UX, and the admin UI are
missing**, and the one existing enforcement primitive is a stub.

---

## 2. Windows enforcement reality (the critical decision)

The spec requires mass-storage control by default, fail-closed, and that I
**not** claim to block "all USB ports", and **not** disable keyboard/mouse. It
also requires per-*device* approval ("not all devices with the same VID/PID").
On Windows, built-in mechanisms map to that requirement imperfectly:

| Mechanism | Granularity | Blocks already-installed? | Persist/reboot | Risk | Fits "allow one approved stick, block others"? |
|---|---|---|---|---|---|
| **A. USBSTOR `Start=4`** (`HKLM\SYSTEM\CCS\Services\USBSTOR`) | all mass storage, global | partially | persists | low (storage only) | ❌ all-or-nothing |
| **B. Removable Storage Access GP** (`...\RemovableStorageDevices\Deny_All`) | all removable volumes, per-machine/user | yes (access, not driver) | persists | low–med | ❌ global |
| **C. Device Installation Restrictions GP** (Deny/Allow by hardware ID, `...\DeviceInstall\Restrictions`) | **hardware ID (VID/PID), not serial** | only if "apply to already-installed" (which can disable in-use devices) | persists | med–high | ⚠️ per-model, not per-physical-unit |
| **D. Per-instance disable** (`pnputil /disable-device` / devcon, by instance ID incl. serial) | **per physical device** | yes | imperative, re-apply each insert | high if misfired (could hit any class) | ✅ but reactive & fragile |
| **E. 3rd-party / kernel filter driver** | per device, robust | yes | persists | high (signing, maintenance, trust) | ✅ (out of scope: needs signed driver) |

**Honest conclusion:** there is **no built-in Windows policy that cleanly
allow-lists a single physical USB stick by serial while default-denying all
other storage**. Group Policy works at VID/PID granularity (C); true per-serial
control needs reactive per-instance disable (D) or a filter driver (E). This
limitation must be stated to operators and the design must be **fail-closed**.

### Recommended v1 (to confirm): "mass-storage, reactive per-instance deny"
- Agent subscribes to USB device arrival (PnP/WMI `Win32_VolumeChangeEvent` or
  `Win32_DeviceChangeEvent`, event-driven — no tight polling).
- On arrival of a **mass-storage** device (filter by device class / bus; never
  HID/keyboard/mouse/network), collect VID/PID/serial/instanceId, call the
  existing `usb-check/:device`.
- If not `approved` → **disable that specific device instance** (pnputil) so it
  cannot mount, and report status; keyboards/mice/other classes are never
  touched. Approved → leave enabled (re-enable if previously disabled).
- Baseline safety net: optionally also hold USBSTOR behavior per policy, but the
  default-deny is enforced per-instance so approved devices still work.
- Fail-closed: a storage device we cannot identify (no usable id) stays blocked.
- Limits documented: reactive (a brief mount window before disable); revoke
  cannot force-close already-open file handles (only prevents future access /
  disables on next sight); per-instance disable is imperative and re-applied on
  each insertion and after restart from persisted policy.

Alternatives B or C are simpler but global/per-model; E is most robust but needs
a signed driver and is out of scope. **This choice drives the grant schema and
agent design, so it is Decision #1 below.**

---

## 3. Proposed data model (extends existing, no breaking changes)

Reuse `UsbWhitelist` as the **registry + request + grant** record (it already is
one); add decision/enforcement metadata rather than new top-level collections:

- Extend `UsbWhitelist` (additive, optional fields): `requestedBy` (string +
  `source`: `windows-user`|`agent`|`unknown`), `requestedAt`, `decidedBy`
  (ref Admin), `decidedAt`, `decisionReason`, add `revoked` to the `status`
  enum, plus enforcement mirror: `enforcement: { state, appliedAt, lastSyncAt,
  error }` with `state ∈ DISCOVERED|BLOCKED|REQUEST_PENDING|APPROVED|APPLYING|
  APPLIED|REJECTED|REVOKED|ENFORCEMENT_FAILED`. Server owns `status`; agent owns
  `enforcement.state` — the two are never conflated (APPROVED ≠ APPLIED).
- **USB audit log:** reuse the existing `AuditLog` model (new `category: 'usb'`
  entries for request/approve/reject/revoke/enforce) rather than a new table.
- Indexes already include unique `{device, usbId}` (dedupe). Add indexes on
  `{status}`, `{device, status}` for the admin lists.
- Migration: Mongoose is schemaless at the DB layer; no destructive migration —
  new fields default in. A one-off backfill script sets `enforcement.state` for
  existing rows from `status`.

---

## 4. Backend API (follows existing conventions)

Agent (public `/api-public`, no admin token, scoped to the agent's own device):
- `POST /usb-while-list/usb-check/:device` — **exists**; extend to set
  `enforcement.state=BLOCKED/REQUEST_PENDING` and stamp request source.
- `POST /usb-while-list/enforcement/:device` — **new**: agent reports
  APPLIED/ENFORCEMENT_FAILED per usbId (honest APPLIED only on real success).
- `GET /usb-while-list/policies/:device` — **new**: agent pulls the current
  approved/revoked set for its device (polled on the existing cron cadence, or
  pushed via `update-information`), so enforcement survives offline/restart.

Admin (`/api-public`-admin side, behind `isValidAdminToken` + `hasPermission`):
- `GET /usb-while-list/list|filter|search` — **exists** (reused for the tables).
- `POST /usb-while-list/approve/:id` / `reject/:id` / `revoke/:id` — **new**:
  transactional state transition + `AuditLog` + decision metadata; guarded
  against double-processing and two-admin races (conditional update on current
  status). `hasPermission('update')`.
- `GET /usb-while-list/overview` — **new**: counts for the dashboard.

Security: agent routes trust only the `:device` the agent owns (verified against
the device record / its known address), never a client-supplied status; approval
is admin-only; desktop/renderer can never set `approved`.

---

## 5. Agent-service (enforcement layer) — pending Decision #1

Add a `usbService.ts`: event-driven arrival/removal watcher, identity collection,
local policy cache (persisted to `config.json`, applied by `initStates()` on
restart — default-deny when no trusted policy), per-instance enforcement per the
chosen mechanism, and enforcement-status reporting. Reuses the existing SSE
`/events` to tell the desktop about an unauthorized device. No new tight polling;
no new IPC channel beyond one SSE event type + one local route.

## 6. Desktop — notification + request
New SSE event `usb-unauthorized` → main process shows a notification/modal
(device name, manufacturer, serial, computer name) with "Gửi yêu cầu đăng ký" /
"Không cho phép". Dedupe per usbId per connect session; request goes
desktop→agent→backend. "Không cho phép" only closes the prompt — the device
stays blocked by the agent. The desktop never flips enforcement.

## 7. Frontend — `Device Management > USB Control`
Tabs: Overview (live counts), Approval Requests (search/filter/paginate,
approve/reject modals with reason, server-approval **and** agent-enforcement
shown separately), Registered Devices / Device detail (identity, computer,
history, policy, enforcement + last sync, revoke), Audit Logs. Built on the
existing design system + `DataTable`.

---

## 8. Open decisions (need your call — Phase 2 gate)

1. **Enforcement mechanism** (drives everything): recommended v1 = mass-storage,
   reactive per-instance deny (D), fail-closed; vs global USBSTOR/Removable
   Storage deny (A/B, simpler but all-or-nothing); vs GP hardware-ID allow/deny
   (C, per-model not per-serial); vs filter driver (E, out of scope).
2. **Approval granularity:** per physical device (serial) per computer
   (recommended) — accepting that Windows GP alone can't do per-serial, so (D) is
   required for it; or per VID/PID per computer (works with C but approves all
   identical models).
3. **Scope:** per-computer (recommended/default) vs multi-computer grants.
4. **"Apply to already-installed devices":** off (safer, only governs new
   insertions) vs on (can disable a device already in use) — affects risk.

## 9. Risks / limits (must be surfaced in the product)
- No Windows host in this environment: enforcement **cannot be verified here**;
  agent tests will be logic/mocked and labelled as such. We will not claim USB
  is actually blocked until verified on real Windows with admin/SYSTEM rights.
- Revoke prevents future access / disables on next sight; it does **not**
  force-close open file handles on an already-mounted volume.
- Requires the service to run as SYSTEM/admin; without it, enforcement fails and
  must be reported as `ENFORCEMENT_FAILED`, never silently "applied".
- Per-instance disable is reactive: a short window exists between mount and
  disable; fail-closed minimises but cannot fully eliminate it without a driver.

## 10. Files expected to change (by phase, after Decision #1)
- Backend: `models/appModels/UsbWhitelist.js` (+fields), new approve/reject/
  revoke/enforcement/policies/overview controllers + routes, `AuditLog` reuse,
  backfill script, tests under the existing test setup.
- Agent: `src/services/usbService.ts` (new), wire into `index.ts`/`initStates`,
  `localServer.ts` (+ one route), `agentConfig.ts` (+policy cache fields),
  recompile `dist/`, tests in `test/`.
- Desktop: `shared/ipc.ts`, `main/agent.ts` + `main/index.ts` (SSE event →
  notification + request IPC), `preload`, a small renderer notification.
- Frontend: new `USB Control` module (routes, pages, redux slice, DataTable
  configs, i18n), menu entry.
