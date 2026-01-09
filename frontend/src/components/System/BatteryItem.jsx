import React, { useEffect, useRef, useState } from 'react';

import { Col, Row } from 'antd';

import useLanguage from '@/locale/useLanguage';
import InfoCard from '../InfoCard';
import InfoList from '../InfoList';

export default function BatteryItem({ siData }) {
  const translate = useLanguage();
  const [battInfo, setBattInfo] = useState(null);

  useEffect(() => {
    setBattInfo(
      Object.keys(siData.battery)
        .filter((key) => key !== 'cache')
        .map((key, index) => ({
          label: <b>{key.toUpperCase()}</b>,
          value:
            siData.battery[key] === false
              ? 'No'
              : siData.battery[key] === true
              ? 'Yes'
              : siData.battery[key],
          key: index + 1,
        }))
    );
  }, []);

  return (
    <>
      <Row gutter={[16, 16]}>
        <Col span={24}>
          <InfoCard title={translate('battery')}>
            <InfoList items={battInfo || []} />
          </InfoCard>
        </Col>
      </Row>
    </>
  );
}
