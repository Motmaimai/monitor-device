import { Tag } from 'antd';

import DeviceDataTableModule from '@/modules/DeviceModule/DeviceDataTableModule';
import useLanguage from '@/locale/useLanguage';
import {
  ApiOutlined,
  CheckCircleOutlined,
  CloseCircleOutlined,
  DisconnectOutlined,
  HistoryOutlined,
  MenuFoldOutlined,
  SwapOutlined,
  WindowsOutlined,
} from '@ant-design/icons';
import { formatDatetime, formatGB, statusDevice } from '@/utils/helpers';
import DeviceSearchForm from '@/modules/DeviceModule/Forms/DeviceSearchForm';
import DeviceRightElement from '@/modules/DeviceModule/RightElement/DeviceRightElement';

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
              const network = data.filter((x) => {
                return !x.internal && x.ip4;
              });
              if (!network || network.length === 0) {
                return null;
              }
              let html = [];
              network.forEach((element) => {
                html.push(`${element?.ip4?.toString()?.toUpperCase()} \n`);
              });
              return html.toString();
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
                    html += `${formatGB(element?.size)} \n`;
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
                    html += `${element?.type} \n`;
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
      hideInTable: true,
      render: (text) => {
        return text ? translate('online') : translate('offline');
      },
    },
    {
      title: translate('latest_info'),
      align: 'center',
      dataIndex: 'latestInfo',
      type: 'hide',
      render: (_, record) => {
        if (!record.latestInfo) return '';
        return record.uuid?.os === record?.latestInfo?.uuid?.os &&
          record.uuid?.hardware === record?.latestInfo?.uuid?.hardware ? (
          <Tag color="green">
            <WindowsOutlined />
          </Tag>
        ) : (
          <Tag color="red">
            <WindowsOutlined />
          </Tag>
        );
      },
    },
    {
      title: translate('online'),
      align: 'center',
      dataIndex: 'isOnline',
      type: 'hide',
      render: (_, record) => {
        let onOff = statusDevice(record.isOnline, record.lastSeen);
        return onOff == true ? (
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
      type: 'hide',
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
      title: translate('lastSeen'),
      dataIndex: 'lastSeen',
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
      label: translate('device_change'),
      key: 'device_change',
      icon: <SwapOutlined />,
    },
    {
      label: translate('export_excel_by_part'),
      key: 'export_excel_by_part',
      icon: <MenuFoldOutlined />,
      role: 'admin',
    },
  ];

  const extra = [
    {
      label: translate('history'),
      key: 'history',
      icon: <HistoryOutlined />,
    },
  ];

  return (
    <DeviceDataTableModule
      config={config}
      extra={extra}
      headerAction={headerAction}
      searchForm={<DeviceSearchForm />}
      rightElement={<DeviceRightElement />}
    />
  );
}
