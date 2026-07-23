import React, { useEffect, useState } from 'react';
import useLanguage from '@/locale/useLanguage';
import { ProTable } from '@ant-design/pro-components';
import { Tag } from 'antd';

export default function ServiceItem({ siData }) {
  const translate = useLanguage();
  const [dataSource, setDataSource] = useState(null);

  const columns = [
    {
      title: translate('service_name') || 'Service Name',
      dataIndex: 'name',
      key: 'name',
      sorter: (a, b) => (a.name || '').localeCompare(b.name || ''),
    },
    {
      title: translate('running') || 'Running',
      dataIndex: 'running',
      key: 'running',
      width: 110,
      filters: [
        { text: 'Running', value: true },
        { text: 'Stopped', value: false },
      ],
      onFilter: (value, record) => record.running === value,
      render: (running) => (
        <Tag color={running ? 'green' : 'volcano'}>
          {running ? 'Running' : 'Stopped'}
        </Tag>
      ),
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
      render: (startmode) => <Tag>{startmode || 'N/A'}</Tag>,
    },
    {
      title: translate('pids') || 'PIDs',
      dataIndex: 'pids',
      key: 'pids',
      render: (pids) => (Array.isArray(pids) ? pids.join(', ') : pids || '0'),
    },
    {
      title: translate('cpu') || 'CPU (%)',
      dataIndex: 'cpu',
      key: 'cpu',
      sorter: (a, b) => (a.cpu || 0) - (b.cpu || 0),
      render: (cpu) => `${cpu != null ? cpu : 0}%`,
    },
    {
      title: translate('mem') || 'Memory',
      dataIndex: 'mem',
      key: 'mem',
      sorter: (a, b) => (a.mem || 0) - (b.mem || 0),
      render: (mem) => `${mem != null ? mem : 0}`,
    },
  ];

  const handleSearch = (value) => {
    const keyword = value ? value.toLowerCase() : '';
    if (keyword) {
      setDataSource(
        (siData.services || []).filter((x) => {
          return x.name && x.name.toLowerCase().includes(keyword);
        })
      );
    } else {
      setDataSource(siData.services || []);
    }
  };

  useEffect(() => {
    setDataSource(siData.services || []);
  }, [siData]);

  return (
    <>
      <ProTable
        toolbar={{
          search: {
            onSearch: (value) => {
              handleSearch(value);
            },
            placeholder: translate('search_service') || 'Search service name...',
          },
        }}
        size="small"
        bordered={true}
        columns={columns}
        rowKey={(item, index) => item.name || index}
        dataSource={dataSource}
        search={false}
      />
    </>
  );
}