import React, { useEffect, useState } from 'react';
import { Col, Row } from 'antd';
import useLanguage from '@/locale/useLanguage';
import InfoCard from '../InfoCard';
import InfoList from '../InfoList';

export default function OfficeItem({ siData }) {
  const translate = useLanguage();
  const [officeList, setOfficeList] = useState([]);

  useEffect(() => {
    // Dữ liệu office nằm trong siData.office (bạn hãy kiểm tra tên key chính xác trong siData)
    const data = siData.office || []; 
    
    const mappedData = data.map((item, index) => {
      // Logic kiểm tra chữ KMS và highlight
      const isKMS = /KMS/i.test(item.productName);

      return {
        label: <b>{item.productName}</b>,
        value: (
          <div style={{ display: 'flex', alignItems: 'center' }}>
            <span>Last 5 Key: {item.last5Key}</span>
            {isKMS && (
              <span style={{ 
                marginLeft: 8, 
                padding: '2px 6px', 
                backgroundColor: '#ff4d4f', 
                color: '#fff', 
                borderRadius: '4px',
                fontSize: '12px',
                fontWeight: 'bold'
              }}>
                KMS
              </span>
            )}
          </div>
        ),
        key: index + 1,
      };
    });

    setOfficeList(mappedData);
  }, [siData]);

  return (
    <Row gutter={[16, 16]}>
      <Col span={24}>
        <InfoCard title={translate('office_license_info')}>
          {officeList.length > 0 ? (
            <InfoList items={officeList} />
          ) : (
            <p>{translate('no_office_data')}</p>
          )}
        </InfoCard>
      </Col>
    </Row>
  );
}