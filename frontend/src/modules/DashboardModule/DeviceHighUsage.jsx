import { useMemo, useState } from 'react';
import { Button, Modal, Progress, Space, Table } from 'antd';
import { ArrowRightOutlined, FileExcelOutlined } from '@ant-design/icons';
import { useDispatch } from 'react-redux';
import { useNavigate } from 'react-router-dom';
import { Excel } from 'antd-table-saveas-excel';

import useLanguage from '@/locale/useLanguage';
import { monitor } from '@/redux/monitor/actions';
import { DataState, Panel, StatusBadge } from '@/components/Monitor';
import { formatPercent, formatRelative } from '@/utils/format';

const PREVIEW_ROWS = 6;

// Levels used by this widget since it was introduced (the endpoint lists ≥ 60%).
const usageLevel = (cpu, ram) => {
  const max = Math.max(cpu ?? 0, ram ?? 0);
  if (max >= 80) return { key: 'critical', tone: 'danger' };
  return { key: 'warning', tone: 'warning' };
};

const UsageBar = ({ value }) =>
  value === null || value === undefined ? (
    <span className="md-empty-value">—</span>
  ) : (
    <Space size={6}>
      <Progress
        percent={Math.round(value)}
        size="small"
        showInfo={false}
        status={value >= 80 ? 'exception' : 'normal'}
        style={{ width: 72, margin: 0 }}
      />
      <span className="md-num">{formatPercent(value)}</span>
    </Space>
  );

export default function DeviceHighUsage({ source }) {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const translate = useLanguage();
  const [isModalOpen, setIsModalOpen] = useState(false);
  const { data, loading, error, reload } = source;

  const rows = useMemo(
    () =>
      [...(Array.isArray(data) ? data : [])].sort(
        (a, b) => Math.max(b.cpu ?? 0, b.ram ?? 0) - Math.max(a.cpu ?? 0, a.ram ?? 0)
      ),
    [data]
  );

  const handleMonitor = (record) => {
    dispatch(monitor.currentItem({ data: record }));
    navigate(`/device/monitor/${record._id}`);
  };

  const columns = [
    {
      title: translate('hostname'),
      dataIndex: 'hostname',
      ellipsis: true,
      render: (text, record) => (
        <div className="md-cell-stack">
          <span>{text || '—'}</span>
          <span className="md-faint md-mono">{record.ip4 || '—'}</span>
        </div>
      ),
    },
    {
      title: translate('CPU_usage'),
      dataIndex: 'cpu',
      width: 130,
      sorter: (a, b) => (a.cpu ?? -1) - (b.cpu ?? -1),
      render: (value) => <UsageBar value={value} />,
    },
    {
      title: translate('ram_usage'),
      dataIndex: 'ram',
      width: 130,
      sorter: (a, b) => (a.ram ?? -1) - (b.ram ?? -1),
      render: (value) => <UsageBar value={value} />,
    },
    {
      title: translate('status'),
      key: 'level',
      width: 100,
      render: (_, record) => {
        const level = usageLevel(record.cpu, record.ram);
        return <StatusBadge tone={level.tone}>{translate(level.key)}</StatusBadge>;
      },
    },
    {
      title: translate('reported'),
      dataIndex: 'lastSeen',
      width: 100,
      render: (value) => <span className="md-faint">{formatRelative(value)}</span>,
    },
    {
      key: 'action',
      width: 44,
      render: (_, record) => (
        <Button
          type="text"
          size="small"
          icon={<ArrowRightOutlined />}
          aria-label={translate('monitor')}
          onClick={() => handleMonitor(record)}
        />
      ),
    },
  ];

  const handleExportExcel = () => {
    new Excel()
      .addSheet('device-high-usage')
      .addColumns([
        { title: translate('hostname'), dataIndex: 'hostname' },
        { title: translate('ip4'), dataIndex: 'ip4' },
        { title: `${translate('CPU_usage')} (%)`, dataIndex: 'cpu' },
        { title: `${translate('ram_usage')} (%)`, dataIndex: 'ram' },
      ])
      .addDataSource(rows)
      .saveAs('device-high-usage.xlsx');
  };

  return (
    <Panel
      title={`${translate('high_resource_usage')}${rows.length ? ` (${rows.length})` : ''}`}
      hint={translate('high_usage_hint')}
      extra={
        <Space size={4}>
          <Button size="small" icon={<FileExcelOutlined />} onClick={handleExportExcel} disabled={!rows.length}>
            {translate('export_excel')}
          </Button>
          {rows.length > PREVIEW_ROWS && (
            <Button size="small" onClick={() => setIsModalOpen(true)}>
              {translate('view_all')}
            </Button>
          )}
        </Space>
      }
      flush
    >
      <DataState
        loading={loading && !data}
        error={error}
        onRetry={reload}
        empty={!rows.length}
        emptyText={translate('no_high_usage_devices')}
      >
        <Table
          className="md-table"
          rowKey="_id"
          columns={columns}
          dataSource={rows.slice(0, PREVIEW_ROWS)}
          size="small"
          pagination={false}
        />
      </DataState>

      <Modal
        title={translate('high_resource_usage_details')}
        open={isModalOpen}
        onCancel={() => setIsModalOpen(false)}
        footer={null}
        width={960}
      >
        <Table
          className="md-table"
          rowKey="_id"
          columns={columns}
          dataSource={rows}
          size="small"
          pagination={{ pageSize: 20, showSizeChanger: true }}
        />
      </Modal>
    </Panel>
  );
}
