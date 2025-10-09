import React, { useEffect, useRef, useState } from 'react';
import useLanguage from '@/locale/useLanguage';
import { Col, Row } from 'antd';

export default function CpuCardItem({ data }) {
  const translate = useLanguage();

  useEffect(() => {
    console.log('data : ', data);
  },[data])

  return (
    <>
      <Row gutter={5}>
        <Col span={6}>
          <div>
            <p>{translate('manufacturer')}</p>
            <p>{data?.manufacturer}</p>
          </div>
        </Col>
        <Col span={6}>
          <div>
            <p>{translate('brand')}</p>
            <p>{data?.brand}</p>
          </div>
        </Col>
        <Col span={6}>
          <div>
            <p>{translate('vendor')}</p>
            <p>{data?.vendor}</p>
          </div>
        </Col>
        <Col span={6}>
          <div>
            <p>{translate('cores')}</p>
            <p>{data?.cores}</p>
          </div>
        </Col>
      </Row>
    </>
  );
}
