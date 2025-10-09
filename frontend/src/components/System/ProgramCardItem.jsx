import React, { useEffect, useRef, useState } from 'react';
import useLanguage from '@/locale/useLanguage';
import { Col, Row, Table } from 'antd';

export default function ProgramCardItem({ data }) {
  const translate = useLanguage();

  const columns = [
    {
      title: translate('app_identifier'),
      dataIndex: 'appIdentifier',
      key: 'appIdentifier',
    },
    {
      title: translate('app_version'),
      dataIndex: 'appVersion',
      key: 'appVersion',
    },
    {
      title: translate('install_date'),
      dataIndex: 'InstallDate',
      key: 'InstallDate',
    }
  ];

  return (
    <>
      <Row gutter={5}>
        <Col span={24}>
          <Table size='small' dataSource={data} columns={columns} />
        </Col>
      </Row>
    </>
  );
}
