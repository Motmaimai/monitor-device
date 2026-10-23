import useLanguage from '@/locale/useLanguage';
import { DataState, Legend, Meter, Panel } from '@/components/Monitor';

/** Online vs. offline, with offline split by how long ago the device last reported. */
export default function DeviceStatus({ data, loading, error, onRetry }) {
  const translate = useLanguage();
  const b = data?.offlineByLastSeen;

  const segments = data
    ? [
        { key: 'online', tone: 'success', label: translate('online'), value: data.online },
        { key: 'lt1d', tone: 'info', label: translate('offline_lt_1_day'), value: b.lessThan1Day },
        { key: '1to7', tone: 'neutral', label: translate('offline_1_7_days'), value: b.from1To7Days },
        { key: '7to30', tone: 'warning', label: translate('offline_7_30_days'), value: b.from7To30Days },
        { key: 'gt30', tone: 'danger', label: translate('offline_gt_30_days'), value: b.moreThan30Days },
        { key: 'unknown', tone: 'primary', label: translate('never_reported'), value: b.unknown },
      ].filter((s) => s.key !== 'unknown' || s.value > 0)
    : [];

  return (
    <Panel title={translate('device_status')} hint={translate('offline_by_last_heartbeat')}>
      <DataState loading={loading && !data} error={error} onRetry={onRetry} empty={data && data.total === 0}>
        <Meter segments={segments} label={translate('device_status')} />
        <Legend items={segments} />
      </DataState>
    </Panel>
  );
}
