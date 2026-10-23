import { useMemo, useRef } from 'react';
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
import WindowsItem from '@/components/System/WindowsItem';
import OfficeItem from '@/components/System/OfficeItem';
import ServiceItem from '@/components/System/ServiceItem';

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

import './style.css';

const TabLabel = ({ icon, label }) => (
  <div className="tab-label">
    <Image preview={false} src={icon} width={22} />
    <span>{label}</span>
  </div>
);

export default function SystemInfo({ systemInfo, position = 'left' }) {
  const translate = useLanguage();

  // The tab components read siData once on mount, so give them a new key whenever a different
  // snapshot (history row, live agent check) is passed in; the selected tab is kept.
  const revision = useRef(0);
  const dataKey = useMemo(() => ++revision.current, [systemInfo]);

  const createTab = (key, label, icon, Component) => ({
    key,
    label: <TabLabel icon={icon} label={label} />,
    children: systemInfo ? <Component key={dataKey} siData={systemInfo} /> : null,
  });

  const items = [
    createTab('network_if', translate('network_if'), icon_computer_networks, NetworkInterfacesItem),
    createTab('program', translate('program'), icon_program, ProgramItem),
    createTab('service', translate('services') || 'Services', icon_program, ServiceItem),
    createTab('system_info', translate('system_info'), icon_system_info, SystemInfoItem),
    createTab('cpu', translate('cpu'), icon_cpu, CPUItem),
    createTab('memory', translate('memory'), icon_ram, MemoryInfoItem),
    createTab('graphics', translate('graphics'), icon_gpu, GraphicsItem),
    createTab('display', translate('display'), icon_display, DisplayItem),
    createTab('battery', translate('battery'), icon_battery, BatteryItem),
    createTab('os', translate('os'), icon_windows, OSItem),
    createTab('storage_devices', translate('storage_devices'), icon_hdd, StorageDevicesItem),
    createTab('audio', translate('audio'), icon_audio, AudioItem),
    createTab('bluetooth_devices', translate('bluetooth_devices'), icon_bluetooth, BluetoothItem),
    createTab('printers', translate('printers'), icon_printer, PrintersItem),
    createTab('usb_devices', translate('usb_devices'), icon_usb, USBItem),
    createTab('wifi_network', translate('wifi_network'), icon_wifi, WifiNetworksItem),
    createTab('windows', translate('windows'), icon_windows, WindowsItem),
    createTab('office', translate('office'), icon_program, OfficeItem),
  ];

  return <Tabs className="system-tabs" tabPosition={position} items={items} />;
}
