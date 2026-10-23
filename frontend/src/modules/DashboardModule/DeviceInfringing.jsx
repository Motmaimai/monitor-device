import { useState } from 'react';
import { Button, Modal, Space, Table, Tag } from 'antd';
import { ArrowRightOutlined, FileExcelOutlined } from '@ant-design/icons';
import { useDispatch } from 'react-redux';
import { useNavigate } from 'react-router-dom';
import { Excel } from 'antd-table-saveas-excel';

import useLanguage from '@/locale/useLanguage';
import { monitor } from '@/redux/monitor/actions';
import { DataState, Panel } from '@/components/Monitor';

const PREVIEW_ROWS = 8;

export default function DeviceInfringing({ source }) {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const translate = useLanguage();
  const [isModalOpen, setIsModalOpen] = useState(false);
  const { data, loading, error, reload } = source;
  const rows = Array.isArray(data) ? data : [];

  const handleMonitor = (record) => {
    dispatch(monitor.currentItem({ data: record }));
    navigate(`/device/monitor/${record.deviceId}`);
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
      title: translate('username'),
      dataIndex: 'username',
      ellipsis: true,
      render: (text) => text || '—',
    },
    {
      title: `${translate('factory')} / ${translate('part')}`,
      key: 'location',
      ellipsis: true,
      render: (_, record) => `${record.factory || '—'} / ${record.part || '—'}`,
    },
    {
      title: translate('infringing_software'),
      dataIndex: 'infringingSoftware',
      render: (list) => {
        if (!list?.length) return '—';
        const preview = list.slice(0, 3);
        const remaining = list.length - preview.length;
        return (
          <Space size={[4, 4]} wrap>
            {preview.map((s, idx) => (
              <Tag key={idx} color="error" title={s.note} style={{ marginInlineEnd: 0 }}>
                {s.identify}
                {s.levelViolation ? ` · ${translate(s.levelViolation)}` : ''}
              </Tag>
            ))}
            {remaining > 0 && <Tag style={{ marginInlineEnd: 0 }}>+{remaining}</Tag>}
          </Space>
        );
      },
    },
    {
      title: translate('software_count'),
      dataIndex: 'infringingSoftware',
      key: 'count',
      width: 90,
      align: 'right',
      sorter: (a, b) => (a.infringingSoftware?.length || 0) - (b.infringingSoftware?.length || 0),
      render: (list) => <span className="md-num">{list?.length || 0}</span>,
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
      .addSheet('device-infringing')
      .addColumns([
        { title: translate('hostname'), dataIndex: 'hostname' },
        { title: translate('username'), dataIndex: 'username' },
        { title: translate('factory'), dataIndex: 'factory' },
        { title: translate('part'), dataIndex: 'part' },
        { title: translate('ip4'), dataIndex: 'ip4' },
        {
          title: translate('infringing_software'),
          dataIndex: 'infringingSoftware',
          render: (list) =>
            (list || []).map((s) => `${s.identify} (${s.levelViolation || 'none'})`).join(', '),
        },
        {
          title: translate('software_count'),
          dataIndex: 'infringingSoftware',
          render: (list) => list?.length || 0,
        },
      ])
      .addDataSource(rows)
      .saveAs('device-infringing.xlsx');
  };

  return (
    <Panel
      title={`${translate('infringing_software_details')}${rows.length ? ` (${rows.length})` : ''}`}
      hint={translate('infringing_live_hint')}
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
        emptyText={translate('no_infringing_devices')}
      >
        <Table
          className="md-table"
          rowKey="deviceId"
          columns={columns}
          dataSource={rows.slice(0, PREVIEW_ROWS)}
          pagination={false}
          size="small"
          scroll={{ x: 760 }}
        />
      </DataState>

      <Modal
        title={translate('infringing_software_details')}
        open={isModalOpen}
        onCancel={() => setIsModalOpen(false)}
        footer={null}
        width={1100}
      >
        <Table
          className="md-table"
          rowKey="deviceId"
          columns={columns}
          dataSource={rows}
          pagination={{ pageSize: 20, showSizeChanger: true }}
          size="small"
          scroll={{ x: 760 }}
        />
      </Modal>
    </Panel>
  );
}
