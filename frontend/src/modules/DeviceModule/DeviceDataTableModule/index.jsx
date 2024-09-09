import { MonitorLayout } from '@/layout';
import MonitorPanel from '@/modules/MonitorPanelModule';
import DeviceSearchForm from '../Forms/DeviceSearchForm';

export default function DeviceDataTableModule({ config, extra, headerAction }) {
  return (
    <MonitorLayout>
      <MonitorPanel
        config={config}
        headerAction={headerAction}
        SearchForm={DeviceSearchForm}
        extra={extra}
      ></MonitorPanel>
    </MonitorLayout>
  );
}
