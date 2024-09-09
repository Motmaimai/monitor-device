import { MonitorLayout } from '@/layout';
import CreateItem from '@/modules/MonitorPanelModule/CreateItem';
import DeviceForm from '@/modules/DeviceModule/Forms/DeviceForm';

export default function CreateDeviceModule({ config }) {
  return (
    <MonitorLayout>
      <CreateItem config={config} CreateForm={DeviceForm} />
    </MonitorLayout>
  );
}
