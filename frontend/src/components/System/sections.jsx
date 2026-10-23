import {
  CapacityBar,
  CopyableValue,
  EmptyState,
  PanelGrid,
  Section,
  SpecGrid,
  SpecPanel,
  StateBadge,
  formatBytes,
  hasAny,
  humanizeKey,
  toSpecs,
} from './kit';
import { EMPTY, formatBytes as fmtBytes } from '@/utils/format';

/*
  Data-driven sections for the System Information view. Each takes the whole `d` (systemInfo) and
  reads only what it needs, guarded. A section that has no data returns null so the parent can hide
  the tab; a section that mixes present/absent parts uses <Section empty> for the missing part.
*/

const arr = (v) => (Array.isArray(v) ? v : []);
const obj = (v) => (v && typeof v === 'object' && !Array.isArray(v) ? v : {});

const labelOf = (item, keys, fallback) => {
  for (const k of keys) {
    const v = item?.[k];
    if (v !== undefined && v !== null && String(v).trim() !== '') return String(v);
  }
  return fallback;
};

/* ---------------- Processor ---------------- */

export function ProcessorSection({ d }) {
  const cpu = obj(d.cpu);
  const cache = obj(d.cpuCache);
  if (!hasAny(cpu, cache)) return null;
  const order = ['manufacturer', 'brand', 'family', 'physicalCores', 'cores', 'processors', 'speed', 'speedMin', 'speedMax', 'socket'];
  return (
    <Section title="Processor">
      <SpecGrid specs={toSpecs(cpu, { order })} />
      {hasAny(cache) && (
        <div className="sysinfo-subsection">
          <div className="sysinfo-subsection__title">Cache</div>
          <SpecGrid specs={toSpecs(cache)} />
        </div>
      )}
    </Section>
  );
}

/* ---------------- Memory ---------------- */

export function MemorySection({ d }) {
  const mem = obj(d.mem);
  const layout = arr(d.memLayout);
  if (!hasAny(mem, layout)) return null;
  return (
    <Section title="Memory">
      <CapacityBar label="Physical memory" used={mem.used} total={mem.total} />
      <SpecGrid specs={toSpecs(mem, { order: ['total', 'used', 'available', 'free', 'active'] })} />
      {layout.length > 0 && (
        <div className="sysinfo-subsection">
          <div className="sysinfo-subsection__title">Installed modules ({layout.length})</div>
          <PanelGrid>
            {layout.map((m, i) => (
              <SpecPanel
                key={i}
                title={labelOf(m, ['bank'], `Module ${i + 1}`)}
                badge={m.size ? <span className="md-faint md-num">{formatBytes(m.size)}</span> : null}
                specs={toSpecs(m, { order: ['type', 'clockSpeed', 'formFactor', 'manufacturer', 'partNum'], hide: ['size', 'bank'] })}
              />
            ))}
          </PanelGrid>
        </div>
      )}
    </Section>
  );
}

/* ---------------- Storage ---------------- */

export function StorageSection({ d }) {
  const volumes = arr(d.fsSize).filter((v) => Number(v?.size) > 0);
  const disks = arr(d.diskLayout);
  if (!volumes.length && !disks.length) return null;
  return (
    <Section title="Storage">
      {volumes.length > 0 && (
        <div className="sysinfo-subsection">
          <div className="sysinfo-subsection__title">Volumes ({volumes.length})</div>
          {volumes.map((v, i) => (
            <CapacityBar
              key={i}
              label={`${v.mount || v.fs || `Volume ${i + 1}`}${v.type ? ` · ${v.type}` : ''}`}
              used={v.used}
              total={v.size}
              percent={v.use}
              sub={`${fmtBytes(v.available)} free`}
            />
          ))}
        </div>
      )}
      {disks.length > 0 && (
        <div className="sysinfo-subsection">
          <div className="sysinfo-subsection__title">Physical disks ({disks.length})</div>
          <PanelGrid>
            {disks.map((disk, i) => (
              <SpecPanel
                key={i}
                title={labelOf(disk, ['name', 'vendor', 'device'], `Disk ${i + 1}`)}
                badge={disk.size ? <span className="md-faint md-num">{formatBytes(disk.size)}</span> : null}
                specs={toSpecs(disk, { order: ['type', 'interfaceType', 'vendor', 'serialNum', 'smartStatus'], hide: ['size', 'name', 'device', 'BSDName', 'smartData'] })}
              />
            ))}
          </PanelGrid>
        </div>
      )}
    </Section>
  );
}

/* ---------------- generic collection (GPU, display, audio, usb, bluetooth, printer) ---------------- */

