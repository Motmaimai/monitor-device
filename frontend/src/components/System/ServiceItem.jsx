import { useMemo, useState } from 'react';
import useLanguage from '@/locale/useLanguage';
import { ProTable } from '@ant-design/pro-components';
import { Tag } from 'antd';
import { EmptyState } from './kit';

// Windows services. Large collection → a searchable, filterable table.
export default function ServiceItem({ siData }) {
  const translate = useLanguage();
  const [search, setSearch] = useState('');
  const services = useMemo(() => (Array.isArray(siData?.services) ? siData.services : []), [siData]);

  const dataSource = useMemo(() => {
    const q = search.trim().toLowerCase();
    return q ? services.filter((s) => (s?.name || '').toLowerCase().includes(q)) : services;
  }, [services, search]);

  if (!services.length) return <EmptyState text={translate('no_data_collected')} />;

  const columns = [
    {
      title: translate('service_name') || 'Service Name',
      dataIndex: 'name',
      key: 'name',
      sorter: (a, b) => (a.name || '').localeCompare(b.name || ''),
      render: (value) => value || '—',
    },
    {
      title: translate('running') || 'Running',
      dataIndex: 'running',
      key: 'running',
      width: 110,
      filters: [
        { text: translate('running') || 'Running', value: true },
        { text: 'Stopped', value: false },
      ],
      onFilter: (value, record) => record.running === value,
      render: (running) => <Tag color={running ? 'green' : 'default'}>{running ? 'Running' : 'Stopped'}</Tag>,
    },
    {
      title: translate('start_mode') || 'Start Mode',
      dataIndex: 'startmode',
      key: 'startmode',
      width: 120,
      filters: [
        { text: 'Auto', value: 'Auto' },
        { text: 'Manual', value: 'Manual' },
        { text: 'Disabled', value: 'Disabled' },
      ],
      onFilter: (value, record) => record.startmode === value,
      render: (startmode) => <Tag>{startmode || '—'}</Tag>,
    },
    {
      title: translate('pids') || 'PIDs',
      dataIndex: 'pids',
      key: 'pids',
      render: (pids) => (Array.isArray(pids) ? pids.join(', ') || '—' : pids || '—'),
    },
  ];

  return (
    <ProTable
      className="md-table"
      toolbar={{ search: { onSearch: setSearch, placeholder: translate('search_service') || 'Search service name...' } }}
      size="small"
      columns={columns}
      rowKey={(item, index) => item.name || index}
      dataSource={dataSource}
      search={false}
      pagination={{ pageSize: 15, showSizeChanger: true }}
      options={false}
    />
  );
}
