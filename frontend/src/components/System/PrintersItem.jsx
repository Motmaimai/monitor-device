import React, { useEffect, useRef, useState } from 'react';

import { Col, Descriptions, Row } from 'antd';

import useLanguage from '@/locale/useLanguage';
import InfoCard from '../InfoCard';
import InfoList from '../InfoList';

export default function PrintersItem({ siData }) {
  const translate = useLanguage();
  const [graphicsInfo, setGraphicsInfo] = useState(null);

  useEffect(() => {
    const data2 = siData.printer;
    const mappedData = data2.map((graphic, index) => {
      const keys = Object.keys(graphic);

      const renderedKeyValues = keys.map((key) => (
        <p key={key}>
          <strong>{key.toUpperCase()}:</strong>{' '}
          {graphic[key] === true ? 'True' : graphic[key] === false ? 'False' : graphic[key]}
        </p>
      ));

      return {
        label: <b>{graphic.model === '' ? graphic.name : graphic.model}</b>,
        value: <div>{renderedKeyValues}</div>,
        key: index + 1,
      };
    });

    setGraphicsInfo(mappedData);
  }, []);

  return (
    <>
      <Row gutter={[16, 16]}>
        <Col span={24}>
          <InfoCard title={translate('detected_printers')}>
            <InfoList items={graphicsInfo || []} />
          </InfoCard>
        </Col>
      </Row>
    </>
  );
}
