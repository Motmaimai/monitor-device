import { useMemo } from 'react';
import { Tabs } from 'antd';
import {
  AppstoreOutlined,
  DesktopOutlined,
  GlobalOutlined,
  ProfileOutlined,
  WindowsOutlined,
} from '@ant-design/icons';
import useLanguage from '@/locale/useLanguage';

import ProgramItem from './ProgramItem';
import ServiceItem from './ServiceItem';
import { CopyableValue, EmptyState, formatBytes, hasAny } from './kit';
import {
  AudioSection,
  BatterySection,
  BluetoothSection,
  DisplaySection,
  GraphicsSection,
  LicenceSection,
  MainboardSection,
  MemorySection,
  NetworkSection,
  OperatingSystemSection,
  PrinterSection,
  ProcessorSection,
  StorageSection,
  UsbSection,
  WifiSection,
} from './sections';
import { EMPTY, primaryInterface } from '@/utils/format';

import './style.css';

/*
  Shared System Information view. Props unchanged: { systemInfo, position }.

  `systemInfo` is a device document, a live agent snapshot, or a partial history row. The identity
  header summarises the device; the tabs show detail, and a tab is rendered only when it has data,
  so there are never empty tabs and partial data never crashes a tab (every field is optional).
*/

function IdentityHeader({ d }) {
  const osInfo = d.osInfo || {};
  const system = d.system || {};
  const cpu = d.cpu || {};
  const mem = d.mem || {};
  const net = primaryInterface(d.networkInterfaces);
  const uuid = (d.uuid && (d.uuid.hardware || d.uuid.os)) || system.uuid;

  const name = osInfo.hostname || system.model || EMPTY;
  const subtitleParts = [
    [osInfo.distro, osInfo.arch].filter(Boolean).join(' · '),
    osInfo.build && `Build ${osInfo.build}`,
    [system.manufacturer, system.model].filter(Boolean).join(' '),
  ].filter(Boolean);

  const facts = [
    cpu.brand && { label: 'CPU', value: cpu.brand },
    mem.total && { label: 'RAM', value: formatBytes(mem.total) },
    net?.ip4 && { label: 'IPv4', value: net.ip4, mono: true },
    (net?.mac || d.primaryMac) && { label: 'MAC', value: String(net?.mac || d.primaryMac).toUpperCase(), mono: true },
  ].filter(Boolean);

  return (
    <div className="sysinfo-identity">
      <div className="sysinfo-identity__main">
        <DesktopOutlined className="sysinfo-identity__icon" />
        <div className="sysinfo-identity__text">
          <div className="sysinfo-identity__name" title={name}>{name}</div>
          {subtitleParts.length > 0 && (
            <div className="sysinfo-identity__sub">{subtitleParts.join('  ·  ')}</div>
          )}
        </div>
      </div>
      {(facts.length > 0 || uuid) && (
        <div className="sysinfo-identity__facts">
          {facts.map((f) => (
            <div className="sysinfo-identity__fact" key={f.label}>
              <span className="sysinfo-identity__fact-label">{f.label}</span>
              <span className={`sysinfo-identity__fact-value${f.mono ? ' md-mono' : ''}`} title={f.value}>
                {f.value}
              </span>
            </div>
          ))}
          {uuid && (
            <div className="sysinfo-identity__fact">
              <span className="sysinfo-identity__fact-label">UUID</span>
              <span className="sysinfo-identity__fact-value"><CopyableValue value={uuid} /></span>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

const iconLabel = (Icon, text) => (
  <span className="sysinfo-tab-label">
    <Icon aria-hidden /> {text}
  </span>
);

export default function SystemInfo({ systemInfo, position = 'left' }) {
  const translate = useLanguage();
  const d = systemInfo && typeof systemInfo === 'object' ? systemInfo : null;

  const items = useMemo(() => {
    if (!d) return [];

    const hardware = [
      <ProcessorSection d={d} key="cpu" />,
      <MemorySection d={d} key="mem" />,
      <StorageSection d={d} key="storage" />,
      <GraphicsSection d={d} key="gpu" />,
      <DisplaySection d={d} key="display" />,
      <AudioSection d={d} key="audio" />,
      <UsbSection d={d} key="usb" />,
      <BluetoothSection d={d} key="bt" />,
      <PrinterSection d={d} key="printer" />,
      <BatterySection d={d} key="battery" />,
      <MainboardSection d={d} key="board" />,
    ].filter(Boolean);

    const os = [
      <OperatingSystemSection d={d} key="os" />,
      <LicenceSection d={d} key="lic" />,
    ].filter(Boolean);

    const network = [
      <NetworkSection d={d} key="net" />,
      <WifiSection d={d} key="wifi" />,
    ].filter(Boolean);

    const tabs = [];
    const push = (key, Icon, label, content, present) => {
      if (present) tabs.push({ key, label: iconLabel(Icon, label), children: <div className="sysinfo-pane">{content}</div> });
    };

    push('hardware', DesktopOutlined, translate('hardware'), hardware,
      hasAny(d.cpu, d.cpuCache, d.mem, d.memLayout, d.fsSize, d.diskLayout, d.graphics, d.audio, d.usb, d.bluetoothDevices, d.printer, d.battery, d.system, d.bios, d.baseboard, d.chassis));
    push('os', WindowsOutlined, translate('operating_system') || 'Operating system', os,
      hasAny(d.osInfo, d.uuid, d.versions, d.windowsKey, d.office));
    push('network', GlobalOutlined, translate('network'), network,
      hasAny(d.networkInterfaces, d.wifiNetworks) || d.networkInterfaceDefault || d.networkGatewayDefault);
    push('software', AppstoreOutlined, translate('software') || 'Software', <ProgramItem siData={d} />,
      Array.isArray(d.program) && d.program.length > 0);
    push('services', ProfileOutlined, translate('services') || 'Services', <ServiceItem siData={d} />,
      Array.isArray(d.services) && d.services.length > 0);

    return tabs;
  }, [d, translate]);

  if (!d || (items.length === 0 && !hasAny(d.osInfo, d.system))) {
    return <EmptyState text={translate('no_system_information') || 'No system information has been collected for this device.'} />;
  }

  return (
    <div className="sysinfo">
      <IdentityHeader d={d} />
      {items.length > 0 ? (
        <Tabs className="system-tabs" tabPosition={position} items={items} />
      ) : (
        <EmptyState text={translate('no_system_information') || 'No detailed system information has been collected.'} />
      )}
    </div>
  );
}