function CollectionSection({ title, items, titleKeys, order, hide, subtitle }) {
  const list = arr(items);
  if (!list.length) return null;
  return (
    <Section title={`${title} (${list.length})`}>
      <PanelGrid>
        {list.map((item, i) => (
          <SpecPanel
            key={i}
            title={labelOf(item, titleKeys, `${title} ${i + 1}`)}
            badge={subtitle ? subtitle(item) : null}
            specs={toSpecs(item, { order, hide: [...(hide || []), ...titleKeys] })}
          />
        ))}
      </PanelGrid>
    </Section>
  );
}

export const GraphicsSection = ({ d }) =>
  CollectionSection({
    title: 'Graphics', items: obj(d.graphics).controllers, titleKeys: ['model', 'name', 'vendor'],
    order: ['vendor', 'vram', 'bus', 'driverVersion'], hide: ['vramDynamic'],
    subtitle: (c) => (c.vram ? <span className="md-faint">{c.vram} MB</span> : null),
  });

export const DisplaySection = ({ d }) =>
  CollectionSection({
    title: 'Displays', items: obj(d.graphics).displays, titleKeys: ['model', 'deviceName', 'vendor'],
    order: ['main', 'connection', 'resolutionX', 'resolutionY', 'currentResX', 'currentResY', 'pixelDepth', 'refreshRate'],
    subtitle: (dp) => (dp.currentResX && dp.currentResY ? <span className="md-faint md-num">{dp.currentResX}×{dp.currentResY}</span> : null),
  });

export const AudioSection = ({ d }) =>
  CollectionSection({ title: 'Audio', items: d.audio, titleKeys: ['name', 'manufacturer'], order: ['manufacturer', 'type', 'status', 'default'] });

export const UsbSection = ({ d }) =>
  CollectionSection({ title: 'USB devices', items: d.usb, titleKeys: ['name', 'vendor', 'type'], order: ['vendor', 'type', 'manufacturer', 'serialNumber'] });

export const BluetoothSection = ({ d }) =>
  CollectionSection({ title: 'Bluetooth', items: d.bluetoothDevices, titleKeys: ['name', 'device', 'manufacturer'], order: ['manufacturer', 'type', 'connected', 'macDevice'] });

export const PrinterSection = ({ d }) =>
  CollectionSection({ title: 'Printers', items: d.printer, titleKeys: ['name', 'model'], order: ['model', 'status', 'default', 'shared', 'local'] });

/* ---------------- Battery ---------------- */

export function BatterySection({ d }) {
  const battery = obj(d.battery);
  if (!hasAny(battery) || battery.hasBattery === false) return null;
  return (
    <Section title="Battery">
      <CapacityBar label="Charge" used={battery.percent} total={100} percent={battery.percent} unit="percent" />
      <SpecGrid specs={toSpecs(battery, { order: ['hasBattery', 'isCharging', 'acConnected', 'percent', 'cycleCount', 'maxCapacity', 'designedCapacity', 'type'] })} />
    </Section>
  );
}

/* ---------------- Mainboard & firmware ---------------- */

export function MainboardSection({ d }) {
  const system = obj(d.system);
  const bios = obj(d.bios);
  const baseboard = obj(d.baseboard);
  const chassis = obj(d.chassis);
  if (!hasAny(system, bios, baseboard, chassis)) return null;
  const blocks = [
    ['System', system, ['manufacturer', 'model', 'version', 'serial', 'uuid', 'sku']],
    ['BIOS / firmware', bios, ['vendor', 'version', 'releaseDate', 'revision']],
    ['Baseboard', baseboard, ['manufacturer', 'model', 'version', 'serial']],
    ['Chassis', chassis, ['manufacturer', 'type', 'version', 'serial']],
  ].filter(([, o]) => hasAny(o));
  return (
    <Section title="Mainboard & firmware">
      {blocks.map(([label, o, order]) => (
        <div className="sysinfo-subsection" key={label}>
          <div className="sysinfo-subsection__title">{label}</div>
          <SpecGrid specs={toSpecs(o, { order })} />
        </div>
      ))}
    </Section>
  );
}

/* ---------------- Operating system ---------------- */

export function OperatingSystemSection({ d }) {
  const osInfo = obj(d.osInfo);
  const uuid = obj(d.uuid);
  const versions = obj(d.versions);
  if (!hasAny(osInfo, uuid, versions)) return null;
  const versionSpecs = toSpecs(versions);
  return (
    <Section title="Operating system">
      <SpecGrid specs={toSpecs(osInfo, { order: ['distro', 'release', 'build', 'arch', 'hostname', 'fqdn', 'servicepack', 'uefi', 'hypervisor'] })} />
      {hasAny(uuid) && (
        <div className="sysinfo-subsection">
          <div className="sysinfo-subsection__title">Identifiers</div>
          <SpecGrid specs={toSpecs(uuid, { order: ['os', 'hardware'] })} />
        </div>
      )}
      {versionSpecs.length > 0 && (
        <div className="sysinfo-subsection">
          <div className="sysinfo-subsection__title">Runtime versions</div>
          <SpecGrid specs={versionSpecs} />
        </div>
      )}
    </Section>
  );
}

