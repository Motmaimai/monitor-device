import React from 'react';
import { Col, Row } from 'antd';
import useLanguage from '@/locale/useLanguage';
import InfoCard from '../InfoCard';
import InfoList from '../InfoList';

export default function WindowsItem({ siData }) {
  const translate = useLanguage();
  const winData = siData.windowsKey || {};

  // Chuyển đổi object thành mảng các mục để InfoList hiển thị
  const items = Object.keys(winData).map((key, index) => ({
    label: <b>{key.replace(/_/g, ' ').toUpperCase()}</b>,
    value: winData[key]?.toString() || 'N/A',
    key: index + 1,
  }));

  return (
    <Row gutter={[16, 16]}>
      <Col span={24}>
        <InfoCard title={translate('windows_license_info')}>
          <InfoList items={items} />
        </InfoCard>
      </Col>
    </Row>
  );
}