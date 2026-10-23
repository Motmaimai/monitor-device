import { useNavigate } from 'react-router-dom';
import useLanguage from '@/locale/useLanguage';
import useApi from '@/hooks/useApi';
import { PageHeader, RefreshButton, StatTile, UpdatedAt } from '@/components/Monitor';
import { formatNumber, formatRelative } from '@/utils/format';
import { ONLINE_WINDOW_MINUTES } from '@/utils/deviceStatus';

import FactoryDeviceTable from './FactoryDeviceTable';
import DeviceStatus from './DeviceStatus';
import DeviceHighUsage from './DeviceHighUsage';
import TopInstalledSoftware from './TopInstalledSoftware';
import TopInstalledWindow from './TopInstalledWindow';
import TopInstalledOffice from './TopInstalledOffice';
import DeviceInfringing from './DeviceInfringing';
import DistributionList from './components/DistributionList';

export default function DashboardModule() {
  const translate = useLanguage();
  const navigate = useNavigate();

  const overview = useApi('device/summary-overview');
  const report = useApi('device/summary-report');
  const alert = useApi('device/summary-alert');
  const topSoftware = useApi('device/summary-top-install-softWare');
  const topWindow = useApi('device/summary-top-install-window');
  const topOffice = useApi('device/summary-top-install-office');
  const infringing = useApi('device/summary-device-infringing');

  const sources = [overview, report, alert, topSoftware, topWindow, topOffice, infringing];
  const refreshing = sources.some((s) => s.loading);
  const refreshAll = () => sources.forEach((s) => s.reload());

  const o = overview.data;
  const tile = (value) => (o ? formatNumber(value) : null);
  const notSeenWeek = o ? o.offlineByLastSeen.from7To30Days + o.offlineByLastSeen.moreThan30Days : null;
  const goToDevices = (params) => navigate(`/device?${new URLSearchParams(params).toString()}`);

  return (
    <>
      <PageHeader
        title={translate('fleet_overview')}
        subtitle={translate('online_definition').replace('{minutes}', ONLINE_WINDOW_MINUTES)}
        actions={
          <>
            <UpdatedAt value={overview.updatedAt} />
            <RefreshButton onClick={refreshAll} loading={refreshing} />
          </>
        }
      />

      {overview.error && (
        <div className="md-notice md-notice--danger md-section" role="alert">
          {translate('could_not_load_data')}: {overview.error}
        </div>
      )}

      <div className="md-grid md-grid--stats md-section">
        <StatTile
          label={translate('total_devices')}
          value={tile(o?.total)}
          loading={overview.loading && !o}
          hint={o?.lastHeartbeatAt ? `${translate('last_heartbeat')} ${formatRelative(o.lastHeartbeatAt)}` : undefined}
          onClick={() => goToDevices({})}
        />
        <StatTile
          label={translate('online')}
          value={tile(o?.online)}
          tone="success"
          loading={overview.loading && !o}
          hint={o && o.total ? `${Math.round((o.online / o.total) * 100)}% ${translate('of_fleet')}` : undefined}
          onClick={() => goToDevices({ isOnline: true })}
        />
        <StatTile
          label={translate('offline')}
          value={tile(o?.offline)}
          tone="neutral"
          loading={overview.loading && !o}
          onClick={() => goToDevices({ isOnline: false })}
        />
        <StatTile
          label={translate('not_seen_7_days')}
          value={o ? formatNumber(notSeenWeek) : null}
          tone={notSeenWeek ? 'warning' : 'neutral'}
          loading={overview.loading && !o}
          hint={translate('offline_and_silent')}
        />
        <StatTile
          label={translate('software_violations')}
          value={tile(o?.infringing)}
          tone={o?.infringing ? 'danger' : 'neutral'}
          loading={overview.loading && !o}
          hint={translate('flag_from_last_upload')}
          onClick={() => goToDevices({ softwareInfringement: true })}
        />
        <StatTile
          label={translate('high_resource_usage')}
          value={tile(o?.highUsage)}
          tone={o?.highUsage ? 'warning' : 'neutral'}
          loading={overview.loading && !o}
          hint={o ? `CPU/RAM ≥ ${o.usageAlertPercent}% · ${translate('online_only')}` : undefined}
        />
        <StatTile
          label={translate('windows_or_hardware_changed')}
          value={o ? formatNumber(o.osChanged + o.hardwareChanged) : null}
          tone={o && o.osChanged + o.hardwareChanged ? 'info' : 'neutral'}
          loading={overview.loading && !o}
          hint={o ? `${translate('os')} ${o.osChanged} · ${translate('hardware')} ${o.hardwareChanged}` : undefined}
        />
        <StatTile
          label={translate('unassigned_devices')}
          value={tile(o?.unassigned)}
          tone={o?.unassigned ? 'warning' : 'neutral'}
          loading={overview.loading && !o}
          hint={translate('missing_factory_or_part')}
        />
      </div>

      <div className="md-grid md-grid--2 md-section">
        <DeviceStatus data={o} loading={overview.loading} error={overview.error} onRetry={overview.reload} />
        <DeviceHighUsage source={alert} />
      </div>

      <div className="md-section">
        <DeviceInfringing source={infringing} />
      </div>

      <div className="md-grid md-grid--3 md-section">
        <DistributionList
          title={translate('windows_editions')}
          hint={translate('by_os_name_reported')}
          loading={overview.loading}
          error={overview.error}
          onRetry={overview.reload}
          max={o?.total}
          items={(o?.osDistribution || []).map((item) => ({
            key: item.name ?? 'unknown',
            name: item.name ?? translate('not_reported'),
            value: item.total,
          }))}
        />
        <TopInstalledWindow source={topWindow} />
        <DistributionList
          title={translate('agent_versions')}
          hint={translate('agent_version_hint')}
          loading={overview.loading}
          error={overview.error}
          onRetry={overview.reload}
          max={o?.total}
          items={(o?.agentVersions || []).map((item) => ({
            key: item.version ?? 'unknown',
            name: item.version ?? translate('not_reported'),
            value: item.total,
          }))}
        />
        <TopInstalledSoftware source={topSoftware} />
        <TopInstalledOffice source={topOffice} />
      </div>

      <FactoryDeviceTable source={report} unassigned={o?.unassigned} />
    </>
  );
}
