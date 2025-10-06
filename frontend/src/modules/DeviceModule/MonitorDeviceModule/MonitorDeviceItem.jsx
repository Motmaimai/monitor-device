import React, { useEffect, useRef, useState } from 'react';

import { Button, Card, Col, Input, Row, Space, Table, Form, Tabs, Divider, Tag } from 'antd';

import useWebSocket, { ReadyState } from 'react-use-websocket';

import { selectCurrentItem } from '@/redux/monitor/selectors';
import { useSelector, useDispatch } from 'react-redux';

import ChartColumn from '@/modules/ChartModule/Column';
import { formatDatetime, formatSizeUnits } from '@/utils/helpers';
import useLanguage from '@/locale/useLanguage';
import { useNavigate } from 'react-router-dom';

import { useMonitorContext } from '@/context/monitor';

import { request } from '@/request';
import typesDef from '@/utils/typesDef';
import serviceMessage from '@/utils/serviceMessage';
import { generate as uniqueId } from 'shortid';

import './style.css';
import {
  CheckSquareOutlined,
  LogoutOutlined,
  ProductOutlined,
  RedoOutlined,
} from '@ant-design/icons';
import { monitor } from '@/redux/monitor/actions';
import SystemInfo from '@/components/System/SystemInfo';

export default function MonitorDeviceItem({ config, selectedItem }) {
  const translate = useLanguage();
  const { entity, ENTITY_NAME } = config;
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const [deviceName, setDeviceName] = useState('');
  const [driverHost, setDriverHost] = useState('');

  const { result: currentResult } = useSelector(selectCurrentItem);

  const resetMonitor = {
    status: '',
    client: {
      company: '',
      email: '',
      phone: '',
      address: '',
    },
    subTotal: 0,
    taxTotal: 0,
    taxRate: 0,
    total: 0,
    credit: 0,
    number: 0,
    year: 0,
  };

  const [itemslist, setItemsList] = useState([]);
  const [currentMonitor, setCurrentMonitor] = useState(selectedItem ?? resetMonitor);

  useEffect(() => {
    if (currentResult) {
      const network = currentResult.networkInterfaces.find((x) => {
        return x.default;
      });
      setDriverHost(`http://${network.ip4}:1234`);
      setDeviceName(`${translate('device')} : ${network._id}`);
    }
  }, [currentMonitor]);

  return <ServerItem name={deviceName} url={driverHost} device={currentMonitor} />;
}

function Action({ shutDown, restart, deviceSystem, deviceProgram, disabled = false }) {
  const translate = useLanguage();
  return (
    <div>
      <Button onClick={restart} disabled={disabled} key={`${uniqueId()}`} icon={<RedoOutlined />}>
        {translate('restart')}
      </Button>
      <Button
        onClick={shutDown}
        disabled={disabled}
        key={`${uniqueId()}`}
        icon={<LogoutOutlined />}
      >
        {translate('shutdown')}
      </Button>
      <Button
        onClick={deviceProgram}
        disabled={disabled}
        key={`${uniqueId()}`}
        icon={<ProductOutlined />}
      >
        {translate('check_program')}
      </Button>
      <Button
        onClick={deviceSystem}
        disabled={disabled}
        key={`${uniqueId()}`}
        icon={<CheckSquareOutlined />}
      >
        {translate('check_network')}
      </Button>
    </div>
  );
}

function ServerItem({ url = 'http://localhost:1234', device = null }) {
  const translate = useLanguage();
  const dispatch = useDispatch();

  const { state, monitorContextAction } = useMonitorContext();
  const { modalConfirm } = monitorContextAction;
  const { confirmModal } = state;

  const [message, setMessage] = useState('');
  const [connect, setConnect] = useState(false);

  const [program, setProgram] = useState([]);
  const [systemInfo, setSystemInfo] = useState();
  const [loading, setLoading] = useState(true);

  const columns = [
    {
      title: translate('app_name'),
      dataIndex: 'appName',
      key: 'appName',
    },
    {
      title: translate('identifier'),
      dataIndex: 'appIdentifier',
      key: 'appIdentifier',
    },
    {
      title: translate('app_path'),
      dataIndex: 'DisplayIcon',
      key: 'DisplayIcon',
    },
    {
      title: translate('app_version'),
      dataIndex: 'appVersion',
      key: 'appVersion',
    },
    {
      title: translate('app_install_date'),
      dataIndex: 'appInstallDate',
      key: 'appInstallDate',
    },
  ];

  const getSysteminformation = () => {
    let entity = `device/systeminformation/${device._id}`;
    request.get({ entity: entity }).then((response) => {
      setSystemInfo(response?.result)
      setConnect(true)
      setLoading(false)
    });
  }

  const getInstalledApps = () => {
    let entity = `device/installed-apps/${device._id}`;
    request.get({ entity: entity }).then((response) => {
      setProgram(response?.result)
    });
  }

  useEffect(() => {
    getSysteminformation();
  },[device])


  const updateDevice = (data) => {
    let entity = 'device';
    let id = device._id;
    dispatch(monitor.update({ entity, id, jsonData: data }));
  };

  const deviceSystem = () => {
    serviceMessage.type = typesDef.DEVICE_SYSTEM;
    setMessage(serviceMessage);
    setLoading(true);
    updateDevice({
      number_check: device.number_check + 1 || 1,
    });
  };

  const deviceProgram = () => {
    getInstalledApps();
  };

  const shutDownDevice = () => {
    modalConfirm.open(typesDef.DEVICE_SHUT_DOWN);
  };

  const restartDevice = () => {
    modalConfirm.open(typesDef.DEVICE_RESTART);
  };

  useEffect(() => {
    if (!confirmModal.isOpen && confirmModal.action != 'ACTION') {
      switch (confirmModal.action) {
        case typesDef.DEVICE_SHUT_DOWN:
          serviceMessage.type = typesDef.DEVICE_SHUT_DOWN;
          setMessage(serviceMessage);
          break;
        case typesDef.DEVICE_RESTART:
          serviceMessage.type = typesDef.DEVICE_RESTART;
          setMessage(serviceMessage);
          break;
      }
    }
  }, [confirmModal.isOpen, confirmModal.action]);

  return (
    <div>
      <div className="body">
        <Divider>
          {connect ? (
            <Tag color="green">{translate('device_connection')}</Tag>
          ) : (
            <Tag color="red">{translate('device_disconnect')}</Tag>
          )}
        </Divider>
        <Card
          title={`${translate('ip_address')} : ${loading ? translate('loading') : url}`}
          loading={loading}
          extra={
            <Action
              shutDown={shutDownDevice}
              restart={restartDevice}
              deviceSystem={deviceSystem}
              deviceProgram={deviceProgram}
              disabled={false}
            />
          }
        >
          <Row>
            <Col span={24}>
              <NetwokInfo systemInfo={systemInfo} />
            </Col>
            <Divider />
            <Col span={24}>
              <Table width="100%" columns={columns} dataSource={program} />
            </Col>
          </Row>
        </Card>
      </div>
    </div>
  );
}

const NetwokInfo = ({ systemInfo }) => {
  const translate = useLanguage();

  return <SystemInfo systemInfo={systemInfo} position="top" />;
};
