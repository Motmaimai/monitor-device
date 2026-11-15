import { Button, Image, Tag } from 'antd';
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

import defaultIcon from '@/style/images/softwareIcons/default.png';
import itteamtrackingtool from '@/style/icons/111111.png';
import microsoftWord from '@/style/icons/117563.png';
import microsoftExcel from '@/style/icons/117561.png';
import microsoftPowerPoint from '@/style/icons/117567.png';
import microsoftOutlook from '@/style/icons/117562.png';
import microsoftOneNote from '@/style/icons/117560.png';
import microsoftAccess from '@/style/icons/117569.png';
import microsoftTeams from '@/style/icons/117564.png';

const iconSoftware = [
  { appName: 'itteamtrackingtool', icon: itteamtrackingtool },
  { appName: 'Microsoft Word', icon: microsoftWord },
  { appName: 'Microsoft Excel', icon: microsoftExcel },
  { appName: 'Microsoft PowerPoint', icon: microsoftPowerPoint },
  { appName: 'Microsoft Outlook', icon: microsoftOutlook },
  { appName: 'Microsoft OneNote', icon: microsoftOneNote },
  { appName: 'Microsoft Access', icon: microsoftAccess },
  { appName: 'Microsoft Teams', icon: microsoftTeams },
];

// Violation levels are rule-based facts produced by the backend (softwareCheck),
// not inferred from the product name. Null means "no rule matched", shown as unknown.
const LEVEL_COLOR = {
  low_rick: 'green',
  medium_rick: 'volcano',
  high_rick: 'red',
  critical: 'orange',
  undefined_rick: '#808080',
};

export default function SoftwareList() {
  const translate = useLanguage();

  const violationTag = (check) => {
    if (!check || !check.levelViolation || check.levelViolation === 'none') {
      return <span className="md-empty-value">{EMPTY}</span>;
    }
    return (
      <Tag key={check.softwareCheckId} color={LEVEL_COLOR[check.levelViolation] || ''}>
        {translate(check.levelViolation)}
      </Tag>
    );
  };

  const columns = [
    {
      title: translate('icon'),
      dataIndex: 'icon',
      width: 48,
      render: (_, record) => {
        const icon = iconSoftware.find((x) =>
          (record.name || '').includes(x.appName.toLocaleLowerCase())
        )?.icon;
        return <Image preview={false} width={32} src={icon || defaultIcon} />;
      },
    },
    {
      title: translate('name'),
      dataIndex: 'name',
      sorter: (a, b) => (a.name || '').localeCompare(b.name || ''),
      render: (v) => v || <span className="md-empty-value">{EMPTY}</span>,
    },
    { title: translate('publisher'), dataIndex: 'publisher', ellipsis: true },
    { title: translate('raw_name'), dataIndex: 'rawName', ellipsis: true },
    { title: translate('version'), dataIndex: 'version', width: 140 },
    {
      title: translate('count'),
      dataIndex: 'count',
      width: 90,
      sorter: (a, b) => (a.count || 0) - (b.count || 0),
      defaultSortOrder: 'descend',
    },
    {
      title: translate('level_of_violation'),
      dataIndex: 'softwareCheck',
      width: 130,
      render: (check) => violationTag(check),
    },
  ];

  const config = {
    entity: 'device/software-device',
    titleKey: 'software-device',
    subtitleKey: 'software_inventory_hint',
    keyword: {
      param: 'name',
      labelKey: 'app_name',
      match: (r, needle) => (r.name || '').toLowerCase().includes(needle),
    },
    columns,
    rowKey: 'key',
    groupLabel: (r) => r.name || r.rawName || translate('software-device'),
    deviceSearchText,
    renderDevice: (item) => <DeviceLine item={item} />,
    summaryTiles: (rows, totals) => {
      const flagged = rows.filter(
        (r) => r.softwareCheck && r.softwareCheck.levelViolation && r.softwareCheck.levelViolation !== 'none'
      ).length;
      return [
        { key: 'apps', labelKey: 'sort_ware', value: totals.groups },
        { key: 'installs', labelKey: 'number_of_installations_on_device', value: totals.installs, tone: 'info' },
        { key: 'flagged', labelKey: 'level_of_violation', value: flagged, tone: flagged ? 'warning' : 'neutral' },
      ];
    },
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
                  entity: 'device/software-device',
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
