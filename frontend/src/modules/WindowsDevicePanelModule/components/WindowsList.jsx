import { Button, Space, Tag, Tooltip } from 'antd';
import { FileExcelOutlined, WarningOutlined } from '@ant-design/icons';
import { Excel } from 'antd-table-saveas-excel';
import { generate as uniqueId } from 'shortid';

import useLanguage from '@/locale/useLanguage';
import { EMPTY } from '@/utils/format';

import InventoryView from '@/modules/InventoryModule/InventoryView';
import { DeviceLine } from '@/modules/InventoryModule/deviceRow';
import { deviceSearchText } from '@/modules/InventoryModule/helpers';

export default function WindowsList() {
  const translate = useLanguage();

  // Honesty rule: the only affirmative fact the backend gives is diagnostic.isSuspicious.
  // We never render "Genuine": absence of a suspicious flag is NOT proof of genuineness,
  // and edition/build strings are not evidence of activation legality.
  const deviceExtra = (item) => {
    const parts = [];
    if (item?.last5Key) {
      parts.push(
        <span key="key" className="md-faint">
          · {translate('product_key')}: {item.last5Key}
        </span>
      );
    }
    if (item?.diagnostic?.isSuspicious) {
      parts.push(
        <Tooltip key="diag" title={item.diagnostic.reason || ''}>
          <Tag color="volcano" icon={<WarningOutlined />}>
            {translate('suspicious')}
          </Tag>
        </Tooltip>
      );
    }
    return parts.length ? <Space size={6}>{parts}</Space> : null;
  };

  const columns = [
    {
      title: translate('windowName'),
      dataIndex: 'windowName',
      render: (v) => v || <span className="md-empty-value">{EMPTY}</span>,
    },
    {
      title: translate('version'),
      dataIndex: 'version',
      width: 180,
      render: (v) => v || <span className="md-empty-value">{EMPTY}</span>,
    },
    {
      title: translate('count'),
      dataIndex: 'count',
      width: 100,
      sorter: (a, b) => (a.count || 0) - (b.count || 0),
      defaultSortOrder: 'descend',
    },
  ];

  const config = {
    entity: 'device/windows-device',
    titleKey: 'windows_device',
    subtitleKey: 'windows_inventory_hint',
    keyword: {
      param: 'name',
      labelKey: 'windowName',
      match: (r, needle) => (r.windowName || '').toLowerCase().includes(needle),
    },
    columns,
    groupLabel: (r) => r.windowName || translate('windows_device'),
    deviceSearchText,
    renderDevice: (item) => <DeviceLine item={item} extra={deviceExtra(item)} />,
    summaryTiles: (rows, totals) => {
      const suspicious = rows.reduce(
        (s, r) => s + (r.devices || []).filter((d) => d?.diagnostic?.isSuspicious).length,
        0
      );
      return [
        { key: 'editions', labelKey: 'windows_device', value: totals.groups },
        {
          key: 'installs',
          labelKey: 'number_of_installations_on_device',
          value: totals.installs,
          tone: 'info',
        },
        {
          key: 'suspicious',
          labelKey: 'suspicious',
          value: suspicious,
          tone: suspicious ? 'warning' : 'neutral',
        },
      ];
    },
    exportActions: (rows) => [
      <Button
        key={uniqueId()}
        icon={<FileExcelOutlined />}
        onClick={() => {
          const excel = new Excel();
          const data = (rows || []).map((x) => ({
            ...x,
            devices: (x.devices || [])
              .map(
                (d) =>
                  `${d.hostname} - ${d.ip4} : ${d.last5Key || ''} - ${d.factory} - ${d.part}` +
                  (d?.diagnostic?.isSuspicious ? ` [${translate('suspicious')}]` : '')
              )
              .join('\n'),
          }));
          excel
            .addSheet('windows')
            .addColumns([
              { title: translate('windowName'), dataIndex: 'windowName' },
              { title: translate('version'), dataIndex: 'version' },
              { title: translate('count'), dataIndex: 'count' },
              { title: translate('devices'), dataIndex: 'devices' },
            ])
            .addDataSource(data, { str2Percent: true })
            .saveAs('windows.xlsx');
        }}
      >
        {translate('export_excel')}
      </Button>,
    ],
  };

  return <InventoryView config={config} />;
}
