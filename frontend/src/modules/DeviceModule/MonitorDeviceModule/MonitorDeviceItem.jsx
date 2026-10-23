import { useEffect, useMemo, useState } from 'react';

import { Button, Space, Switch } from 'antd';

import useLanguage from '@/locale/useLanguage';

import { request } from '@/request';

import './style.css';
import {
  AppstoreOutlined,
  BulbOutlined,
  DownloadOutlined,
  GlobalOutlined,
  SettingOutlined,
  ToolOutlined,
  UsbOutlined,
  WifiOutlined,
} from '@ant-design/icons';
import SystemInfo from '@/components/System/SystemInfo';
import DeviceHeaderCard from './DeviceHeaderCard';
import DeviceKpiOverview from './DeviceKpiOverview';
import { isDeviceOnline } from '@/utils/deviceStatus';
import { formatDateTime, primaryInterface } from '@/utils/format';
import { Panel } from '@/components/Monitor';
import CmdConsole from '@/components/CmdConsole';
import RemoteViewer from './RemoteViewer';

export default function MonitorDeviceItem({ selectedItem }) {
  return <ServerItem device={selectedItem} />;
}

const policyActions = [
  { key: 'block-setting', label: 'Settings', icon: <SettingOutlined />, value: 'blockSetting' },
  { key: 'block-install', label: 'Install', icon: <DownloadOutlined />, value: 'blockInstall' },
  { key: 'block-task-manager', label: 'Task Manager', icon: <ToolOutlined />, value: 'blockTaskManager' },
  { key: 'block-usb', label: 'USB', icon: <UsbOutlined />, value: 'blockUsb' },
  { key: 'block-network', label: 'Network', icon: <WifiOutlined />, value: 'blockNetwork' },
  { key: 'block-bluetooth', label: 'Bluetooth', icon: <BulbOutlined />, value: 'blockBluetooth' },
];

function Policies({ device, onUpdateDevice, deviceSystem, deviceProgram, loadingSystem, loadingProgram }) {
  const translate = useLanguage();
  const [loadingStates, setLoadingStates] = useState({});

  const handelChangeBlockAction = (checked, key) => {
    setLoadingStates((prev) => ({ ...prev, [key]: true }));
    request
      .post({ entity: `device/${checked ? key : `un${key}`}/${device._id}` })
      .then((res) => {
        if (res?.success && res.result && onUpdateDevice) onUpdateDevice(res.result);
      })
      .finally(() => {
        setLoadingStates((prev) => ({ ...prev, [key]: false }));
      });
  };

  return (
    <Panel
      title={translate('device_policies')}
      hint={translate('policy_hint')}
      extra={
        <Space size={4} wrap>
          <Button size="small" icon={<GlobalOutlined />} onClick={deviceSystem} loading={loadingSystem}>
            {translate('check_network')}
          </Button>
          <Button size="small" icon={<AppstoreOutlined />} onClick={deviceProgram} loading={loadingProgram}>
            {translate('check_program')}
          </Button>
        </Space>
      }
    >
      <div className="md-policy-grid">
        {policyActions.map((item) => {
          const isBlocked = !!device?.options?.[item.value];
          return (
            <div key={item.key} className={`md-policy${isBlocked ? ' md-policy--blocked' : ''}`}>
              <span className="md-policy__name">
                {item.icon}
                {item.label}
              </span>
              <span className="md-policy__state">
                <span className="md-faint">{isBlocked ? translate('blocked') : translate('allowed')}</span>
                <Switch
                  size="small"
                  aria-label={`${item.label}: ${isBlocked ? translate('blocked') : translate('allowed')}`}
                  checked={isBlocked}
                  loading={!!loadingStates[item.key]}
                  onChange={(checked) => handelChangeBlockAction(checked, item.key)}
                />
              </span>
            </div>
          );
        })}
      </div>
    </Panel>
  );
}

function ServerItem({ device: initialDevice = null }) {
  const translate = useLanguage();

  const [device, setDevice] = useState(initialDevice);
  const [systemInfo, setSystemInfo] = useState(initialDevice);
  const [liveCheckedAt, setLiveCheckedAt] = useState(null);

  const [loadingSystem, setLoadingSystem] = useState(false);
  const [loadingProgram, setLoadingProgram] = useState(false);

  useEffect(() => {
    setDevice(initialDevice);
    setSystemInfo(initialDevice);
    setLiveCheckedAt(null);
  }, [initialDevice]);

  const network = useMemo(() => primaryInterface(device?.networkInterfaces), [device]);

  // Live queries to the agent; results replace the stored snapshot in the tabs only.
  const getSysteminformation = () => {
    setLoadingSystem(true);
    request
      .get({ entity: `device/systeminformation/${device._id}` })
      .then((response) => {
        if (response?.success) {
          setSystemInfo(response.result);
          setLiveCheckedAt(new Date());
        }
      })
      .finally(() => setLoadingSystem(false));
  };

  const getInstalledApps = () => {
    setLoadingProgram(true);
    request
      .get({ entity: `device/installed-apps/${device._id}` })
      .then((response) => {
        if (response?.success) {
          setSystemInfo((prev) => ({ ...prev, program: response.result }));
          setLiveCheckedAt(new Date());
        }
      })
      .finally(() => setLoadingProgram(false));
  };

  if (!device) return null;

  const online = isDeviceOnline(device.isOnline, device.lastSeen);
  const changed =
    Boolean(device.latestInfo) &&
    (device.uuid?.os !== device.latestInfo?.uuid?.os || device.uuid?.hardware !== device.latestInfo?.uuid?.hardware);

  return (
    <div>
      <div className="md-section">
        <DeviceHeaderCard
          device={{
            _id: device._id,
            name: device.osInfo?.hostname,
            username: device.info?.username,
            online,
            ip: network?.ip4,
            mac: network?.mac || device.primaryMac,
            lastSeen: device.lastSeen,
            updated: device.updated,
            factory: device.info?.factory?.name,
            part: device.info?.part?.name,
            os: [device.osInfo?.distro, device.osInfo?.release].filter(Boolean).join(' '),
            model: [device.system?.manufacturer, device.system?.model].filter(Boolean).join(' '),
            version: device.info?.version,
            violation: device.softwareInfringement,
            changed,
          }}
        />
      </div>

      {!online && (
        <div className="md-notice md-notice--warning md-section" role="status">
          {translate('offline_snapshot_notice').replace('{time}', formatDateTime(device.updated || device.lastSeen))}
        </div>
      )}

      <div className="md-section">
        <Panel title={translate('resource_usage')} hint={translate('from_last_inventory_upload')}>
          <DeviceKpiOverview device={device} />
        </Panel>
      </div>

      <div className="md-section">
        <Policies
          device={device}
          onUpdateDevice={(updatedData) => setDevice(updatedData)}
          deviceSystem={getSysteminformation}
          deviceProgram={getInstalledApps}
          loadingSystem={loadingSystem}
          loadingProgram={loadingProgram}
        />
      </div>

      <div className="md-grid md-grid--2 md-section">
        <CmdConsole device={device} />
        <RemoteViewer device={device} />
      </div>

      <Panel
        title={translate('system-information')}
        hint={
          liveCheckedAt
            ? `${translate('live_from_agent')} ${formatDateTime(liveCheckedAt)}`
            : translate('from_last_inventory_upload')
        }
      >
        <SystemInfo systemInfo={systemInfo} position="top" />
      </Panel>
    </div>
  );
}
