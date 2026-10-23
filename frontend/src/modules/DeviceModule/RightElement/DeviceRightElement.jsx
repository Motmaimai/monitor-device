import useLanguage from '@/locale/useLanguage';
import useApi from '@/hooks/useApi';
import { DataState, Panel } from '@/components/Monitor';
import FactoryItem from './FactoryItem';

export default function DeviceRightElement() {
  const translate = useLanguage();
  const { data, loading, error, reload } = useApi('device/summary-report');
  const factories = Array.isArray(data) ? data : [];
  const total = factories.reduce((sum, item) => sum + (item.count || 0), 0);

  return (
    <Panel title={translate('factory')} hint={`${total} ${translate('devices_assigned')}`}>
      <DataState loading={loading && !data} error={error} onRetry={reload} empty={!factories.length}>
        <FactoryItem data={factories} />
      </DataState>
    </Panel>
  );
}
