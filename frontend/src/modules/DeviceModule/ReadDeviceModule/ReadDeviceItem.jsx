import { Tabs, Image } from 'antd';
import useLanguage from '@/locale/useLanguage';
import SystemInfo from '@/components/System/SystemInfo';

export default function ReadDeviceItem({ config, selectedItem }) {
  const translate = useLanguage();
  return (
    <>
      <SystemInfo systemInfo={selectedItem} />
    </>
  );
}
