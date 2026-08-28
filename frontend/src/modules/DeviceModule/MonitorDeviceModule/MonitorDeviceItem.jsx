import React, { useEffect, useState } from 'react';

import { Button, Card, Col, Row, Divider, Switch, Space, Tooltip, Typography, Flex } from 'antd';

import {  useDispatch } from 'react-redux';

import useLanguage from '@/locale/useLanguage';

import { request } from '@/request';
import { generate as uniqueId } from 'shortid';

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
import { formatGB, formatUptime, statusDevice } from '@/utils/helpers';
import CmdConsole from '@/components/CmdConsole';
import RemoteViewer from './RemoteViewer';

const { Text } = Typography;

export default function MonitorDeviceItem({ config, selectedItem }) {
  const translate = useLanguage();
  return <ServerItem device={selectedItem} />;
}

const policyActions = [
  {
    key: 'block-setting',
    label: 'Settings',
    icon: <SettingOutlined />,
    value: 'blockSetting',
  },
  {
    key: 'block-install',
    label: 'Install',
    icon: <DownloadOutlined />,
    value: 'blockInstall',
  },
  {
    key: 'block-task-manager',
    label: 'Task Manager',
    icon: <ToolOutlined />,
    value: 'blockTaskManager',
  },
  {
    key: 'block-usb',
    label: 'USB',
    icon: <UsbOutlined />,
    value: 'blockUsb',
  },
  {
    key: 'block-network',
    label: 'Network',
    icon: <WifiOutlined />,
    value: 'blockNetwork',
  },
  {
    key: 'block-bluetooth',
    label: 'Bluetooth',
    icon: <BulbOutlined />,
    value: 'blockBluetooth',
  },
];

function Action({ deviceSystem, deviceProgram, disabled = false, device, onUpdateDevice, loadingSystem, loadingProgram }) {
  const translate = useLanguage();
  const [loadingStates, setLoadingStates] = useState({});

  const handelChangeBlockAction = (checked, key) => {
    setLoadingStates((prev) => ({ ...prev, [key]: true }));

    request.post({
      entity: `device/${checked ? key : `un${key}`}/${device._id}`,
    })
      .then((res) => {
        setLoadingStates((prev) => ({ ...prev, [key]: false }));

        if (res && res.success) {
          if (res.result && onUpdateDevice) {
            onUpdateDevice(res.result);
          }
        }
      })
      .catch((err) => {
        setLoadingStates((prev) => ({ ...prev, [key]: false }));
      });
  };

  return (
    <Card
      bordered={false}
      style={{
        borderRadius: 12,
        boxShadow: '0 1px 2px 0 rgba(0, 0, 0, 0.03)',
      }}
    >
      <Flex vertical gap={12}>
        <Text type="secondary" style={{ fontWeight: 500 }}>
          ⚙️ {translate('device_policies') || 'Chính sách bảo mật & Kiểm soát thiết bị'}
        </Text>

        <Row gutter={[12, 12]}>
          {policyActions.map((item) => {
            const isBlocked = !!device?.options?.[item.value];
            const isLoading = !!loadingStates[item.key];

            return (
              <Col xs={12} sm={8} md={8} lg={4} key={uniqueId()}>
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    padding: '8px 12px',
                    borderRadius: 8,
                    background: isBlocked ? 'rgba(239, 68, 68, 0.08)' : 'rgba(255, 255, 255, 0.04)',
                    border: `1px solid ${isBlocked ? 'rgba(239, 68, 68, 0.3)' : 'rgba(255, 255, 255, 0.08)'}`,
                    transition: 'all 0.3s ease',
                  }}
                >
                  <Space size={8}>
                    <span style={{ fontSize: 16, color: isBlocked ? '#ef4444' : '#94a3b8' }}>
                      {item.icon}
                    </span>
                    <Text style={{ fontSize: 13, fontWeight: 500, color: '#e5e7eb' }}>
                      {item.label}
                    </Text>
                  </Space>

                  <Switch
                    size="small"
                    checked={isBlocked}
                    loading={isLoading}
                    onChange={(checked) => handelChangeBlockAction(checked, item.key)}
                  />
                </div>
              </Col>
            );
          })}
        </Row>
      </Flex>

      <Divider style={{ margin: '16px 0' }} />

      <Flex justify="space-between" align="center">
        <Text type="secondary" style={{ fontWeight: 500 }}>
          🔍 {translate('diagnostics') || 'Công cụ chẩn đoán'}
        </Text>

        <Space>
          <Button 
            icon={<GlobalOutlined />} 
            onClick={deviceSystem} 
            disabled={disabled}
            loading={loadingSystem}
          >
            {translate('check_network')}
          </Button>

          <Button 
            icon={<AppstoreOutlined />} 
            onClick={deviceProgram} 
            disabled={disabled}
            loading={loadingProgram}
          >
            {translate('check_program')}
          </Button>
        </Space>
      </Flex>
    </Card>
  );
}

