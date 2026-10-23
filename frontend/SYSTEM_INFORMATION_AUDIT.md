# System Information component — audit

## 1. Location

Shared component: `frontend/src/components/System/SystemInfo.jsx`
(`export default function SystemInfo({ systemInfo, position = 'left' })`).

It renders an antd `Tabs` with 18 tabs, each a category component in
`frontend/src/components/System/*Item.jsx`. Those 18 files
(`SystemInfoItem`, `CPUItem`, `MemoryInfoItem`, `GraphicsItem`, `DisplayItem`, `BatteryItem`,
`OSItem`, `StorageDevicesItem`, `NetworkInterfacesItem`, `WifiNetworksItem`, `AudioItem`,
`BluetoothItem`, `PrintersItem`, `USBItem`, `ProgramItem`, `WindowsItem`, `OfficeItem`,
`ServiceItem`) are imported **only** by `SystemInfo.jsx` (verified repository-wide).

Shared helpers `components/InfoCard` and `components/InfoList` are also used by
`components/System/ChangeInfo.jsx` and the `*CardItem.jsx` files (16 importers), so their public
shape must be preserved; they are **out of scope** and left unchanged.

## 2. Consumers (usage matrix)

All four pass a single object as `systemInfo` and rely on no other prop except `position`.

| Consumer | File | Usage | Data provided | `position` | Problems today | Compatibility requirement |
|---|---|---|---|---|---|---|
| Device detail (monitor) | `modules/DeviceModule/MonitorDeviceModule/MonitorDeviceItem.jsx` | `<SystemInfo systemInfo={systemInfo} position="top" />` | The device document from `device/read/:id`, or a live `device/systeminformation/:id` / `installed-apps/:id` snapshot swapped in | `top` | shares the crash/empty issues below | keep `{systemInfo, position}` |
| Device history | `modules/DeviceModule/HistoryDeviceModule/HistoryDeviceItem.jsx` | `<SystemInfo systemInfo={historyData} position="top" />` | A `DeviceHistory` snapshot row (may be missing many sub-objects) | `top` | most likely to hit missing-field crashes | same |
| Device read | `modules/DeviceModule/ReadDeviceModule/ReadDeviceItem.jsx` | `<SystemInfo systemInfo={selectedItem} />` | Full device document | `left` (default) | same | same |
| Device form (update) | `modules/DeviceModule/Forms/DeviceForm.jsx` | `<SystemInfo systemInfo={current} position="top" />` | Device document being edited | `top` | same | same |

No consumer overrides the component's internal CSS, reads its DOM, or depends on a specific tab
being present. The only contract is the two props.

## 3. Field inventory

`systemInfo` is a device-document-shaped object. Sub-objects are produced by `systeminformation`
on the agent (`SYSTEM_OBJECT`) plus a few app fields. Fields actually read by the component today:

| Group | Source field | Shape | Rendered by |
|---|---|---|---|
| System | `system` `{manufacturer, model, version, serial, uuid, sku, virtual}` | object | SystemInfoItem |
| BIOS | `bios` `{vendor, version, releaseDate, revision}` | object | SystemInfoItem |
| Baseboard | `baseboard` `{manufacturer, model, version, serial, …}` | object | SystemInfoItem |
| Chassis | `chassis` `{manufacturer, model, type, version, serial, …}` | object | SystemInfoItem |
| CPU | `cpu` `{manufacturer, brand, speed, speedMin, speedMax, cores, physicalCores, processors, socket, …}` | object | CPUItem |
| CPU cache | `cpuCache` `{l1d, l1i, l2, l3}` (bytes) | object | CPUItem |
| Memory | `mem` `{total, free, used, active, available, …}` (bytes) | object | MemoryInfoItem |
| Memory layout | `memLayout[]` `{size, bank, type, clockSpeed, formFactor, manufacturer, partNum, serialNum, voltage*}` | array | MemoryInfoItem |
| Graphics | `graphics.controllers[]` `{vendor, model, vram, …}` | array | GraphicsItem |
| Displays | `graphics.displays[]` `{vendor, model, resolutionX/Y, …}` | array | DisplayItem |
| Battery | `battery` `{hasBattery, percent, isCharging, maxCapacity, …}` | object | BatteryItem |
| OS | `osInfo` `{platform, distro, release, build, arch, hostname, fqdn, …}` | object | OSItem |
| OS uuid | `uuid` `{os, hardware, macs}` | object | OSItem |
| Versions | `versions` `{kernel, node, npm, …}` | object | OSItem |
| Disk layout | `diskLayout[]` `{device, type, name, vendor, size, interfaceType, serialNum, …}` | array | StorageDevicesItem |
| Filesystems | `fsSize[]` `{fs, type, size, used, available, use, mount}` | array | **not rendered today** |
| Network | `networkInterfaces[]` `{iface, ifaceName, ip4, ip6, mac, speed, type, operstate, default, internal, …}` | array | NetworkInterfacesItem |
| Default net | `networkInterfaceDefault`, `networkGatewayDefault` | string | NetworkInterfacesItem |
| Wi-Fi | `wifiNetworks[]` `{ssid, quality, channel, …}` | array | WifiNetworksItem |
| Audio | `audio[]` `{manufacturer, name, type, …}` | array | AudioItem |
| Bluetooth | `bluetoothDevices[]` `{manufacturer, name, …}` | array | BluetoothItem |
| Printers | `printer[]` `{name, model, status, …}` | array | PrintersItem |
| USB | `usb[]` `{name, vendor, type, …}` | array | USBItem |
| Programs | `program[]` `{DisplayName, InstallDate, Publisher, …}` | array | ProgramItem (table) |
| Services | `services[]` `{name, running, startmode, pids, cpu, mem}` | array | ServiceItem (table) |
| Windows licence | `windowsKey` `{serviceVersion, name, keyLast5, licenseStatus, …}` | object | WindowsItem |
| Office licence | `office[]` `{productName, last5Key}` | array | OfficeItem |

