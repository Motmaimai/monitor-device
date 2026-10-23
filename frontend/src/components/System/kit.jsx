import { Progress, Tag, Typography } from 'antd';
import { EMPTY } from '@/utils/format';

const { Text } = Typography;

/*
  Presentation primitives for the System Information view. Everything here treats its input as
  possibly-missing: a device document, a live agent snapshot, or a partial history row. Nothing
  throws on an absent field, and a missing value is always rendered as EMPTY ("—"), never a blank
  row or a crash. Styling uses the monitoring design tokens (style/partials/monitor.css, md-*).
*/

const isMissing = (v) => v === null || v === undefined || v === '';

/** 1024-based size with a sensible unit; `0` stays `0 B`, missing stays EMPTY. */
export function formatBytes(bytes, digits = 1) {
  const n = Number(bytes);
  if (isMissing(bytes) || !Number.isFinite(n) || n < 0) return EMPTY;
  if (n === 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB', 'TB', 'PB'];
  const exp = Math.min(Math.floor(Math.log(n) / Math.log(1024)), units.length - 1);
  const value = n / 1024 ** exp;
  return `${value.toFixed(exp === 0 || Number.isInteger(value) ? 0 : digits)} ${units[exp]}`;
}

const GHZ = (mhzOrGhz) => {
  const n = Number(mhzOrGhz);
  if (!Number.isFinite(n)) return EMPTY;
  // systeminformation reports CPU speed in GHz already; clock speeds elsewhere are MHz.
  return `${n} GHz`;
};

// Human labels for machine field keys. Keys not listed fall back to a humanized spelling.
const LABELS = {
  manufacturer: 'Manufacturer', model: 'Model', brand: 'Model', version: 'Version',
  serial: 'Serial number', serialNum: 'Serial number', uuid: 'UUID', sku: 'SKU', virtual: 'Virtual',
  vendor: 'Vendor', releaseDate: 'Release date', revision: 'Revision', family: 'Family',
  speed: 'Base speed', speedMin: 'Min speed', speedMax: 'Max speed', cores: 'Logical cores',
  physicalCores: 'Physical cores', performanceCores: 'Performance cores', efficiencyCores: 'Efficiency cores',
  processors: 'Sockets', socket: 'Socket', stepping: 'Stepping', governor: 'Governor', cache: 'Cache',
  l1d: 'L1 data', l1i: 'L1 instruction', l2: 'L2', l3: 'L3',
  total: 'Total', free: 'Free', used: 'Used', active: 'Active', available: 'Available',
  buffcache: 'Buffers/cache', swaptotal: 'Swap total', swapused: 'Swap used', swapfree: 'Swap free',
  size: 'Size', bank: 'Bank', clockSpeed: 'Clock speed', formFactor: 'Form factor',
  partNum: 'Part number', voltageConfigured: 'Voltage', voltageMin: 'Voltage min', voltageMax: 'Voltage max',
  ecc: 'ECC', type: 'Type', name: 'Name', device: 'Device', interfaceType: 'Interface',
  smartStatus: 'SMART status', temperature: 'Temperature', firmwareRevision: 'Firmware',
  vram: 'VRAM (MB)', vramDynamic: 'Dynamic VRAM', bus: 'Bus', subDeviceId: 'Sub-device',
  resolutionX: 'Width', resolutionY: 'Height', currentResX: 'Current width', currentResY: 'Current height',
  pixelDepth: 'Pixel depth', sizeX: 'Width (mm)', sizeY: 'Height (mm)', main: 'Primary', builtin: 'Built-in',
  connection: 'Connection', refreshRate: 'Refresh rate',
  platform: 'Platform', distro: 'Edition', release: 'Release', build: 'Build', arch: 'Architecture',
  hostname: 'Computer name', fqdn: 'FQDN', codename: 'Codename', kernel: 'Kernel', logofile: 'Logo',
  servicepack: 'Service pack', hypervisor: 'Hypervisor', uefi: 'UEFI',
  os: 'OS UUID', hardware: 'Hardware UUID', macs: 'MAC addresses',
  iface: 'Interface', ifaceName: 'Adapter', ip4: 'IPv4', ip4subnet: 'IPv4 subnet', ip6: 'IPv6',
  ip6subnet: 'IPv6 subnet', mac: 'MAC', internal: 'Internal', virtualInterface: 'Virtual',
  operstate: 'State', duplex: 'Duplex', mtu: 'MTU', dnsSuffix: 'DNS suffix', ieee8021xAuth: '802.1X',
  dhcpEnabled: 'DHCP', default: 'Default route', carrierChanges: 'Carrier changes',
  hasBattery: 'Battery present', cycleCount: 'Cycle count', isCharging: 'Charging',
  designedCapacity: 'Designed capacity', maxCapacity: 'Max capacity', currentCapacity: 'Current capacity',
  capacityUnit: 'Capacity unit', percent: 'Charge', timeRemaining: 'Time remaining', acConnected: 'AC power',
  modelName: 'Battery model', manufacturerBattery: 'Manufacturer',
  ssid: 'SSID', quality: 'Signal quality', channel: 'Channel', frequency: 'Frequency',
  signalLevel: 'Signal level', security: 'Security', mode: 'Mode',
  status: 'Status', mount: 'Mount', use: 'Usage', fs: 'Filesystem', rw: 'Read/write',
  serviceVersion: 'Licensing service version', keyLast5: 'Partial key', licenseStatus: 'License status',
  description: 'Description', productName: 'Product', last5Key: 'Partial key',
};

const UNIT_BYTES = new Set([
  'total', 'free', 'used', 'active', 'available', 'buffcache', 'swaptotal', 'swapused', 'swapfree',
  'size', 'l1d', 'l1i', 'l2', 'l3',
]);
// Battery capacities are in the reported capacityUnit (mWh/mAh), not bytes — left unformatted.
const UNIT_GHZ = new Set(['speed', 'speedMin', 'speedMax']);
const UNIT_MHZ = new Set(['clockSpeed', 'frequency']);
// Long opaque identifiers worth a copy button.
const COPYABLE = new Set(['uuid', 'serial', 'serialNum', 'os', 'hardware', 'mac']);
// Fields that are duplicated by a better representation or add only noise.
const DEFAULT_HIDDEN = new Set(['cache', 'logofile', 'macs']);

export const humanizeKey = (key) =>
  LABELS[key] || key.replace(/([a-z0-9])([A-Z])/g, '$1 $2').replace(/[_-]+/g, ' ').replace(/^\w/, (c) => c.toUpperCase());

/** Formats one value for display, applying units by field name. Returns a string or EMPTY. */
export function formatValue(key, value, unit) {
  if (isMissing(value)) return EMPTY;
  if (typeof value === 'boolean') return value ? 'Yes' : 'No';
  if (Array.isArray(value)) return value.length ? value.join(', ') : EMPTY;
  if (typeof value === 'object') return EMPTY; // nested objects are handled by their own section
  // A caller can override the unit for an overloaded key (e.g. NIC `speed` is Mbps, not GHz).
  if (unit === 'mbps') return Number.isFinite(Number(value)) ? `${value} Mbps` : String(value);
  if (unit === 'bytes') return formatBytes(value);
  if (UNIT_BYTES.has(key)) return formatBytes(value);
  if (UNIT_GHZ.has(key)) return GHZ(value);
  if (UNIT_MHZ.has(key)) return `${value} MHz`;
  if (key === 'use' || key === 'quality' || key === 'percent') {
    const n = Number(value);
    return Number.isFinite(n) ? `${Math.round(n)}%` : String(value);
  }
  return String(value);
}

/**
 * Turns a plain object into an ordered list of { key, label, value, copyable } specs, dropping
 * missing values and a few noisy/duplicated keys. `order` lists preferred keys first; the rest
 * follow in their original order.
 */
export function toSpecs(obj, { order = [], hide = [], units = {} } = {}) {
  if (!obj || typeof obj !== 'object') return [];
  const hidden = new Set([...DEFAULT_HIDDEN, ...hide]);
  const keys = Object.keys(obj).filter((k) => !hidden.has(k));
  const ordered = [...order.filter((k) => keys.includes(k)), ...keys.filter((k) => !order.includes(k))];
  const specs = [];
  for (const key of ordered) {
    const raw = obj[key];
    if (isMissing(raw) || (typeof raw === 'object' && !Array.isArray(raw))) continue;
    const value = formatValue(key, raw, units[key]);
    if (value === EMPTY) continue;
    specs.push({ key, label: humanizeKey(key), value, copyable: COPYABLE.has(key) });
  }
  return specs;
}

export const hasAny = (...values) =>
  values.some((v) => (Array.isArray(v) ? v.length > 0 : v && typeof v === 'object' ? Object.keys(v).length > 0 : !isMissing(v)));

/* -------------------------------------------------------------------------- */
/* Components                                                                   */
/* -------------------------------------------------------------------------- */

export function CopyableValue({ value, mono = true }) {
  if (isMissing(value)) return <span className="md-empty-value">{EMPTY}</span>;
  return (
    <Text className={mono ? 'md-mono' : undefined} copyable={{ text: String(value) }} ellipsis style={{ maxWidth: '100%' }}>
      {String(value)}
    </Text>
  );
}

/** Responsive labelled key/value grid. `specs` from toSpecs(); copyable specs get a copy button. */
export function SpecGrid({ specs }) {
  if (!specs?.length) return null;
  return (
    <dl className="sysinfo-specs">
      {specs.map((spec) => (
        <div className="sysinfo-specs__row" key={spec.key}>
          <dt>{spec.label}</dt>
          <dd>{spec.copyable ? <CopyableValue value={spec.value} /> : spec.value}</dd>
        </div>
      ))}
    </dl>
  );
}

/** One unit of a collection (a GPU, a DIMM, a NIC…): a titled sub-card with its spec grid. */
export function SpecPanel({ title, badge, specs, extra }) {
  return (
    <section className="sysinfo-panel">
      <header className="sysinfo-panel__head">
        <span className="sysinfo-panel__title" title={typeof title === 'string' ? title : undefined}>
          {title || EMPTY}
        </span>
        {badge}
      </header>
      {extra}
      <SpecGrid specs={specs} />
    </section>
  );
}

export function PanelGrid({ children }) {
  return <div className="sysinfo-panel-grid">{children}</div>;
}

/**
 * Used vs total as an antd Progress with a "used / total (pct%)" caption. Renders nothing unless
 * the denominator is valid — so a capacity bar never appears without real capacity data.
 */
export function CapacityBar({ label, used, total, percent, sub, unit = 'bytes' }) {
  const totalN = Number(total);
  if (!Number.isFinite(totalN) || totalN <= 0) return null;
  let usedN = Number(used);
  if (!Number.isFinite(usedN) && Number.isFinite(Number(percent))) usedN = (Number(percent) / 100) * totalN;
  if (!Number.isFinite(usedN) || usedN < 0) return null;
  const pct = Math.min(100, Math.round((usedN / totalN) * 100));
  // `invert`: for a "free of total" meaning (e.g. battery charge), low is the warning, not high.
  const status = (unit === 'percent' ? pct <= 10 : pct >= 90) ? 'exception' : 'normal';
  return (
    <div className="sysinfo-capacity">
      <div className="sysinfo-capacity__head">
        <span className="sysinfo-capacity__label" title={label}>{label}</span>
        <span className="md-faint md-num">
          {unit === 'percent' ? `${pct}%` : `${formatBytes(usedN)} / ${formatBytes(totalN)}`}
        </span>
      </div>
      <Progress percent={pct} size="small" status={status} />
      {sub && <div className="md-faint">{sub}</div>}
    </div>
  );
}

export function StateBadge({ state }) {
  if (isMissing(state)) return null;
  const s = String(state).toLowerCase();
  const tone = s === 'up' || s === 'running' ? 'success' : s === 'down' || s === 'stopped' ? 'neutral' : 'default';
  const color = tone === 'success' ? 'green' : tone === 'neutral' ? 'default' : 'blue';
  return <Tag color={color} style={{ marginInlineEnd: 0 }}>{String(state)}</Tag>;
}

/** Titled block; shows its own empty note only when explicitly told it is empty. */
export function Section({ title, hint, empty, emptyText, children }) {
  return (
    <section className="sysinfo-section">
      {title && (
        <div className="sysinfo-section__head">
          <h3 className="sysinfo-section__title">{title}</h3>
          {hint && <span className="sysinfo-section__hint">{hint}</span>}
        </div>
      )}
      {empty ? <EmptyState text={emptyText} /> : children}
    </section>
  );
}

export function EmptyState({ text }) {
  return <div className="sysinfo-empty">{text || 'Not collected on this device'}</div>;
}
