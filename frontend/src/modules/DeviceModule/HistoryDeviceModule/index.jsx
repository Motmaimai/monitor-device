import NotFound from '@/components/NotFound';
import { MonitorLayout } from '@/layout';

import HistoryItem from '@/modules/MonitorPanelModule/HistoryItem';
import HistoryDeviceItem from './HistoryDeviceItem';

export default function MonitorDeviceModule({ config }) {
  return (
    <MonitorLayout>
      <HistoryItem config={config} HistoryView={HistoryDeviceItem} />
    </MonitorLayout>
  );
}