function ServerItem({ device: initialDevice = null }) {
  const translate = useLanguage();
  const dispatch = useDispatch();

  const [device, setDevice] = useState(initialDevice);
  const [networkDefault, setNetworkDefault] = useState();
  const [disk, setDisk] = useState({});
  const [systemInfo, setSystemInfo] = useState();

  const [loadingSystem, setLoadingSystem] = useState(false);
  const [loadingProgram, setLoadingProgram] = useState(false);

  useEffect(() => {
    setDevice(initialDevice);
    setSystemInfo(initialDevice);
    if (initialDevice) {
      if (initialDevice.networkInterfaces) {
        const network = initialDevice.networkInterfaces.find((x) => x.default);
        setNetworkDefault(network);
      }
      if (initialDevice.fsSize) {
        let total = 0;
        let used = 0;
        initialDevice.fsSize.forEach((disk) => {
          total += disk.size;
          used += disk.used;
        });

        setDisk({ total: total, used: used });
      }
    }
  }, [initialDevice]);

  const getSysteminformation = () => {
    let entity = `device/systeminformation/${device._id}`;
    setLoadingSystem(true); 
    request.get({ entity: entity }).then((response) => {
      setSystemInfo(response?.result);
      setLoadingSystem(false); 
    }).catch(() => {
      setLoadingSystem(false);
    });
  };

  const getInstalledApps = () => {
    let entity = `device/installed-apps/${device._id}`;
    setLoadingProgram(true); 
    request.get({ entity: entity }).then((response) => {
      setSystemInfo({ ...systemInfo, program: response?.result });
      setLoadingProgram(false); 
    }).catch(() => {
      setLoadingProgram(false);
    });
  };

  const deviceSystem = () => {
    getSysteminformation();
  };

  const deviceProgram = () => {
    getInstalledApps();
  };

  if (!device) return null;

  return (
    <div>
      <Row style={{ marginBottom: 10 }} gutter={[16, 16]}>
        <Col span={24}>
          <DeviceHeaderCard
            device={{
              _id: device._id,
              name: device.osInfo?.hostname,
              status: statusDevice(device.isOnline, device.lastSeen) ? 'online' : 'offline',
              ip: networkDefault?.ip4,
              lastSeen: device.lastSeen,
              factory: device.info?.factory?.name,
              part: device.info?.part?.name,
              os: device.osInfo?.distro,
              violation: device.softwareInfringement ? 'violation' : 'noViolation',
            }}
          />
        </Col>

        <Col span={12}>
          <DeviceKpiOverview
            metrics={{
              cpu: Number(device?.currentLoad?.currentLoad || 0).toFixed(2),
              ramUsed: formatGB(device.mem?.used || 0),
              ramTotal: formatGB(device.mem?.total || 0),
              ramPercent: 75,
              disk: disk.total ? ((disk.used / disk.total) * 100).toFixed(2) : 0,
              network: device.networkStats || [],
              uptime: formatUptime(device.time?.uptime || 0),
              version: device.info?.version,
            }}
          />
        </Col>
        <Col span={12}>
          <CmdConsole device={device} />
        </Col>
        <Col span={24}>
          <RemoteViewer device={device} />
        </Col>
        <Col span={24}>
          <Action
            deviceSystem={deviceSystem}
            deviceProgram={deviceProgram}
            disabled={false}
            device={device}
            onUpdateDevice={(updatedData) => setDevice(updatedData)}
            loadingSystem={loadingSystem}  
            loadingProgram={loadingProgram}
          />
        </Col>
      </Row>

      <Row>
        <Col span={24}>
          <NetworkInfo systemInfo={systemInfo} />
        </Col>
      </Row>
    </div>
  );
}

const NetworkInfo = ({ systemInfo }) => {
  const translate = useLanguage();

  return (
    <>
      <Divider orientation="left">{translate('system-information')} </Divider>
      <SystemInfo systemInfo={systemInfo} position="top" />
    </>
  );
};
