import React, { useEffect, useState } from 'react';

import useLanguage from '@/locale/useLanguage';
import { ProTable } from '@ant-design/pro-components';

export default function ProgramItem({ siData }) {
  const translate = useLanguage();
  const [dataSource, setDataSource] = useState(null);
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

  const handleSearch = (value) => {
    if (value) {
      setDataSource(
        siData.program.filter((x) => {
          return x.DisplayName.toLocaleLowerCase().includes(value);
        })
      );
    } else {
      setDataSource(siData.program);
    }
  };

  useEffect(() => {
    setDataSource(siData.program);
  }, []);

  return (
    <>
      <ProTable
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
    </>
  );
}
