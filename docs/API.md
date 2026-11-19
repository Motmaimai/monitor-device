# API reference

[Documentation home](../README.md)

This is a curated route reference, not a generated OpenAPI contract. Inspect current route
and controller source before writing integrations. `/api-docs` serves `backend/swagger.json`,
which may not cover newer modules. Paths in tables are absolute application paths.

## Authentication boundaries

| Label            | Meaning                                                                                                  |
| ---------------- | -------------------------------------------------------------------------------------------------------- |
| Public           | No administrator JWT middleware at the router mount; does not mean suitable for public Internet exposure |
| Admin JWT        | `token` header, validated account/session and route action permissions                                   |
| Restricted admin | Admin JWT plus module guard for administrative roles                                                     |
| Host nonce       | Remote session ID and nonce, checked by remote controller                                                |

Most APIs return `{ success, result, message }`, but errors, CSV, PDFs and SSE have different formats.
Read response handlers rather than assuming every HTTP 200 indicates success. This reference does
not imply backend Factory/Part data scoping is complete.

## Authentication and administration

| Method | Endpoint                                       | Description                            | Authentication                                 |
| ------ | ---------------------------------------------- | -------------------------------------- | ---------------------------------------------- |
| POST   | `/api/login`                                   | Sign in                                | Public; credentials checked                    |
| POST   | `/api/register`                                | Existing account registration handler  | Public; review before exposure                 |
| POST   | `/api/logout`                                  | End authenticated login                | Admin JWT                                      |
| GET    | `/api/admin/profile`                           | Current profile                        | Admin JWT / read                               |
| GET    | `/api/admin/list`                              | Account listing                        | Admin JWT / read                               |
| POST   | `/api/admin/create`                            | Create administrator account           | Admin-only permission check                    |
| PATCH  | `/api/admin/update/:id`                        | Update account                         | Admin-only permission check                    |
| GET    | `/api/setting/listAll`                         | Read settings; SMTP password is masked | Admin JWT / read                               |
| PATCH  | `/api/setting/updateBySettingKey/:settingKey?` | Update supported setting               | Route permission; protected email keys blocked |
| GET    | `/api/factory/list`                            | Factory directory                      | Admin JWT / read                               |
| GET    | `/api/part/list`                               | Part directory                         | Admin JWT / read                               |
| GET    | `/api/tool-version/list`                       | Agent/tool release records             | Admin JWT / read                               |

Login request shape (`username`, `password`, optional `remember`) is implemented by
`controllers/coreControllers/authJwtController/login.js`:

```http
POST /api/login
Content-Type: application/json
Origin: http://localhost:5173

{"username":"operator","password":"<local-password>","remember":false}
```

A successful response includes `success: true` and `result.token`, together with selected
account fields. Use `token: <result.token>` on protected requests. The client also uses cookies;
cookie flags require verification for the selected HTTP/HTTPS and origin setup. No real credential
or reusable token is included here.

## Devices, monitoring and history

| Method | Endpoint                                            | Description                                          | Authentication                               |
| ------ | --------------------------------------------------- | ---------------------------------------------------- | -------------------------------------------- |
| GET    | `/api/device/list`                                  | Paginated device search                              | Admin JWT / read                             |
| GET    | `/api/device/read/:id`                              | Full stored device                                   | Admin JWT / read                             |
| PATCH  | `/api/device/update/:id`                            | Managed device update                                | Admin JWT / update                           |
| GET    | `/api/device/summary-overview`                      | Fleet summary                                        | Admin JWT / read                             |
| GET    | `/api/device/systeminformation/:id`                 | Endpoint collection/action                           | Admin JWT / read                             |
| GET    | `/api/device/installed-apps/:id`                    | Endpoint installed applications                      | Admin JWT / read                             |
| GET    | `/api/device-history/list`                          | Snapshot listing                                     | Admin JWT / read                             |
| GET    | `/api/device-history/check-change/:deviceId`        | Change overview                                      | Admin JWT / read                             |
| GET    | `/api/device-history/check-change-detail/:deviceId` | Change detail                                        | Admin JWT / read                             |
| POST   | `/api-public/device/create`                         | Device registration/update path                      | Public router                                |
| POST   | `/api-public/device/inventory/:id`                  | Inventory upload and server-side software evaluation | Public router                                |
| POST   | `/api-public/device/heartbeat/:id`                  | Heartbeat/online status                              | Public router                                |
| POST   | `/api-public/device/license/:id`                    | Collected licensing metadata                         | Public router                                |
| GET    | `/api-public/device/read/:id`                       | Legacy device read surface                           | Public router                                |
| POST   | `/api-public/device-history/create`                 | Legacy direct history creation                       | Public router                                |
| GET    | `/download/device/device-:id.pdf`                   | Current device PDF report                            | Separate download router; no admin JWT mount |

Heartbeat body example, verified against `heartbeatDevice.js`:

```json
{ "online": true }
```

Inventory body is a top-level inventory object, with a `program` array when supplied. The
controller strips managed fields such as `licensedSoftware`, `info` and server violation flags.
Concurrent writes can return 409; retry from a fresh state instead of overwriting management data.
Do not treat a device ObjectId as an authentication credential.

## Software and email

