import React, { useEffect, useRef, useState } from 'react';
import useLanguage from '@/locale/useLanguage';
import { Col, Row } from 'antd';

export default function NetworkInterfacesCardItem({ data }) {
  const translate = useLanguage();

  return (
    <>
      <Row gutter={5}>
        <Col span={6}>
          <div>
            <p>{translate('ip4')}</p>
            <p>{data?.ip4}</p>
          </div>
        </Col>
        <Col span={6}>
          <div>
            <p>{translate('mac')}</p>
            <p>{data?.mac.toUpperCase()}</p>
          </div>
        </Col>
      </Row>
    </>
  );
}
