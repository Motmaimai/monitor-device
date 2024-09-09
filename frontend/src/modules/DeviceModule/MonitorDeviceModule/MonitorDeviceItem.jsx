import React, { useEffect, useRef, useState } from 'react';

import { Button, Card, Col, Input, Row, Space, Table, Form, Tabs, Divider } from 'antd';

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
  const [wsUrl, setWsUrl] = useState('');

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
      setWsUrl(`ws://${network.ip4}:8000`);
      setDeviceName(`${translate('device')} : ${network._id}`);
    }
  }, [currentMonitor]);

  return <ServerItem name={deviceName} url={wsUrl} device={currentMonitor} />;
}

function Action({ shutDown, restart, deviceSystem, deviceProgram }) {
  const translate = useLanguage();
  return (
    <div>
      <Button onClick={restart} key={`${uniqueId()}`} icon={<RedoOutlined />}>
        {translate('restart')}
      </Button>
      <Button onClick={shutDown} key={`${uniqueId()}`} icon={<LogoutOutlined />}>
        {translate('shutdown')}
      </Button>
      <Button onClick={deviceProgram} key={`${uniqueId()}`} icon={<ProductOutlined />}>
        {translate('check_program')}
      </Button>
      <Button onClick={deviceSystem} key={`${uniqueId()}`} icon={<CheckSquareOutlined />}>
        {translate('check_network')}
      </Button>
    </div>
  );
}

function ServerItem({ url = 'ws://127.0.0.1:8000', device = null }) {
  const translate = useLanguage();
  const dispatch = useDispatch();

  const { state, monitorContextAction } = useMonitorContext();
  const { modalConfirm } = monitorContextAction;
  const { confirmModal } = state;

  const [message, setMessage] = useState('');
  const [sendSocket, setSendSocket] = useState(true);

  const [program, setProgram] = useState([]);
  const [systemInfo, setSystemInfo] = useState();
  const [loading, setLoading] = useState(false);
  const [loadingPing, setLoadingPing] = useState(false);

  const [ping, setPing] = useState('');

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

  const { sendJsonMessage, readyState } = useWebSocket(url, {
    onOpen: () => {
      console.log('WebSocket connection established : ', url);
    },
    share: true,
    filter: () => false,
    retryOnError: true,
    shouldReconnect: () => true,
    onMessage: (message) => {
      let data = JSON.parse(message.data);
      console.log('WebSocket : ', data);
      switch (data.type) {
        case typesDef.DEVICE_SYSTEM:
          setSystemInfo(data.data);
          setLoading(false);
          break;
        case typesDef.DEVICE_PROGRAM:
          setProgram(data.data);
          setLoading(false);
          break;
        case typesDef.DEVICE_PING:
          setPing(data.data);
          setLoadingPing(false);
          break;
        default:
          setSendSocket(false);
          break;
      }
      setSendSocket(false);
    },
  });

  const updateDevice = (data) => {
    let entity = 'device';
    let id = device._id;
    dispatch(monitor.update({ entity, id, jsonData: data }));
  };

  const deviceSystem = () => {
    serviceMessage.type = typesDef.DEVICE_SYSTEM;
    setMessage(serviceMessage);
    setSendSocket(true);
    setLoading(true);
    updateDevice({
      number_check: device.number_check + 1 || 1,
    });
  };

  const deviceProgram = () => {
    serviceMessage.type = typesDef.DEVICE_PROGRAM;
    setMessage(serviceMessage);
    setSendSocket(true);
    setLoading(true);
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

  useEffect(() => {
    if (readyState === ReadyState.OPEN) {
      sendJsonMessage(message);
    }
  }, [message, sendSocket]);

  return (
    <div>
      <div className="body">
        <Card
          title={`${translate('ip_address')} : ${loading ? translate('loading') : url}`}
          loading={loading}
          extra={
            <Action
              shutDown={shutDownDevice}
              restart={restartDevice}
              deviceSystem={deviceSystem}
              deviceProgram={deviceProgram}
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