| Method      | Endpoint                                    | Description                                 | Authentication                        |
| ----------- | ------------------------------------------- | ------------------------------------------- | ------------------------------------- |
| GET         | `/api/software-check/list`                  | Blacklist rules                             | Admin JWT / read                      |
| POST        | `/api/software-check/create`                | Create rule                                 | Admin JWT / create                    |
| PATCH       | `/api/software-check/update/:id`            | Update rule and schedule re-evaluation      | Admin JWT / update                    |
| POST        | `/api/software-check/preview`               | Validate and evaluate sample without saving | Admin JWT / read                      |
| GET         | `/api/device/software-device`               | Installed software inventory                | Admin JWT / read                      |
| GET         | `/api/device/software-violations/:deviceId` | Device findings with exceptions             | Admin JWT / read                      |
| POST        | `/api/device/license-software/:deviceId`    | Approve device software exception           | Admin JWT; inspect route action guard |
| POST        | `/api/device/unlicense-software/:deviceId`  | Remove approved exception                   | Admin JWT; inspect route action guard |
| GET         | `/api/device/windows-device`                | Windows inventory                           | Admin JWT / read                      |
| GET         | `/api/device/office-device`                 | Office inventory                            | Admin JWT / read                      |
| GET / PATCH | `/api/alert-email/settings`                 | Read masked / save SMTP and policy          | Restricted admin                      |
| GET         | `/api/alert-email/preview`                  | Synthetic template preview                  | Restricted admin                      |
| GET         | `/api/alert-email/deliveries`               | Latest 50 notification deliveries           | Restricted admin                      |
| POST        | `/api/alert-email/test`                     | Explicit real SMTP test                     | Restricted admin                      |

SMTP test body:

```json
{ "recipient": "it@example.com" }
```

This sends a real email using saved settings; it is not a dry run. The controller has a
30-second per-process/per-user throttle. Test success means the SMTP transport accepted the
request, not proof of inbox delivery. See [software detection](software-detection-v2.md) and
[notification operations](software-email-alerts.md) for complete input and delivery semantics.

## USB, maps, audit and backups

| Method      | Endpoint                                         | Description                              | Authentication              |
| ----------- | ------------------------------------------------ | ---------------------------------------- | --------------------------- |
| GET         | `/api/usb-while-list/list`                       | USB decision inventory                   | Admin JWT / read            |
| POST        | `/api/usb-while-list/approve/:id`                | Approve access                           | Admin JWT / update          |
| POST        | `/api/usb-while-list/reject/:id`                 | Reject request                           | Admin JWT / update          |
| POST        | `/api/usb-while-list/revoke/:id`                 | Revoke approval                          | Admin JWT / update          |
| POST        | `/api-public/usb-while-list/usb-check/:device`   | Agent discovery/check                    | Public router               |
| POST        | `/api-public/usb-while-list/request/:device`     | Request, never grant, access             | Public router               |
| GET         | `/api-public/usb-while-list/policies/:device`    | Agent policy set                         | Public router               |
| POST        | `/api-public/usb-while-list/enforcement/:device` | Agent enforcement feedback               | Public router               |
| GET         | `/api/factory-map/catalog`                       | Map assignment references                | Admin JWT / read            |
| GET         | `/api/factory-map/list`                          | Maps for factory                         | Admin JWT / read            |
| POST        | `/api/factory-map/create`                        | Create map                               | Admin JWT / create          |
| PATCH       | `/api/factory-map/save/:id`                      | Save map revision/placements             | Admin JWT / update          |
| GET         | `/api/audit-log/list`                            | Filtered audit events                    | Restricted admin            |
| GET         | `/api/audit-log/read/:id`                        | Event details                            | Restricted admin            |
| POST        | `/api/audit-log/export`                          | CSV export                               | Restricted admin / download |
| GET         | `/api/audit-log/health`                          | Audit delivery/spool health              | Restricted admin            |
| GET         | `/api/backup/list`                               | Archive catalog                          | Restricted admin            |
| GET / PATCH | `/api/backup/schedules`                          | Read/save monthly schedules              | Restricted admin            |
| POST        | `/api/backup/run`                                | Archive and verified purge; asynchronous | Restricted admin            |
| POST        | `/api/backup/import/:id`                         | Import legacy archive                    | Restricted admin            |
| POST        | `/api/backup/restore/:id`                        | Restore missing records                  | Restricted admin            |

The spelling `usb-while-list` is the existing API contract. Changing it is not part of this
documentation update. Backup run body is `{ "kind": "DeviceHistory" }` or
`{ "kind": "AuditLog" }`; it changes retained data and must not be used as a connectivity test.

## Remote commands and desktop

| Method | Endpoint                                | Description                         | Authentication                            |
| ------ | --------------------------------------- | ----------------------------------- | ----------------------------------------- |
| POST   | `/api/device/exec-cmd/:id`              | Legacy synchronous command          | Admin JWT / read; known privilege concern |
| POST   | `/api/device/exec-cmd/:id/start`        | Start streaming command             | Admin JWT / update                        |
| GET    | `/api/device/exec-cmd/:id/stream`       | SSE output by commandId             | Admin JWT / update                        |
| POST   | `/api/device/exec-cmd/:id/cancel`       | Cancel command                      | Admin JWT / update                        |
| POST   | `/api/device/remote/:id/create`         | Create consent-based remote session | Admin JWT / update                        |
| GET    | `/api/device/remote/:id/stream`         | Controller signaling SSE            | Admin JWT / update                        |
| POST   | `/api/device/remote/:id/signal`         | Controller SDP/ICE/state            | Admin JWT / update                        |
| POST   | `/api/device/remote/:id/end`            | End remote session                  | Admin JWT / update                        |
| GET    | `/api-public/device/remote/host/stream` | Host signaling SSE                  | Host nonce                                |
| POST   | `/api-public/device/remote/host/signal` | Host signaling messages             | Host nonce                                |

Command start accepts `{ cmd, cwd, timeout }`; stream accepts `commandId` and `fromSeq`
query parameters; cancel accepts `{ commandId }`. These routes execute endpoint operations,
not sandboxed previews. Session signaling state is currently process-local. Local service routes
and protocol versions are documented in the [agent contract](../it-agent/IT_AGENT_COMMUNICATION_CONTRACT.md).
