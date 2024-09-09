import { MonitorLayout } from '@/layout';
import MonitorDeviceItem from './MonitorDeviceItem';
import MonitorItem from '@/modules/MonitorPanelModule/MonitorItem';

export default function MonitorDeviceModule({ config }) {
  return (
    <MonitorLayout>
      <MonitorItem config={config} MonitorView={MonitorDeviceItem} />
    </MonitorLayout>
  );
}
