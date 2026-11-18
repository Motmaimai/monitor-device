# Device history workspace

The redesign applies to every `/device/history/:id` route, including the device in the request.

## Interaction

- The device-list row menu no longer exposes Block/Unblock Install, Settings or Task Manager.
  Other row actions and existing policies remain available through their original screens.
- History opens on the latest two snapshots returned by the existing device-scoped list API.
- A timeline includes timestamps with seconds and a short snapshot ID to distinguish records
  captured within the same minute. Dates use `created`, falling back to `updated` for legacy rows.
- Select a snapshot to inspect it and compare it with its previous available record. Selecting
  the last row on a non-final page loads the following page to obtain its preceding snapshot.
- Before/after selectors can compare any loaded pair. Earlier snapshots become available by
  navigating timeline pages; the selector retains snapshots from pages already opened.
- Date filtering resets the loaded choices. Paging and refresh retain the current date filter.
- Hardware, software and OS/network counters summarize only the selected pair. They also act
  as category filters. Search checks component names and both before/after values.
- Snapshot overview provides a compact configuration summary and searchable software table.
  Full system details open in a drawer instead of occupying several screens of the history page.
- CSV exports all matching changes for the selected pair, including the two timestamps.
- English/Vietnamese labels, keyboard-focusable timeline controls, responsive layout and existing
  light/dark theme tokens are preserved.

## Comparison semantics

Comparison runs on the immutable snapshot objects already retrieved by the UI. No backend route
or database schema changes are required. The former ten-day change endpoint is not used here.

- Hardware: processor, installed RAM and modules, disks, board/firmware, GPU/displays and
  USB/audio/printer/Bluetooth configuration.
- Software: additions, removals and changed versions. Match unchanged entries first, then stable
  installer identities; a changed installer key is paired by name+publisher only if unambiguous.
  Side-by-side versions and different publishers are not blindly merged.
- RAM usage, CPU load, printer activity, GPU driver version and other volatile runtime counters
  do not become hardware changes. Collection order and duplicate app entries do not create events.
- Missing sections are identified as not compared. They are not treated as empty inventories.
  A single snapshot cannot establish a change; an observed empty array can establish removal.
- Counts are changed rows in the selected pair, not the number of physical replacement operations
  or a complete activity log between snapshots. Changes that occur and revert between scans are
  not observable, and registry-only inventories cannot establish all portable app activity.

## Validation

- Focused comparison tests: `node --test src/modules/DeviceModule/HistoryDeviceModule/snapshotDiff.test.mjs`
  from `frontend/` — 14 cases.
- ESLint: modified frontend components, comparator/tests and English/Vietnamese dictionaries.
- Frontend manifest build: `npm.cmd run build:production`.
- Browser inspection was stopped by the user's physical Escape key before visual verification;
  no live UI inspection, responsive screenshots or end-to-end browser result is claimed.

Existing software-detection work in the workspace is preserved. This change does not toggle any
installed agent protection or modify device records.
