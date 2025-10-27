import { MonitorLayout } from '@/layout';
import MonitorPanel from '@/modules/MonitorPanelModule';
import DeviceSearchForm from '../Forms/DeviceSearchForm';
import DeviceRightElement from '../RightElement/DeviceRightElement';

export default function DeviceDataTableModule({ config, extra, headerAction }) {
  return (
    <MonitorLayout>
      <MonitorPanel
        config={config}
        headerAction={headerAction}
        SearchForm={DeviceSearchForm}
        RightElement={DeviceRightElement}
        extra={extra}
      ></MonitorPanel>
    </MonitorLayout>
  );
}
