# System Information component — changelog

Redesign of the shared `components/System/SystemInfo.jsx`. Companion docs:
`SYSTEM_INFORMATION_AUDIT.md`, `SYSTEM_INFORMATION_DESIGN_PLAN.md`. No backend, API-contract or
database change. Public contract preserved: `SystemInfo({ systemInfo, position })`.

## Files

**Added**
- `components/System/kit.jsx` — presentation primitives (`SpecGrid`, `SpecPanel`, `CapacityBar`,
  `CopyableValue`, `Section`, `EmptyState`, `StateBadge`, `PanelGrid`) and a field dictionary +
  formatters (`humanizeKey`, `formatValue`, `formatBytes`, `toSpecs`, `hasAny`). Every helper
  treats its input as optional.
- `components/System/sections.jsx` — data-driven section renderers (Processor, Memory, Storage,
  Graphics, Displays, Audio, USB, Bluetooth, Printers, Battery, Mainboard & firmware, Operating
  system, Network, Wi-Fi, Licensing). Each returns `null` when its data is absent.

**Rewritten**
- `components/System/SystemInfo.jsx` — identity header + a reduced set of tabs (Hardware,
  Operating system, Network, Software, Services), each rendered only when it has data. Keeps the
  `{ systemInfo, position }` contract; `position` still drives `tabPosition`.
- `components/System/ProgramItem.jsx`, `ServiceItem.jsx` — kept as searchable tables (the right
  tool for large collections); now guard null fields, react to `siData` changes via `useMemo`
  (the old `useEffect([])` left them stale), paginate, and show an empty state.

**Deleted** (unused after the rewrite — imported only by `SystemInfo.jsx`, verified repo-wide):
`SystemInfoItem`, `CPUItem`, `MemoryInfoItem`, `GraphicsItem`, `DisplayItem`, `BatteryItem`,
`OSItem`, `StorageDevicesItem`, `NetworkInterfacesItem`, `WifiNetworksItem`, `AudioItem`,
`BluetoothItem`, `PrintersItem`, `USBItem`, `WindowsItem`, `OfficeItem`.

**Unchanged (shared, out of scope):** `components/InfoCard`, `components/InfoList`, and the
`*CardItem.jsx` files + `ChangeInfo.jsx` that use them.

**Styles:** section/panel/grid/capacity/identity styles appended to
`style/partials/monitor.css`, built entirely on the existing `--md-*` design tokens (light/dark).

**i18n:** `operating_system`, `no_system_information`, `publisher` added to `en_us` and `vi_vn`.

## UI / interaction improvements

- **System identity header** (always, when identity data exists): hostname, OS edition + arch +
  build, manufacturer/model, and fact chips (CPU, RAM, primary IPv4/MAC, UUID with copy).
- **Human field labels & units** from a dictionary (`Physical cores`, `Max speed`, `Partial key`…)
  instead of raw uppercased keys; booleans render as `Yes/No` everywhere.
- **Capacity bars** from valid data only: physical memory (`mem.total`/`used`), each filesystem
  volume (`fsSize`: size/used/use%, free caption), battery charge (percent). No bar renders without
  a valid denominator.
- **`fsSize` is now shown** (collected but never displayed before) — real volume capacity.
- **Collections as panels**: GPUs, displays, DIMMs, disks, NICs, Wi-Fi, audio, USB, Bluetooth,
  printers each render as a titled spec panel; NICs carry a state badge (up/down/unknown) and
  copyable IPv4/IPv6/MAC.
- **Copy** on long identifiers (UUID, serials, MAC) via antd copyable.
- **Only non-empty tabs/sections** are rendered — no empty tabs; a device with no inventory shows a
  single clear empty state.
- **Tables kept** for Programs and Services (searchable/paginated), with null guards and a
  `publisher` column added to Programs.
- Tab labels are text + an icon with an accessible name (was PNG `<Image>` only).

## Data fields preserved

Every sub-object the old component displayed is mapped into a section: `system/bios/baseboard/
chassis` → Mainboard; `cpu/cpuCache` → Processor; `mem/memLayout` → Memory; `diskLayout` (+ added
`fsSize`) → Storage; `graphics.controllers/displays` → Graphics/Displays; `battery`, `osInfo/uuid/
versions` → Operating system; `networkInterfaces`/default/gateway + `wifiNetworks` → Network;
`audio/bluetoothDevices/printer/usb` → their panels; `program`/`services` → tables; `windowsKey/
office` → Licensing. No field group was dropped.

Deliberate reductions (documented): the per-service `cpu`/`mem` columns (consistently `0` in the
stored `si.services` snapshot — static, not telemetry) are not shown; empty values (blank
voltage/serial rows, etc.) are omitted rather than printed as blanks.

## Data-integrity

No fabricated metrics. Capacity bars use only valid total+used; no CPU %, no synthetic health
score, no invented history; a static snapshot is never framed as live telemetry. Battery
capacities are shown as raw values in their reported unit, not mis-formatted as bytes; NIC speed is
Mbps, CPU speed GHz (the overloaded `speed` key is disambiguated per section).

## Consumers

All four reviewed; none depends on internal DOM/CSS/tabs, so no consumer code changed:
`MonitorDeviceModule/MonitorDeviceItem.jsx` (`top`), `HistoryDeviceModule/HistoryDeviceItem.jsx`
(`top`), `ReadDeviceModule/ReadDeviceItem.jsx` (default `left`), `Forms/DeviceForm.jsx` (`top`).

## Tests executed

- Production build `vite build --mode production`: **pass** (0 errors).
- ESLint on the new/changed System files: **0 errors** (dev-only `react-refresh` warnings remain,
  matching the rest of the codebase).
- Rendered through the real app (Vite dev + seeded backend + MongoDB) with Playwright, device
  detail page (`MonitorDeviceItem`, `position="top"`), dark + light + 390px:
  - **Full device** (every sub-object, 2 DIMMs, 2 disks, 2 GPUs, 3 NICs incl. down/loopback, Wi-Fi,
    Office, 40 programs, 25 services, a very long username): renders with capacity bars, panels,
    copyable IDs; no console/page errors from the component.
  - **Partial device** (only cpu/mem/osInfo/battery/1 NIC): only Hardware/OS/Network tabs appear;
    no crash.
  - **Empty device** (hostname only): identity header + a single OS tab with the computer name; no
    empty tabs, no crash.
  - Confirmed and fixed during verification: NIC speed unit (Mbps, not GHz) and battery charge/
    capacity units (percent / raw, not bytes).

Not executed: the `position="left"` consumer (`ReadDeviceItem`) and `DeviceForm` were not opened in
the browser (no seeded route readily reachable), but they render the identical component with the
same device-document shape, differing only in antd tab placement — low risk.

## Remaining / limitations

- Field labels cover the common `systeminformation` keys; an unknown key falls back to a humanized
  spelling (correct, just not curated).
- Deep/rare nested structures beyond one level (e.g. `cpu.cache` object) are summarized by the
  dedicated Cache sub-section rather than recursed generically.
