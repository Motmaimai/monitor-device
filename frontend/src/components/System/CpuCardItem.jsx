import React, { useEffect, useRef, useState } from 'react';
import useLanguage from '@/locale/useLanguage';
import { Col, Row } from 'antd';

export default function CpuCardItem({ data }) {
  const translate = useLanguage();

  useEffect(() => {
    console.log('data : ', data);
  }, [data]);

  return (
    <>
      <Row gutter={5}>
        <Col span={6}>
          <div>
            <p>{translate('model')}</p>
            <p>{data?.model}</p>
          </div>
        </Col>
        <Col span={6}>
          <div>
            <p>{translate('brand')}</p>
            <p>{data?.brand}</p>
          </div>
        </Col>
      </Row>
    </>
  );
}
