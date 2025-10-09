import React, { useEffect, useRef, useState } from 'react';
import useLanguage from '@/locale/useLanguage';
import { Col, Row } from 'antd';
import { formatSizeUnits } from '@/utils/helpers';

export default function MemoryCardItem({ data }) {
  const translate = useLanguage();

  useEffect(() => {
    console.log('data : ', data);
  },[data])

  return (
    <>
      <Row gutter={5}>
        <Col span={12}>
          <div>
            <p>{translate('total')}</p>
            <p>{formatSizeUnits(data?.total)}</p>
          </div>
        </Col>
        <Col span={12}>
          <div>
            <p>{translate('used')}</p>
            <p>{formatSizeUnits(data?.used)}</p>
          </div>
        </Col>
      </Row>
    </>
  );
}
