import React, { useEffect, useState } from 'react';

import { Button, Card, Col, Row, Table, Divider, Tag, Switch } from 'antd';

import { selectCurrentItem } from '@/redux/monitor/selectors';
import { useSelector, useDispatch } from 'react-redux';

import useLanguage from '@/locale/useLanguage';

import { request } from '@/request';
import { generate as uniqueId } from 'shortid';

import './style.css';
import { CheckSquareOutlined, ProductOutlined } from '@ant-design/icons';
import SystemInfo from '@/components/System/SystemInfo';

export default function MonitorDeviceItem({ config, selectedItem }) {
  const translate = useLanguage();
  const [deviceName, setDeviceName] = useState('');
  const [driverHost, setDriverHost] = useState('');

  const { result: currentResult } = useSelector(selectCurrentItem);

  useEffect(() => {
    if (currentResult) {
      if (currentResult.networkInterfaces) {
        const network = currentResult.networkInterfaces.find((x) => {
          return x.default;
        });
        setDriverHost(`http://${network.ip4}:1234`);
        setDeviceName(`${translate('device')} : ${network._id}`);
      }
    }
  }, [currentResult]);

  return <ServerItem name={deviceName} url={driverHost} device={selectedItem} />;
}

function Action({ deviceSystem, deviceProgram, disabled = false, device }) {
  const translate = useLanguage();

  const handelChangeBlockAction = (checked, key) => {
    if (checked) {
      request.post({ entity: `device/${key}/${device._id}` });
    } else {
      request.post({ entity: `device/un${key}/${device._id}` });
    }
  };

  return (
    <div>
      <Switch
        checkedChildren={translate('block-setting')}
        unCheckedChildren={translate('unblock-setting')}
        defaultChecked={device?.options?.blockSetting}
        onChange={(checked) => {
          handelChangeBlockAction(checked, 'block-setting');
        }}
      />
      <Switch
        checkedChildren={translate('block-install')}
        unCheckedChildren={translate('unblock-install')}
        defaultChecked={device?.options?.blockInstall}
        onChange={(checked) => {
          handelChangeBlockAction(checked, 'block-install');
        }}
      />
      <Switch
        checkedChildren={translate('block-task-manager')}
        unCheckedChildren={translate('unblock-task-manager')}
        defaultChecked={device?.options?.blockTaskManager}
        onChange={(checked) => {
          handelChangeBlockAction(checked, 'block-task-manager');
        }}
      />
      <Switch
        checkedChildren={translate('block-usb')}
        unCheckedChildren={translate('unblock-usb')}
        defaultChecked={device?.options?.blockUsb}
        onChange={(checked) => {
          handelChangeBlockAction(checked, 'block-usb');
        }}
      />
      <Button
        onClick={deviceSystem}
        disabled={disabled}
        key={`${uniqueId()}`}
        icon={<CheckSquareOutlined />}
      >
        {translate('check_network')}
      </Button>
      <Button
        onClick={deviceProgram}
        disabled={disabled}
        key={`${uniqueId()}`}
        icon={<ProductOutlined />}
      >
        {translate('check_program')}
      </Button>
    </div>
  );
}

function ServerItem({ url = 'http://localhost:1234', device = null }) {
  const translate = useLanguage();
  const dispatch = useDispatch();

  const [message, setMessage] = useState('');

  const [systemInfo, setSystemInfo] = useState();
  const [loading, setLoading] = useState(true);

  const getSysteminformation = () => {
    setLoading(true);
    let entity = `device/systeminformation/${device._id}`;
    request.get({ entity: entity }).then((response) => {
      setSystemInfo(response?.result);
      setLoading(false);
    });
  };

  const getInstalledApps = () => {
    setLoading(true);
    let entity = `device/installed-apps/${device._id}`;
    request.get({ entity: entity }).then((response) => {
      setSystemInfo({ ...systemInfo, program: response?.result });
      setLoading(false);
    });
  };

  const checkActive = () => {
    setMessage(translate('connecting_device'));
    let entity = `device/check-online/${device._id}`;
    request
      .get({ entity: entity })
      .then((response) => {
        if (response.result?.active) {
          setMessage(translate('device_active'));
        } else {
          setMessage(translate('device_not_active'));
        }
      })
      .catch(() => {
        setMessage(translate('device_not_active'));
      });
  };

  useEffect(() => {
    setSystemInfo(device);
    setLoading(false);
    checkActive();
  }, [device]);

  const deviceSystem = () => {
    getSysteminformation();
  };

  const deviceProgram = () => {
    getInstalledApps();
  };

  return (
    <div>
      <Card
        title={`${translate('ip_address')} : ${loading ? translate('loading') : url} - ${message}`}
        loading={loading}
        extra={
          <Action
            deviceSystem={deviceSystem}
            deviceProgram={deviceProgram}
            disabled={false}
            device={device}
          />
        }
      >
        <Row>
          <Col span={24}>
            <NetworkInfo systemInfo={systemInfo} />
          </Col>
        </Row>
      </Card>
    </div>
  );
}

const NetworkInfo = ({ systemInfo }) => {
  const translate = useLanguage();

  return (
    <>
      <Row gutter={5}>
        <Col span={5}>
          <Card size="small" title={translate('username')} variant="borderless">
            {systemInfo?.info?.username}
          </Card>
        </Col>
        <Col span={5}>
          <Card size="small" title={translate('server-connect')} variant="borderless">
            {systemInfo?.info?.server}
          </Card>
        </Col>
        <Col span={5}>
          <Card size="small" title={translate('factory')} variant="borderless">
            {systemInfo?.info?.factory?.name}
          </Card>
        </Col>
        <Col span={5}>
          <Card size="small" title={translate('part')} variant="borderless">
            {systemInfo?.info?.part?.name}
          </Card>
        </Col>
        <Col span={4}>
          <Card size="small" title={translate('version')} variant="borderless">
            {systemInfo?.info?.version}
          </Card>
        </Col>
      </Row>
      <Divider orientation="left">{translate('system-information')} </Divider>
      <SystemInfo systemInfo={systemInfo} position="top" />
    </>
  );
};
