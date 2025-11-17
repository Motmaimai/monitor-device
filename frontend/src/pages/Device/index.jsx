import { Tag } from 'antd';

import DeviceDataTableModule from '@/modules/DeviceModule/DeviceDataTableModule';
import useLanguage from '@/locale/useLanguage';
import { useEffect, useState } from 'react';
import { request } from '@/request';
import { generate as uniqueId } from 'shortid';
import {
  ApiOutlined,
  CheckCircleOutlined,
  CloseCircleOutlined,
  DisconnectOutlined,
  ExclamationCircleOutlined,
  HistoryOutlined,
  SwapOutlined,
} from '@ant-design/icons';
import { formatDatetime, formatGB } from '@/utils/helpers';
import { useMonitorContext } from '@/context/monitor';

export default function Device() {
  const translate = useLanguage();

  const searchConfig = {
    displayLabels: ['ip4'],
    searchFields: 'ip4',
  };
  const entityDisplayLabels = ['ip4'];
  const dataTableColumns = [
    {
      title: translate('information'),
      children: [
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
          title: translate('version'),
          dataIndex: ['info', 'version'],
        },
      ],
    },
    {
      title: translate('hardware'),
      children: [
        {
          title: translate('type'),
          dataIndex: ['chassis', 'type'],
        },
        {
          title: translate('hostname'),
          dataIndex: ['osInfo', 'hostname'],
        },
        {
          title: translate('ip4'),
          dataIndex: 'networkInterfaces',
          render: (data) => {
            // eslint-disable-next-line no-unused-vars
            if (data && data.length > 0) {
              const network = data.find((x) => {
                return x.default;
              });
              return network?.ip4;
            } else {
              return null;
            }
          },
        },
        {
          title: translate('mac'),
          dataIndex: 'networkInterfaces',
          render: (data) => {
            // eslint-disable-next-line no-unused-vars
            if (data && data.length > 0) {
              const network = data.find((x) => {
                return x.default;
              });
              return network?.mac?.toUpperCase();
            } else {
              return null;
            }
          },
        },
        {
          title: translate('disk'),
          children: [
            {
              title: `${translate('size')} (GB)`,
              dataIndex: 'diskLayout',
              render: (data) => {
                if (Array.isArray(data)) {
                  let html = '';
                  data.forEach((element) => {
                    html += `${formatGB(element.size)} \n`;
                  });
                  return html;
                }
                return null;
              },
            },
            {
              title: translate('type'),
              dataIndex: 'diskLayout',
              render: (data) => {
                if (Array.isArray(data)) {
                  let html = [];
                  data.forEach((element) => {
                    html += `${element.type} \n`;
                  });
                  return html;
                }
                return null;
              },
            },
          ],
        },
        {
          title: translate('memory'),
          children: [
            {
              title: `${translate('size')} (GB)`,
              dataIndex: 'memLayout',
              render: (data) => {
                if (Array.isArray(data)) {
                  let html = [];
                  data.forEach((element) => {
                    html += `${formatGB(element.size)} \n`;
                  });
                  return html;
                }
                return null;
              },
            },
            {
              title: translate('type'),
              dataIndex: 'memLayout',
              render: (data) => {
                if (Array.isArray(data)) {
                  let html = [];
                  data.forEach((element) => {
                    html += `${element.type} \n`;
                  });
                  return html;
                }
                return null;
              },
            },
          ],
        },
        {
          title: translate('cpu'),
          dataIndex: ['cpu', 'brand'],
        },
        {
          title: translate('gateway'),
          dataIndex: 'networkGatewayDefault',
        },
        {
          title: translate('interface'),
          dataIndex: 'networkInterfaceDefault',
        },
      ],
    },
    {
      title: translate('software'),
      children: [
        {
          title: translate('app_name'),
          dataIndex: 'software',
        },
      ],
      hideInTable: true,
    },
    {
      title: translate('windows'),
      align: 'center',
      dataIndex: ['osInfo', 'distro'],
    },
    {
      title: translate('online'),
      align: 'center',
      dataIndex: 'isOnline',
      key: 'hide',
      render: (text) => {
        return text == true ? (
          <Tag color="green">
            <ApiOutlined />
          </Tag>
        ) : (
          <Tag color="red">
            <DisconnectOutlined />
          </Tag>
        );
      },
    },
    {
      title: translate('violate'),
      align: 'center',
      dataIndex: 'softwareInfringement',
      key: 'hide',
      render: (text) => {
        return text == false ? (
          <Tag color="green">
            <CheckCircleOutlined />
          </Tag>
        ) : (
          <Tag color="red">
            <CloseCircleOutlined />
          </Tag>
        );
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
    // {
    //   title: translate('status'),
    //   key: 'hide',
    //   align: 'center',
    //   render: (_, record) => {
    //     return <PingDevice key={uniqueId()} config={config} id={record._id} />;
    //   },
    // },
    // {
    //   title: translate('change'),
    //   key: 'hide',
    //   align: 'center',
    //   render: (_, record) => {
    //     return <CheckChange key={uniqueId()} config={config} id={record._id} />;
    //   },
    // },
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
      label: translate('device_change'),
      key: 'device_change',
      icon: <SwapOutlined />,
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
  const translate = useLanguage();

  const [pingServer, setPingServer] = useState(null);

  const dispatcher = () => {
    let url = `${config.entity}/check-online/${id}`;
    request.get({ entity: url }).then((response) => {
      if (response.result?.active) {
        setPingServer(
          <Tag color="green">
            <CheckCircleOutlined />
          </Tag>
        );
      } else {
        setPingServer(
          <Tag color="red">
            <ExclamationCircleOutlined />
          </Tag>
        );
      }
    });
  };

  useEffect(() => {
    dispatcher();
  }, [id]);

  return <div>{pingServer}</div>;
}

export function CheckChange({ id }) {
  const translate = useLanguage();
  const { monitorContextAction } = useMonitorContext();
  const { modalChangeInfo } = monitorContextAction;
  const [change, setChange] = useState(null);

  const showModal = () => {
    modalChangeInfo.open(id);
  };

  const dispatcher = () => {
    let url = `device-history/check-change/${id}`;
    request.get({ entity: url }).then((response) => {
      const result = response.result;
      if (result) {
        setChange(
          <Tag color="green">
            <CheckCircleOutlined />
          </Tag>
        );
      } else {
        setChange(
          <Tag
            style={{
              cursor: 'pointer',
            }}
            color="red"
            onClick={showModal}
          >
            <ExclamationCircleOutlined />
          </Tag>
        );
      }
    });
  };

  useEffect(() => {
    dispatcher();
  }, [id]);

  return <div>{change}</div>;
}
