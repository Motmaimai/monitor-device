import { MonitorLayout } from '@/layout';
import MonitorPanel from '@/modules/MonitorPanelModule';

export default function DeviceDataTableModule({
  config,
  extra,
  headerAction,
  searchForm,
  rightElement,
}) {
  return (
    <MonitorLayout>
      <MonitorPanel
        config={config}
        headerAction={headerAction}
        searchForm={searchForm}
        rightElement={rightElement}
        extra={extra}
      ></MonitorPanel>
    </MonitorLayout>
  );
}
