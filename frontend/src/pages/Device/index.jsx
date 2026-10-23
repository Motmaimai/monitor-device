import { Tag, Tooltip } from 'antd';

import DeviceDataTableModule from '@/modules/DeviceModule/DeviceDataTableModule';
import useLanguage from '@/locale/useLanguage';
import { HistoryOutlined, MenuFoldOutlined, SwapOutlined } from '@ant-design/icons';
import DeviceSearchForm from '@/modules/DeviceModule/Forms/DeviceSearchForm';
import DeviceRightElement from '@/modules/DeviceModule/RightElement/DeviceRightElement';
import { DeviceStatus } from '@/components/Monitor';
import { formatBytes, formatDateTime, primaryInterface, sumBy, EMPTY } from '@/utils/format';

const Stack = ({ primary, secondary, mono = false }) => (
  <div className="md-cell-stack">
    <span className={mono ? 'md-mono' : undefined}>{primary || EMPTY}</span>
    {secondary !== undefined && (
      <span className={`md-faint${mono ? ' md-mono' : ''}`}>{secondary || EMPTY}</span>
    )}
  </div>
);

const totalSize = (layout) => (Array.isArray(layout) && layout.length ? sumBy(layout, 'size') : null);

const distinctTypes = (layout) =>
  Array.isArray(layout)
    ? [...new Set(layout.map((x) => x?.type).filter((t) => t && t !== 'Unknown'))].join(', ')
    : '';

// The device's current OS/hardware ids differ from the ones recorded before the last change.
const changedSincePrevious = (record) =>
  Boolean(record.latestInfo) &&
  (record.uuid?.os !== record.latestInfo?.uuid?.os ||
    record.uuid?.hardware !== record.latestInfo?.uuid?.hardware);

export default function Device() {
  const translate = useLanguage();

  const searchConfig = {
    displayLabels: ['ip4'],
    searchFields: 'ip4',
  };

  const entityDisplayLabels = ['ip4'];

  // sortKey → device/list sortBy (server-side sorting over the whole result, not just the page).
  const dataTableColumns = [
    {
      title: translate('status'),
      key: 'status',
      sortKey: 'lastSeen',
      fixed: 'left',
      width: 110,
      render: (_, record) => <DeviceStatus isOnline={record.isOnline} lastSeen={record.lastSeen} />,
    },
    {
      title: translate('device'),
      key: 'device',
      sortKey: 'hostname',
      fixed: 'left',
      render: (_, record) => (
        <Stack primary={<strong>{record.osInfo?.hostname || EMPTY}</strong>} secondary={record.info?.username} />
      ),
    },
    {
      title: `${translate('factory')} / ${translate('part')}`,
      key: 'location',
      render: (_, record) => <Stack primary={record.info?.factory?.name} secondary={record.info?.part?.name} />,
    },
    {
      title: `${translate('ip4')} / ${translate('mac')}`,
      key: 'network',
      render: (_, record) => {
        const net = primaryInterface(record.networkInterfaces);
        const mac = net?.mac || record.primaryMac;
        return <Stack mono primary={net?.ip4} secondary={mac ? mac.toUpperCase() : ''} />;
      },
    },
    {
      title: translate('windows'),
      key: 'os',
      render: (_, record) => (
        <Stack
          primary={record.osInfo?.distro}
          secondary={[record.osInfo?.release, record.osInfo?.build && `build ${record.osInfo.build}`]
            .filter(Boolean)
            .join(' · ')}
        />
      ),
    },
    {
      title: translate('cpu'),
      key: 'cpu',
      render: (_, record) => (
        <Tooltip title={record.cpu?.brand}>
          <div style={{ maxWidth: 220, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            {record.cpu?.brand || EMPTY}
          </div>
        </Tooltip>
      ),
    },
    {
      title: translate('memory'),
      key: 'memory',
      align: 'right',
      render: (_, record) => (
        <Stack
          primary={<span className="md-num">{formatBytes(totalSize(record.memLayout) ?? record.mem?.total)}</span>}
          secondary={distinctTypes(record.memLayout)}
        />
      ),
    },
    {
      title: translate('disk'),
      key: 'disk',
      align: 'right',
      render: (_, record) => (
        <Stack
          primary={<span className="md-num">{formatBytes(totalSize(record.diskLayout))}</span>}
          secondary={distinctTypes(record.diskLayout)}
        />
      ),
    },
    {
      title: translate('version'),
      key: 'version',
      sortKey: 'version',
      render: (_, record) => <span className="md-mono">{record.info?.version || EMPTY}</span>,
    },
    {
      title: translate('flags'),
      key: 'flags',
      render: (_, record) => {
        const tags = [];
        if (record.softwareInfringement) {
          tags.push(
            <Tag key="violation" color="error">
              {translate('violation')}
            </Tag>
          );
        }
        if (changedSincePrevious(record)) {
          tags.push(
            <Tag key="changed" color="processing">
              {translate('change_window')}
            </Tag>
          );
        }
        return tags.length ? <div className="md-tag-row">{tags}</div> : <span className="md-faint">{EMPTY}</span>;
      },
    },
    {
      title: translate('created'),
      key: 'created',
      sortKey: 'created',
      render: (_, record) => <span className="md-faint md-num">{formatDateTime(record.created)}</span>,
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
