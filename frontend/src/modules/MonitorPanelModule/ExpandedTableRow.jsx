import { useState, useEffect } from 'react';

import useLanguage from '@/locale/useLanguage';
import { generate as uniqueId } from 'shortid';
import { ProTable } from '@ant-design/pro-components';
import { Spin } from 'antd';

export default function ExpandedTableRow({ data, isLoading }) {
  const translate = useLanguage();

  const [dataSource, setDataSource] = useState([]);

  const columns = [
    {
      title: translate('display_name'),
      dataIndex: 'DisplayName',
      key: 'DisplayName',
      sorter: (a, b) => a.DisplayName.localeCompare(b.DisplayName),
    },
    {
      title: translate('install_date'),
      dataIndex: 'InstallDate',
      key: 'InstallDate',
      sorter: (a, b) => new Date(a.InstallDate) - new Date(b.InstallDate),
    },
  ];

  useEffect(() => {
    setDataSource(data);
  }, [data]);

  if (isLoading) {
    return (
      <div style={{ padding: '16px', textAlign: 'center' }} key={`${uniqueId()}`}>
        <Spin />
      </div>
    );
  }

  if (!data) {
    return <div>No data found.</div>;
  }

  const handleSearch = (value) => {
    if (value) {
      setDataSource(
        dataSource.filter((x) => {
          return x.DisplayName.toLocaleLowerCase().includes(value.toLocaleLowerCase());
        })
      );
    } else {
      setDataSource(data);
    }
  };

  return (
    <ProTable
      key={`${uniqueId()}`}
      toolbar={{
        search: {
          onSearch: (value) => {
            handleSearch(value);
          },
        },
      }}
      size="small"
      bordered={true}
      columns={columns}
      rowKey={(item) => item._id}
      dataSource={dataSource}
      search={false}
    />
  );
}
