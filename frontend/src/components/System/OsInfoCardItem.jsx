import React, { useEffect, useRef, useState } from 'react';
import useLanguage from '@/locale/useLanguage';
import { Col, Row } from 'antd';
import { formatSizeUnits } from '@/utils/helpers';

export default function OsInfoCardItem({ data }) {
  const translate = useLanguage();

  return (
    <>
      <Row gutter={5}>
        <Col span={6}>
          <div>
            <p>{translate('release')}</p>
            <p>{data?.release}</p>
          </div>
        </Col>
        <Col span={6}>
          <div>
            <p>{translate('kernel')}</p>
            <p>{data?.kernel}</p>
          </div>
        </Col>
        <Col span={6}>
          <div>
            <p>{translate('build')}</p>
            <p>{data?.build}</p>
          </div>
        </Col>
        <Col span={6}>
          <div>
            <p>{translate('distro')}</p>
            <p>{data?.distro}</p>
          </div>
        </Col>
      </Row>
    </>
  );
}
