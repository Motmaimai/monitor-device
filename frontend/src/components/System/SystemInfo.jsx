import { Tabs, Image } from 'antd';
import useLanguage from '@/locale/useLanguage';
import SystemInfoItem from '@/components/System/SystemInfoItem';
import CPUItem from '@/components/System/CPUItem';
import MemoryInfoItem from '@/components/System/MemoryInfoItem';
import GraphicsItem from '@/components/System/GraphicsItem';
import DisplayItem from '@/components/System/DisplayItem';
import BatteryItem from '@/components/System/BatteryItem';
import OSItem from '@/components/System/OSItem';
import StorageDevicesItem from '@/components/System/StorageDevicesItem';
import NetworkInterfacesItem from '@/components/System/NetworkInterfacesItem';
import WifiNetworksItem from '@/components/System/WifiNetworksItem';
import AudioItem from '@/components/System/AudioItem';
import BluetoothItem from '@/components/System/BluetoothItem';
import PrintersItem from '@/components/System/PrintersItem';
import USBItem from '@/components/System/USBItem';
import ProgramItem from '@/components/System/ProgramItem';

import icon_audio from '@/style/images/menuIcons/audio.png';
import icon_battery from '@/style/images/menuIcons/battery.png';
import icon_bluetooth from '@/style/images/menuIcons/bluetooth.png';
import icon_computer_networks from '@/style/images/menuIcons/computer-networks.png';
import icon_cpu from '@/style/images/menuIcons/cpu.png';
import icon_display from '@/style/images/menuIcons/display.png';
import icon_gpu from '@/style/images/menuIcons/gpu.png';
import icon_hdd from '@/style/images/menuIcons/hdd.png';
import icon_printer from '@/style/images/menuIcons/printer.png';
import icon_ram from '@/style/images/menuIcons/ram.png';
import icon_system_info from '@/style/images/menuIcons/system-info.png';
import icon_usb from '@/style/images/menuIcons/usb.png';
import icon_wifi from '@/style/images/menuIcons/wifi.png';
import icon_windows from '@/style/images/menuIcons/windows.png';
import icon_program from '@/style/images/menuIcons/program.png';

export default function SystemInfo({ systemInfo, position = 'left' }) {
  const translate = useLanguage();

  const items = [
    {
      key: 'system_info',
      label: translate('system_info'),
      children: systemInfo != null ? <SystemInfoItem siData={systemInfo} /> : '',
      icon: <Image preview={false} src={icon_system_info} width={30} />,
    },
    {
      key: 'cpu',
      label: translate('cpu'),
      children: systemInfo != null ? <CPUItem siData={systemInfo} /> : '',
      icon: <Image preview={false} src={icon_cpu} width={30} />,
    },
    {
      key: 'memory',
      label: translate('memory'),
      children: systemInfo != null ? <MemoryInfoItem siData={systemInfo} /> : '',
      icon: <Image preview={false} src={icon_ram} width={30} />,
    },
    // {
    //   key: 'graphics',
    //   label: translate('graphics'),
    //   children: systemInfo != null ? <GraphicsItem siData={systemInfo} /> : '',
    //   icon: <Image preview={false} src={icon_gpu} width={30} />,
    // },
    // {
    //   key: 'display ',
    //   label: translate('display'),
    //   children: systemInfo != null ? <DisplayItem siData={systemInfo} /> : '',
    //   icon: <Image preview={false} src={icon_display} width={30} />,
    // },
    {
      key: 'battery ',
      label: translate('battery'),
      children: systemInfo != null ? <BatteryItem siData={systemInfo} /> : '',
      icon: <Image preview={false} src={icon_battery} width={30} />,
    },
    {
      key: 'os',
      label: translate('os'),
      children: systemInfo != null ? <OSItem siData={systemInfo} /> : '',
      icon: <Image preview={false} src={icon_windows} width={30} />,
    },
    {
      key: 'storage_devices',
      label: translate('storage_devices'),
      children: systemInfo != null ? <StorageDevicesItem siData={systemInfo} /> : '',
      icon: <Image preview={false} src={icon_hdd} width={30} />,
    },
    {
      key: 'network_if',
      label: translate('network_if'),
      children: systemInfo != null ? <NetworkInterfacesItem siData={systemInfo} /> : '',
      icon: <Image preview={false} src={icon_computer_networks} width={30} />,
    },
    {
      key: 'wifi_network',
      label: translate('wifi_network'),
      children: systemInfo != null ? <WifiNetworksItem siData={systemInfo} /> : '',
      icon: <Image preview={false} src={icon_wifi} width={30} />,
    },
    // {
    //   key: 'audio',
    //   label: translate('audio'),
    //   children: systemInfo != null ? <AudioItem siData={systemInfo} /> : '',
    //   icon: <Image preview={false} src={icon_audio} width={30} />,
    // },
    // {
    //   key: 'bluetooth_devices',
    //   label: translate('bluetooth_devices'),
    //   children: systemInfo != null ? <BluetoothItem siData={systemInfo} /> : '',
    //   icon: <Image preview={false} src={icon_bluetooth} width={30} />,
    // },
    {
      key: 'printers',
      label: translate('printers'),
      children: systemInfo != null ? <PrintersItem siData={systemInfo} /> : '',
      icon: <Image preview={false} src={icon_printer} width={30} />,
    },
    {
      key: 'usb_devices',
      label: translate('usb_devices'),
      children: systemInfo != null ? <USBItem siData={systemInfo} /> : '',
      icon: <Image preview={false} src={icon_usb} width={30} />,
    },
    {
      key: 'program',
      label: translate('program'),
      children: systemInfo != null ? <ProgramItem siData={systemInfo} /> : '',
      icon: <Image preview={false} src={icon_program} width={30} />,
    },
  ];

  return <Tabs tabPosition={position} items={items} type="card" />;
}
