import { Button, Tag } from 'antd';
import { FileExcelOutlined, MenuFoldOutlined } from '@ant-design/icons';
import { generate as uniqueId } from 'shortid';

import useLanguage from '@/locale/useLanguage';
import { request } from '@/request';
import { exportViolationReport } from '@/utils/helpers';
import { forEachFactoryPart } from '@/utils/factoryParts';
import { EMPTY } from '@/utils/format';

import InventoryView from '@/modules/InventoryModule/InventoryView';
import { DeviceLine } from '@/modules/InventoryModule/deviceRow';
import { deviceSearchText } from '@/modules/InventoryModule/helpers';

const STATUS_COLOR = { running: 'green', stopped: 'volcano', paused: 'orange' };

export default function ServiceList() {
  const translate = useLanguage();

  // Status is shown only when the agent reported it; never fabricated.
  const statusTag = (status) =>
    status ? <Tag color={STATUS_COLOR[status.toLowerCase()] || 'default'}>{status}</Tag> : null;

  const columns = [
    {
      title: translate('service_name'),
      dataIndex: 'name',
      sorter: (a, b) => (a.name || '').localeCompare(b.name || ''),
      render: (v) => v || <span className="md-empty-value">{EMPTY}</span>,
    },
    { title: translate('raw_name'), dataIndex: 'rawName', ellipsis: true },
    {
      title: translate('count'),
      dataIndex: 'count',
      width: 100,
      sorter: (a, b) => (a.count || 0) - (b.count || 0),
      defaultSortOrder: 'descend',
    },
  ];

  const config = {
    entity: 'device/service-device',
    titleKey: 'service-device',
    subtitleKey: 'service_inventory_hint',
    keyword: {
      param: 'name',
      labelKey: 'service_name',
      match: (r, needle) =>
        (r.name || '').toLowerCase().includes(needle) || (r.rawName || '').toLowerCase().includes(needle),
    },
    columns,
    groupLabel: (r) => r.name || r.rawName || translate('service-device'),
    deviceSearchText,
    renderDevice: (item) => <DeviceLine item={item} extra={statusTag(item?.status)} />,
    summaryTiles: (rows, totals) => [
      { key: 'services', labelKey: 'total_services', value: totals.groups },
      {
        key: 'installs',
        labelKey: 'number_of_installations_on_device',
        value: totals.installs,
        tone: 'info',
      },
    ],
    exportActions: (rows, { authCurrent }) => {
      const actions = [
        <Button key={uniqueId()} onClick={() => exportViolationReport(rows)} icon={<FileExcelOutlined />}>
          {translate('export_excel')}
        </Button>,
      ];
      if (authCurrent?.role === 'admin') {
        actions.push(
          <Button
            key={uniqueId()}
            icon={<MenuFoldOutlined />}
            onClick={async () => {
              await forEachFactoryPart(async (factory, part) => {
                const res = await request.get({
                  entity: 'device/service-device',
                  options: { factory: factory.id, part: part.id },
                });
                const data = res?.result || [];
                if (data.length > 0) exportViolationReport(data, factory.name + '-' + part.name);
              });
            }}
          >
            {translate('export_excel_by_part')}
          </Button>
        );
      }
      return actions;
    },
  };

  return <InventoryView config={config} />;
}
