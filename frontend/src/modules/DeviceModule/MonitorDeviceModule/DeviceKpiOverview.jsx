import { StatTile } from '@/components/Monitor';
import useLanguage from '@/locale/useLanguage';
import { formatBytes, formatDuration, percentOf } from '@/utils/format';

const toneFor = (value, warn, danger) =>
  value === null || value === undefined ? 'neutral' : value >= danger ? 'danger' : value >= warn ? 'warning' : 'success';

const round = (value) => (value === null || value === undefined ? null : Math.round(value));

// Volume shown as "Disk": the system drive (C:) if reported, else the fullest volume.
const pickVolume = (fsSize) => {
  if (!Array.isArray(fsSize) || !fsSize.length) return null;
  const system = fsSize.find((v) => /^c:?\\?$/i.test(String(v?.mount || v?.fs || '')));
  if (system) return system;
  return [...fsSize].sort((a, b) => (percentOf(b.used, b.size) ?? -1) - (percentOf(a.used, a.size) ?? -1))[0];
};

const mbps = (bytesPerSecond) =>
  bytesPerSecond === null || bytesPerSecond === undefined ? null : ((bytesPerSecond * 8) / 1e6).toFixed(2);

/**
 * KPIs from the device's last inventory upload. Missing values render "—" (not collected),
 * never a made-up number.
 */
const DeviceKpiOverview = ({ device }) => {
  const translate = useLanguage();

  const cpu = device.currentLoad?.currentLoad;
  const ramPercent = percentOf(device.mem?.used, device.mem?.total);
  const volume = pickVolume(device.fsSize);
  const diskPercent = volume ? percentOf(volume.used, volume.size) : null;
  const networks = Array.isArray(device.networkStats) ? device.networkStats : [];

  return (
    <div className="md-grid md-grid--stats">
      <StatTile
        label={translate('CPU_usage')}
        value={round(cpu)}
        unit="%"
        tone={toneFor(cpu, 60, 80)}
        hint={device.cpu?.brand}
      />
      <StatTile
        label={translate('ram_usage')}
        value={round(ramPercent)}
        unit="%"
        tone={toneFor(ramPercent, 60, 80)}
        hint={
          device.mem?.total ? `${formatBytes(device.mem.used)} / ${formatBytes(device.mem.total)}` : undefined
        }
      />
      <StatTile
        label={volume ? `${translate('disk')} ${volume.mount || volume.fs || ''}` : translate('disk')}
        value={round(diskPercent)}
        unit="%"
        tone={toneFor(diskPercent, 70, 85)}
        hint={volume ? `${formatBytes(volume.used)} / ${formatBytes(volume.size)}` : undefined}
      />
      <StatTile label={translate('uptime')} value={device.time?.uptime != null ? formatDuration(device.time.uptime) : null} />
      {networks.map((network) => (
        <StatTile
          key={network.iface}
          label={`${translate('network')} ${network.iface}`}
          value={mbps(network.rx_sec)}
          unit="Mbps ↓"
          hint={network.tx_sec != null ? `${mbps(network.tx_sec)} Mbps ↑` : undefined}
        />
      ))}
    </div>
  );
};

export default DeviceKpiOverview;