No fields are intentionally dropped by the redesign; `fsSize` is **added** (it is collected but
was never shown).

## 4. Current UI / UX problems

**Correctness / robustness (highest priority)**
- Most category components read their sub-object inside `useEffect([])` with **no guard**:
  `Object.keys(siData.system)`, `siData.diskLayout.map`, `siData.graphics.controllers`,
  `siData.wifiNetworks.map`, `siData.battery`, etc. If the field is missing — common for history
  snapshots and partially-reported devices — `Object.keys(undefined)` / `.map` throws and the tab
  crashes (blank tab, console error). Only `NetworkInterfacesItem` and `ServiceItem` were guarded.
- `StorageDevicesItem` calls `drive.vendor.toUpperCase()` → throws when `vendor` is null.
- `fsSize` (real capacity: size/used/use%) is collected but never displayed; storage shows only
  the raw `diskLayout` hardware list, with no capacity indicator.

**Presentation**
- Everything is `Object.keys` → `KEY.toUpperCase()` + raw value in a flat 2-column list. Labels are
  machine keys (`SPEEDMIN`, `PHYSICALCORES`, `KEYLAST5`), not human labels.
- Inconsistent booleans: `'Yes'/'No'`, `'True'/'False'`, `'TRUE'/'FALSE'` across components.
- Units are ad-hoc: CPU speed always `+'GHz'` (even for counts via a `JSON.stringify(key)` hack),
  memory layout prints `"{formatBytes} bytes"` (double unit), cache bytes mixed with non-byte keys.
- No system identity header; the operator cannot tell at a glance which machine this is.
- 18 tabs are always shown, including empty ones (no wifi / bluetooth / printers on most desktops),
  each rendering an empty card or a column of `—`.
- Empty voltage/serial/part-number fields in memory layout are printed as blank rows.
- Long identifiers (UUID, serials) have no copy affordance and can overflow.

**Bugs**
- `WifiNetworksItem` card title is `detected_usb_devices` (copy-paste).
- `USBItem` label is `graphic.vendor === '' ? graphic.name : graphic.name` (both branches equal).
- `MemoryInfoItem` shows empty `voltageConfigured/Min/Max`, `serialNum`, `partNum` as blank.

**States**
- No loading skeleton, no empty state, no per-tab "not collected" state. A device with no data
  renders 18 tabs of blanks; a missing sub-object renders a crash, not a message.

**Accessibility / responsive**
- Tab labels are PNG images (`<Image>`), not text+icon; no accessible names.
- Fixed 2-column `InfoList` (antd `span={12}`) does not adapt to narrow drawers.
- Running/stopped only distinguished by colour tags — they do carry text, so this is acceptable.

**Performance / code quality**
- Each component copies derived data into `useState` inside `useEffect([])` though the parent
  already remounts them with a `key` on data change — the state is pointless; `useMemo` suffices.
- `formatBytes` re-declared in several files; `InfoList` uses `shortid` for React keys.

## 5. Data dependencies

The component is **presentational**: it renders the `systemInfo` object its parent provides and
makes no API calls of its own. `MonitorDeviceItem` swaps in live `device/systeminformation/:id`
and `installed-apps/:id` results; the redesign must keep rendering whatever object is passed,
including partial ones. No permission logic lives in the component (the parent pages gate access).

## 6. Compatibility constraints

- Preserve the public interface `SystemInfo({ systemInfo, position })`; `position` must keep
  controlling tab placement (`top` / `left`).
- Do not change `components/InfoCard` or `components/InfoList` (shared with `ChangeInfo` and the
  `*CardItem` files).
- No backend, API-contract or database changes; render only fields already present.
- Keep all information currently shown accessible; the Programs and Services tables are genuinely
  the right representation for large collections and are retained.

## 7. Risks

- History snapshots are the most likely to carry partial data → the redesign must treat every
  sub-object as optional and never crash.
- The four consumers render the component in both a full-width page and `position="top"` contexts;
  the layout must work from a narrow drawer up to a wide page.
