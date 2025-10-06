import { Tag } from 'antd';

import DeviceDataTableModule from '@/modules/DeviceModule/DeviceDataTableModule';
import useLanguage from '@/locale/useLanguage';
import { useEffect, useState } from 'react';
import { request } from '@/request';
import { generate as uniqueId } from 'shortid';
import { CheckSquareOutlined, HistoryOutlined } from '@ant-design/icons';
import { formatDatetime } from '@/utils/helpers';

export default function Device() {
  const translate = useLanguage();

  const searchConfig = {
    displayLabels: ['ip4'],
    searchFields: 'ip4',
  };
  const entityDisplayLabels = ['ip4'];
  const dataTableColumns = [
    {
      title: translate('ip4'),
      dataIndex: 'networkInterfaces',
      render: (data) => {
        // eslint-disable-next-line no-unused-vars
        const network = data.find((x) => {
          return x.default;
        });
        return network.ip4;
      },
    },
    {
      title: translate('username'),
      dataIndex: ['info', 'username'],
    },
    {
      title: translate('factory'),
      dataIndex: ['info', 'factory', 'name'],
    },
    {
      title: translate('part'),
      dataIndex: ['info', 'part', 'name'],
    },
    {
      title: translate('gateway'),
      dataIndex: 'networkGatewayDefault',
    },
    {
      title: translate('interface'),
      dataIndex: 'networkInterfaceDefault',
    },
    {
      title: translate('status'),
      key: 'hide',
      render: (_, record) => {
        return <PingDevice key={uniqueId()} config={config} id={record._id} />;
      },
    },
    {
      title: translate('created'),
      dataIndex: 'created',
      render: (text) => {
        return formatDatetime(text);
      },
    },
    {
      title: translate('updated'),
      dataIndex: 'updated',
      render: (text) => {
        return formatDatetime(text);
      },
    },
  ];

  const entity = 'device';
  const Labels = {
    PANEL_TITLE: translate('device'),
    DATATABLE_TITLE: translate('device_list'),
    ADD_NEW_ENTITY: translate('add_new_device'),
    ENTITY_NAME: translate('device'),
    CREATE_ENTITY: translate('save'),
    UPDATE_ENTITY: translate('update'),
  };

  const configPage = {
    entity,
    ...Labels,
  };

  const config = {
    ...configPage,
    dataTableColumns,
    searchConfig,
    entityDisplayLabels,
  };

  const headerAction = [
    {
      label: translate('check_license'),
      key: 'check_license',
      icon: <CheckSquareOutlined />,
    },
  ];

  const extra = [
    {
      label: translate('history'),
      key: 'history',
      icon: <HistoryOutlined />,
    },
  ];

  return <DeviceDataTableModule config={config} extra={extra} headerAction={headerAction} />;
}

export function PingDevice({ config, id }) {
  const [pingServer, setPingServer] = useState(null);

  const dispatcher = () => {
    let url = `${config.entity}/ping/${id}`;
    request.get({ entity: url }).then((response) => {
      if (response.result) {
        setPingServer(<Tag color="green">Is alive</Tag>);
      } else {
        setPingServer(<Tag color="red">Is dead</Tag>);
      }
    });
  };
  useEffect(() => {
    dispatcher();
  }, [id]);

  return <div>{pingServer}</div>;
}
