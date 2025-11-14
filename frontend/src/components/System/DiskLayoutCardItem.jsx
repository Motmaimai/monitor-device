import React, { useEffect, useRef, useState } from 'react';
import useLanguage from '@/locale/useLanguage';
import { Col, Row, Table } from 'antd';
import { formatSizeUnits } from '@/utils/helpers';

export default function DiskLayoutCardItem({ data }) {
  const translate = useLanguage();

  const columns = [
    {
      title: translate('size'),
      dataIndex: 'size',
      key: 'size',
      render: (text) => {
        return formatSizeUnits(text);
      },
    },
    {
      title: translate('serialNum'),
      dataIndex: 'serialNum',
      key: 'serialNum',
    },
  ];

  return (
    <>
      <Row gutter={5}>
        <Col span={24}>
          <Table size="small" dataSource={data} columns={columns} />
        </Col>
      </Row>
    </>
  );
}
