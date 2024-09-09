import { MonitorLayout } from '@/layout';
import ReadItem from '@/modules/MonitorPanelModule/ReadItem';
import ReadDeviceItem from './ReadDeviceItem';

export default function ReadDeviceModule({ config }) {
  return (
    <MonitorLayout>
      <ReadItem config={config} ReadView={ReadDeviceItem} />
    </MonitorLayout>
  );
}