/* ---------------- Network ---------------- */

export function NetworkSection({ d }) {
  const interfaces = arr(d.networkInterfaces);
  const hasDefault = d.networkInterfaceDefault || d.networkGatewayDefault;
  if (!interfaces.length && !hasDefault) return null;
  // Real adapters first (non-internal with an address).
  const ordered = [...interfaces].sort(
    (a, b) => Number(b?.default) - Number(a?.default) || Number(!!b?.ip4) - Number(!!a?.ip4)
  );
  return (
    <Section title={`Network interfaces${interfaces.length ? ` (${interfaces.length})` : ''}`}>
      {hasDefault && (
        <SpecGrid
          specs={[
            d.networkInterfaceDefault && { key: 'defIf', label: 'Default interface', value: String(d.networkInterfaceDefault) },
            d.networkGatewayDefault && { key: 'gw', label: 'Default gateway', value: String(d.networkGatewayDefault) },
          ].filter(Boolean)}
        />
      )}
      <PanelGrid>
        {ordered.map((nic, i) => (
          <SpecPanel
            key={i}
            title={labelOf(nic, ['ifaceName', 'iface'], `Interface ${i + 1}`)}
            badge={nic.operstate ? <StateBadge state={nic.operstate} /> : nic.default ? <StateBadge state="default" /> : null}
            extra={
              nic.ip4 || nic.mac ? (
                <dl className="sysinfo-specs">
                  {nic.ip4 && (
                    <div className="sysinfo-specs__row"><dt>IPv4</dt><dd><CopyableValue value={nic.ip4} /></dd></div>
                  )}
                  {nic.ip6 && (
                    <div className="sysinfo-specs__row"><dt>IPv6</dt><dd><CopyableValue value={nic.ip6} /></dd></div>
                  )}
                  {nic.mac && (
                    <div className="sysinfo-specs__row"><dt>MAC</dt><dd><CopyableValue value={String(nic.mac).toUpperCase()} /></dd></div>
                  )}
                </dl>
              ) : null
            }
            specs={toSpecs(nic, {
              order: ['type', 'speed', 'duplex', 'mtu', 'dhcpEnabled', 'default', 'internal'],
              units: { speed: 'mbps' },
              hide: ['iface', 'ifaceName', 'ip4', 'ip6', 'ip4subnet', 'ip6subnet', 'mac', 'operstate', 'ieee8021xState', 'ieee8021xProtocol'],
            })}
          />
        ))}
      </PanelGrid>
    </Section>
  );
}

export function WifiSection({ d }) {
  const networks = arr(d.wifiNetworks);
  if (!networks.length) return null;
  return (
    <Section title={`Wi-Fi networks (${networks.length})`}>
      <PanelGrid>
        {networks.map((w, i) => (
          <SpecPanel
            key={i}
            title={w.ssid && String(w.ssid).trim() !== '' ? w.ssid : 'Hidden SSID'}
            badge={w.quality != null ? <span className="md-faint md-num">{Math.round(Number(w.quality))}%</span> : null}
            specs={toSpecs(w, { order: ['channel', 'frequency', 'signalLevel', 'security', 'mode'], hide: ['ssid', 'quality', 'bssid'] })}
          />
        ))}
      </PanelGrid>
    </Section>
  );
}

/* ---------------- Licences ---------------- */

export function LicenceSection({ d }) {
  const windowsKey = obj(d.windowsKey);
  const office = arr(d.office);
  if (!hasAny(windowsKey, office)) return null;
  return (
    <Section title="Licensing">
      {hasAny(windowsKey) && (
        <div className="sysinfo-subsection">
          <div className="sysinfo-subsection__title">Windows</div>
          <SpecGrid specs={toSpecs(windowsKey, { order: ['name', 'serviceVersion', 'licenseStatus', 'keyLast5', 'description'] })} />
        </div>
      )}
      {office.length > 0 && (
        <div className="sysinfo-subsection">
          <div className="sysinfo-subsection__title">Microsoft Office</div>
          <PanelGrid>
            {office.map((o, i) => (
              <SpecPanel
                key={i}
                title={o.productName || `Product ${i + 1}`}
                badge={/KMS/i.test(o.productName || '') ? <StateBadge state="KMS" /> : null}
                specs={o.last5Key ? [{ key: 'last5Key', label: humanizeKey('last5Key'), value: String(o.last5Key) }] : []}
              />
            ))}
          </PanelGrid>
        </div>
      )}
    </Section>
  );
}

export { EmptyState, EMPTY };
