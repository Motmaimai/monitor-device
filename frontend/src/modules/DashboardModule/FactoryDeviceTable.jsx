import { useMemo } from 'react';
import { Button, Table } from 'antd';
import { FileExcelOutlined } from '@ant-design/icons';
import { useNavigate } from 'react-router-dom';
import { Excel } from 'antd-table-saveas-excel';

import useLanguage from '@/locale/useLanguage';
import { DataState, Panel } from '@/components/Monitor';

/**
 * Devices per factory and part (device/summary-report). That report only contains devices that
 * have both a factory and a part, so `unassigned` (from summary-overview) is shown separately to
 * make the totals add up to the fleet size.
 */
export default function FactoryDeviceTable({ source, unassigned }) {
  const translate = useLanguage();
  const navigate = useNavigate();
  const { data, loading, error, reload } = source;
  const factories = useMemo(() => (Array.isArray(data) ? data : []), [data]);
  const assigned = factories.reduce((sum, f) => sum + (f.count || 0), 0);

  const openDevices = (params) => navigate(`/device?${new URLSearchParams(params).toString()}`);

  const countColumn = {
    title: translate('devices'),
    dataIndex: 'count',
    width: 120,
    align: 'right',
    render: (value) => <span className="md-num">{value ?? 0}</span>,
  };

  const columns = [
    {
      title: translate('factory'),
      dataIndex: 'factory',
      render: (name, record) => (
        <Button type="link" size="small" style={{ padding: 0 }} onClick={() => openDevices({ factory: record.id })}>
          {name || '—'}
        </Button>
      ),
    },
    {
      title: translate('parts'),
      key: 'parts',
      width: 100,
      align: 'right',
      render: (_, record) => <span className="md-num">{record.child?.length || 0}</span>,
    },
    { ...countColumn, sorter: (a, b) => (a.count || 0) - (b.count || 0) },
  ];

  const childColumns = [
    {
      title: translate('part'),
      dataIndex: 'part',
      render: (name, record) => (
        <Button
          type="link"
          size="small"
          style={{ padding: 0 }}
          onClick={() => openDevices({ factory: record.factoryId, part: record.id })}
        >
          {name || '—'}
        </Button>
      ),
    },
    { ...countColumn, sorter: (a, b) => (a.count || 0) - (b.count || 0) },
  ];

  const handleExportExcel = () => {
    const flat = factories.flatMap((factory) =>
      (factory.child || []).map((part) => ({ factory: factory.factory, part: part.part, count: part.count }))
    );
    new Excel()
      .addSheet('Report')
      .addColumns([
        { title: translate('factory'), dataIndex: 'factory' },
        { title: translate('part'), dataIndex: 'part' },
        { title: translate('count'), dataIndex: 'count' },
      ])
      .addDataSource(flat)
      .saveAs('report_device_factory.xlsx');
  };

  return (
    <Panel
      title={translate('devices_by_factory_and_part')}
      hint={
        unassigned
          ? `${translate('assigned')} ${assigned} · ${translate('unassigned_devices')} ${unassigned}`
          : `${translate('assigned')} ${assigned}`
      }
      extra={
        <Button size="small" icon={<FileExcelOutlined />} onClick={handleExportExcel} disabled={!factories.length}>
          {translate('export_excel')}
        </Button>
      }
      flush
    >
      <DataState loading={loading && !data} error={error} onRetry={reload} empty={!factories.length}>
        <Table
          className="md-table"
          columns={columns}
          dataSource={factories}
          rowKey={(record) => String(record.id)}
          pagination={false}
          size="small"
          expandable={{
            expandedRowRender: (record) => (
              <Table
                className="md-table"
                columns={childColumns}
                dataSource={(record.child || []).map((c) => ({ ...c, factoryId: record.id }))}
                pagination={false}
                rowKey={(item) => String(item.id)}
                size="small"
              />
            ),
          }}
          summary={() => (
            <Table.Summary.Row>
              <Table.Summary.Cell index={0} />
              <Table.Summary.Cell index={1}>
                <strong>{translate('total')}</strong>
              </Table.Summary.Cell>
              <Table.Summary.Cell index={2} />
              <Table.Summary.Cell index={3} align="right">
                <strong className="md-num">{assigned}</strong>
              </Table.Summary.Cell>
            </Table.Summary.Row>
          )}
        />
      </DataState>
    </Panel>
  );
}
