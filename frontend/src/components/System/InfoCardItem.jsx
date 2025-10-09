import React, { useEffect, useRef, useState } from 'react';
import useLanguage from '@/locale/useLanguage';
import { Col, Row } from 'antd';

export default function InfoCardItem({ data }) {
  const translate = useLanguage();

  return (
    <>
      <Row gutter={5}>
        <Col span={5}>
          <div>
            <p>{translate('username')}</p>
            <p>{data?.username}</p>
          </div>
        </Col>
        <Col span={5}>
          <div>
            <p>{translate('factory')}</p>
            <p>{data?.factory.name}</p>
          </div>
        </Col>
        <Col span={5}>
          <div>
            <p>{translate('part')}</p>
            <p>{data?.part.name}</p>
          </div>
        </Col>
        <Col span={5}>
          <div>
            <p>{translate('server')}</p>
            <p>{data?.server}</p>
          </div>
        </Col>
        <Col span={4}>
          <div>
            <p>{translate('version')}</p>
            <p>{data?.version}</p>
          </div>
        </Col>
      </Row>
    </>
  );
}
