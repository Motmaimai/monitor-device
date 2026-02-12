import React, { useEffect, useState } from 'react';

import { Button, Card, Col, Row, Divider, Switch, Space, Tooltip, Typography, Flex } from 'antd';

import { selectCurrentItem } from '@/redux/monitor/selectors';
import { useSelector, useDispatch } from 'react-redux';

import useLanguage from '@/locale/useLanguage';

import { request } from '@/request';
import { generate as uniqueId } from 'shortid';

import './style.css';
import {
  AppstoreOutlined,
  DownloadOutlined,
  GlobalOutlined,
  SettingOutlined,
  ToolOutlined,
  UsbOutlined,
} from '@ant-design/icons';
import SystemInfo from '@/components/System/SystemInfo';
import DeviceHeaderCard from './DeviceHeaderCard';
import DeviceKpiOverview from './DeviceKpiOverview';
import { formatGB, formatUptime, statusDevice } from '@/utils/helpers';
import CmdConsole from '@/components/CmdConsole';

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
];

function Action({ deviceSystem, deviceProgram, disabled = false, device }) {
  const translate = useLanguage();

  const handelChangeBlockAction = (checked, key) => {
    request.post({
      entity: `device/${checked ? key : `un${key}`}/${device._id}`,
    });
  };

  return (
    <Card
      bordered={false}
      style={{
        borderRadius: 12,
      }}
    >
      {/* POLICY SECTION */}
      <Flex justify="space-between">
        <Text type="secondary">⚙️ {translate('device_policies')}</Text>

        <Space wrap size="large">
          {policyActions.map((item) => (
            <Space key={item.key}>
              <Tooltip title={`Block ${item.label}`}>{item.icon}</Tooltip>

              <Switch
                size="small"
                checked={device?.options?.[item.value]}
                onChange={(checked) => handelChangeBlockAction(checked, item.key)}
              />

              <Text style={{ color: '#e5e7eb' }}>{item.label}</Text>
            </Space>
          ))}
        </Space>
      </Flex>

      <Divider />
      {/* DIAGNOSTIC SECTION */}

      <Flex justify="space-between">
        <Text type="secondary">🔍 {translate('diagnostics')}</Text>

        <Space>
          <Button icon={<GlobalOutlined />} onClick={deviceSystem} disabled={disabled}>
            {translate('check_network')}
          </Button>

          <Button icon={<AppstoreOutlined />} onClick={deviceProgram} disabled={disabled}>
            {translate('check_program')}
          </Button>
        </Space>
      </Flex>
    </Card>
  );
}

function ServerItem({ device = null }) {
  const translate = useLanguage();
  const dispatch = useDispatch();

  const [networkDefault, setNetworkDefault] = useState();
  const [disk, setDisk] = useState({});
  const [systemInfo, setSystemInfo] = useState();

  const getSysteminformation = () => {
    let entity = `device/systeminformation/${device._id}`;
    request.get({ entity: entity }).then((response) => {
      setSystemInfo(response?.result);
    });
  };

  const getInstalledApps = () => {
    let entity = `device/installed-apps/${device._id}`;
    request.get({ entity: entity }).then((response) => {
      setSystemInfo({ ...systemInfo, program: response?.result });
    });
  };

  useEffect(() => {
    setSystemInfo(device);
    if (device) {
      if (device.networkInterfaces) {
        const network = device.networkInterfaces.find((x) => {
          return x.default;
        });
        setNetworkDefault(network);
      }
      if (device.fsSize) {
        let total = 0;
        let used = 0;
        device.fsSize.forEach((disk) => {
          total += disk.size;
          used += disk.used;
        });

        setDisk({
          total: total,
          used: used,
        });
      }
    }
  }, [device]);

  const deviceSystem = () => {
    getSysteminformation();
  };

  const deviceProgram = () => {
    getInstalledApps();
  };

  return (
    <div>
      <Row style={{ marginBottom: 10 }} gutter={[16, 16]}>
        <Col span={24}>
          <DeviceHeaderCard
            device={{
              _id: device._id,
              name: device.osInfo.hostname,
              status: statusDevice(device.isOnline, device.lastSeen) ? 'online' : 'offline', // online | offline
              ip: networkDefault?.ip4,
              lastSeen: device.lastSeen,
              factory: device.info.factory?.name,
              part: device.info.part?.name,
              os: device.osInfo.distro,
              violation: device.softwareInfringement ? 'violation' : 'noViolation', // violation | noViolation
            }}
          />
        </Col>

        <Col span={12}>
          <DeviceKpiOverview
            metrics={{
              cpu: Number(device?.currentLoad?.currentLoad).toFixed(2),
              ramUsed: formatGB(device.mem.used),
              ramTotal: formatGB(device.mem.total),
              ramPercent: 75,
              disk: ((disk.used / disk.total) * 100).toFixed(2),
              network: device.networkStats || [],
              uptime: formatUptime(device.time?.uptime),
              version: device.info.version,
            }}
          />
        </Col>
        <Col span={12}>
          <CmdConsole device={device} />
        </Col>

        <Col span={24}>
          <Action
            deviceSystem={deviceSystem}
            deviceProgram={deviceProgram}
            disabled={false}
            device={device}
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
