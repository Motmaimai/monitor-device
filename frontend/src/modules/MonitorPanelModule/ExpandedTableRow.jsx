import { useMemo, useState } from 'react';
import { Input, Spin, Table } from 'antd';
import { SearchOutlined } from '@ant-design/icons';

import useLanguage from '@/locale/useLanguage';

const text = (value) => (value ?? '').toString();

export default function ExpandedTableRow({ data, isLoading }) {
  const translate = useLanguage();
  const [query, setQuery] = useState('');

  // Filter the original rows each time, so clearing or editing the search restores matches.
  const rows = useMemo(() => {
    const list = Array.isArray(data) ? data : [];
    const q = query.trim().toLocaleLowerCase();
    return q ? list.filter((x) => text(x.DisplayName).toLocaleLowerCase().includes(q)) : list;
  }, [data, query]);

  if (isLoading) {
    return (
      <div className="md-state">
        <Spin />
      </div>
    );
  }

  if (!Array.isArray(data)) {
    return <div className="md-state">{translate('no_data_collected')}</div>;
  }

  const columns = [
    {
      title: translate('display_name'),
      dataIndex: 'DisplayName',
      key: 'DisplayName',
      sorter: (a, b) => text(a.DisplayName).localeCompare(text(b.DisplayName)),
      render: (value) => value || '—',
    },
    {
      title: translate('install_date'),
      dataIndex: 'InstallDate',
      key: 'InstallDate',
      width: 160,
      sorter: (a, b) => new Date(a.InstallDate || 0) - new Date(b.InstallDate || 0),
      render: (value) => value || '—',
    },
  ];

  return (
    <div style={{ padding: '8px 0' }}>
      <Input
        allowClear
        size="small"
        prefix={<SearchOutlined />}
        placeholder={translate('search')}
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        style={{ width: 260, marginBottom: 8 }}
      />
      <Table
        className="md-table"
        size="small"
        columns={columns}
        rowKey={(item, index) => item._id || `${text(item.DisplayName)}-${index}`}
        dataSource={rows}
        pagination={{ pageSize: 10, hideOnSinglePage: true }}
      />
    </div>
  );
}
