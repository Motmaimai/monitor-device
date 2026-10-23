# System Information component — design plan

Goal: turn the 18 flat key/value tabs into a structured, robust IT-monitoring view that never
crashes on partial data, labels fields and units correctly, shows real capacity where valid data
exists, and only presents categories that actually have data — while keeping the
`SystemInfo({ systemInfo, position })` contract and every existing field.

Reuses the monitoring design system added earlier on this branch (`style/theme.js` tokens,
`style/partials/monitor.css`, `components/Monitor`) and antd 5 — no new dependencies.

## 1. Information architecture

A compact **identity header** (always, when any identity data exists) plus a reduced set of
**tabs**, each rendered only when it has data. Tab placement still follows `position`.

| Tab | Sections (shown only if present) | Source fields |
|---|---|---|
| Overview | Identity header + summary specs (CPU, RAM total, storage total, OS, primary IP) | `system, osInfo, cpu, mem, fsSize, networkInterfaces, uuid` |
| Hardware | Processor; Memory (capacity bar + DIMMs); Storage (per-volume capacity bars + disk hardware); Graphics; Displays; Audio; USB; Bluetooth; Printers; Battery | `cpu, cpuCache, mem, memLayout, fsSize, diskLayout, graphics.*, audio, usb, bluetoothDevices, printer, battery` |
| Operating system | OS; Versions; Identifiers (uuid, copyable); Windows licence | `osInfo, versions, uuid, windowsKey` |
| Network | Interface panels; default route; Wi-Fi | `networkInterfaces, networkInterfaceDefault, networkGatewayDefault, wifiNetworks` |
| Software | Installed programs (searchable table) | `program` |
| Services | Services (searchable/filterable table) | `services` |
| Licences | Office products | `office` (+ Windows licence cross-linked from OS) |

Tabs whose underlying data is entirely absent are not rendered (e.g. a desktop with no battery,
Wi-Fi, Office, or services shows fewer tabs rather than empty ones). If `systemInfo` is null/empty,
a single empty state is shown instead of a tab strip.

## 2. Field → visualization mapping

| Data type | Representation |
|---|---|
| Device identity (hostname, make/model, OS, arch) | `IdentityHeader`: title + subtitle + fact chips |
| Long identifiers (UUID, serial, MAC) | `CopyableValue`: truncated, monospace, click-to-copy |
| Small spec groups (CPU, BIOS, baseboard, OS) | `SpecGrid`: labelled key/value, responsive columns |
| Memory total vs used (valid denominator) | `CapacityBar` (used/total, %); DIMMs as spec panels |
| Filesystem volumes (`fsSize`: size/used/use%) | one `CapacityBar` per volume, labelled by mount |
| Repeated hardware units (GPU, display, audio, USB, printer, DIMM, NIC) | `SpecPanel` per item (titled card with a spec grid) |
| Network interfaces | `SpecPanel` per interface: name, IPv4/IPv6, MAC (copy), speed, state badge |
| Booleans | explicit "Yes"/"No" text (never colour-only) |
| Large collections (programs, services) | searchable antd `ProTable` (kept) |
| Secondary/raw fields | shown inside the relevant spec grid, humanized; empty values omitted |
| Missing value | consistent "—" via the formatter (never a blank row or a crash) |

**Data-integrity rules honoured:** capacity bars are rendered only when `total > 0` and
`used`/`available` are present (`mem`, `fsSize`). No CPU %, no synthetic health score, no invented
history, no "live" framing of a static snapshot. `currentLoad`/`battery.percent` are shown as
plain labelled values only when present, not as gauges implying real-time telemetry.

## 3. Reusable subcomponents (`components/System/kit.jsx`)

- `IdentityHeader({ title, subtitle, facts })` — device identity band.
- `Section({ title, hint, children, empty })` — titled block with a built-in empty state.
- `SpecGrid({ specs })` — responsive labelled key/value grid; omits empty values.
- `SpecPanel({ title, badge, specs })` — titled sub-card for one unit in a collection.
- `CapacityBar({ label, used, total, sub })` — antd `Progress` with used/total text; renders
  nothing unless the denominator is valid.
- `CopyableValue({ value, mono })` — truncated value + copy button (antd `Typography.Text` copyable).
- `EmptyState({ text })` — consistent "not collected" block.
- Helpers: `humanizeKey` (field dictionary → human label), `formatValue` (booleans, bytes, speeds,
  dates, arrays), `formatBytes`, `toSpecs(obj, order?)` (object → ordered, non-empty spec list).

Existing reuse: `components/Monitor` tokens/classes and `ProTable` for the two tables.
`InfoCard`/`InfoList` are **not** touched (shared with `ChangeInfo`).

## 4. Layout & responsive rules

- Identity header: flex, wraps fact chips; truncates long hostnames/IDs with copy access.
- `SpecGrid`: CSS grid `repeat(auto-fill, minmax(220px, 1fr))` — 1 column in a narrow drawer, more
  on a wide page; no fixed widths, no horizontal overflow.
- Collections: responsive grid of `SpecPanel`s (`minmax(260px, 1fr)`).
- Tables keep horizontal scroll within their own container.
- Works at drawer width (~320px) through full page; `position` still switches tab side.

## 5. Loading / empty / error states

The component is presentational, so "loading/error" is the parent's job; within the data it
receives:
- `systemInfo` null/undefined/`{}` → one `EmptyState` ("No system information collected"), no tabs.
- A tab with no data → not rendered (so there is never an empty tab).
- A section with no data → `Section` shows its own small empty note (used only when a tab mixes
  present and absent sections).
- Individual missing fields → "—"; a valid `0`, a missing field, and a blank are visually distinct
  (0 renders as `0`, missing renders as `—`, booleans as Yes/No).
- Every sub-object access is guarded, so partial/history data renders what exists and nothing throws.

## 6. Accessibility

- Tab labels are text with an inline icon that has an accessible name; not image-only.
- Status/boolean values carry text, never colour alone; interface state uses a text badge.
- Copy buttons use antd copyable (keyboard-focusable, labelled); focus states from the theme.
- Semantic headings for sections; contrast from the existing tokens (light/dark).

## 7. Implementation steps

1. `components/System/kit.jsx` — primitives, field dictionary, formatters (task 11).
2. Rewrite `SystemInfo.jsx` — identity header + data-driven tabs/sections via the kit; keep
   `position`; compute present tabs from the data; reuse `ProgramItem`/`ServiceItem` (hardened).
3. Replace the 16 flat `*Item.jsx` renderers with robust section components (or inline section
   builders in `SystemInfo`), deleting files left unused; keep `ProgramItem`, `ServiceItem`.
4. Harden the two tables (null guards, stable `rowKey`).
5. Add component styles to `style/partials/monitor.css` (reusing tokens).
6. Validate all four consumers with full / partial / empty / missing-field / multi-NIC / long-name
   data; run build + lint; capture screenshots (task 13).

## 8. Compatibility risks & mitigations

- **Contract**: keep `{systemInfo, position}`; verified no consumer depends on internal DOM/tabs.
- **Shared helpers**: do not edit `InfoCard`/`InfoList` (ChangeInfo depends on them).
- **Field loss**: the redesign maps every previously-shown field into a section; `fsSize` is added.
  A diff check confirms no field key is dropped.
- **History snapshots**: treated as partial by construction (all sub-objects optional).
