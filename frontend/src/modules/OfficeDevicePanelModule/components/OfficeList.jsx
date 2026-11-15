import { Button } from 'antd';
import { FileExcelOutlined } from '@ant-design/icons';
import { Excel } from 'antd-table-saveas-excel';
import { generate as uniqueId } from 'shortid';

import useLanguage from '@/locale/useLanguage';
import { EMPTY } from '@/utils/format';

import InventoryView from '@/modules/InventoryModule/InventoryView';
import { DeviceLine } from '@/modules/InventoryModule/deviceRow';
import { deviceSearchText } from '@/modules/InventoryModule/helpers';

export default function OfficeList() {
  const translate = useLanguage();

  const columns = [
    {
      title: translate('productName'),
      dataIndex: 'productName',
      // Shown verbatim. We do NOT infer activation type (e.g. KMS) or license
      // legality from the product-name string — only real backend fields.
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

  const keyExtra = (item) =>
    item?.last5Key ? <span className="md-faint">· {translate('product_key')}: {item.last5Key}</span> : null;

  const config = {
    entity: 'device/office-device',
    titleKey: 'office_device',
    subtitleKey: 'office_inventory_hint',
    keyword: {
      param: 'name',
      labelKey: 'productName',
      match: (r, needle) => (r.productName || '').toLowerCase().includes(needle),
    },
    columns,
    groupLabel: (r) => r.productName || translate('office_device'),
    deviceSearchText,
    renderDevice: (item) => <DeviceLine item={item} extra={keyExtra(item)} />,
    summaryTiles: (rows, totals) => [
      { key: 'products', labelKey: 'office', value: totals.groups },
      {
        key: 'installs',
        labelKey: 'number_of_installations_on_device',
        value: totals.installs,
        tone: 'info',
      },
    ],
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
                  `${d.hostname} - ${d.ip4} : ${d.last5Key || ''} - ${d.factory} - ${d.part}`
              )
              .join('\n'),
          }));
          excel
            .addSheet('office')
            .addColumns([
              { title: translate('productName'), dataIndex: 'productName' },
              { title: translate('count'), dataIndex: 'count' },
              { title: translate('devices'), dataIndex: 'devices' },
            ])
            .addDataSource(data, { str2Percent: true })
            .saveAs('office.xlsx');
        }}
      >
        {translate('export_excel')}
      </Button>,
    ],
  };

  return <InventoryView config={config} />;
}
