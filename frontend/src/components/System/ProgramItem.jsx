import React, { useEffect, useState } from 'react';

import useLanguage from '@/locale/useLanguage';
import { ProTable } from '@ant-design/pro-components';

export default function ProgramItem({ siData }) {
  const translate = useLanguage();
  const [dataSource, setDataSource] = useState(null);
  const columns = [
    {
      title: translate('app_name'),
      dataIndex: 'appName',
    },
    {
      title: translate('install_date'),
      dataIndex: 'InstallDate',
    }
  ];
  useEffect(() => {
    setDataSource(siData.program);
  }, []);

  return (
    <>
      <ProTable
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
