import { useMemo, useState } from 'react';

import useLanguage from '@/locale/useLanguage';
import { ProTable } from '@ant-design/pro-components';
import { EmptyState } from './kit';

// Installed programs. Large collection → a searchable table is the right representation.
export default function ProgramItem({ siData }) {
  const translate = useLanguage();
  const [search, setSearch] = useState('');
  const programs = useMemo(() => (Array.isArray(siData?.program) ? siData.program : []), [siData]);

  const dataSource = useMemo(() => {
    const q = search.trim().toLowerCase();
    return q ? programs.filter((p) => (p?.DisplayName || '').toLowerCase().includes(q)) : programs;
  }, [programs, search]);

  if (!programs.length) return <EmptyState text={translate('no_data_collected')} />;

  const columns = [
    {
      title: translate('display_name'),
      dataIndex: 'DisplayName',
      key: 'DisplayName',
      sorter: (a, b) => (a.DisplayName || '').localeCompare(b.DisplayName || ''),
      render: (value) => value || '—',
    },
    {
      title: translate('publisher') || 'Publisher',
      dataIndex: 'Publisher',
      key: 'Publisher',
      render: (value) => value || '—',
    },
    {
      title: translate('install_date'),
      dataIndex: 'InstallDate',
      key: 'InstallDate',
      width: 140,
      sorter: (a, b) => new Date(a.InstallDate || 0) - new Date(b.InstallDate || 0),
      render: (value) => value || '—',
    },
  ];

  return (
    <ProTable
      className="md-table"
      toolbar={{ search: { onSearch: setSearch, placeholder: translate('search') } }}
      size="small"
      columns={columns}
      rowKey={(item, index) => item._id || `${item.DisplayName || 'app'}-${index}`}
      dataSource={dataSource}
      search={false}
      pagination={{ pageSize: 15, showSizeChanger: true }}
      options={false}
    />
  );
}
