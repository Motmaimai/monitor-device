import React, { useEffect, useRef, useState } from 'react';

import { Col, Descriptions, Row } from 'antd';

import useLanguage from '@/locale/useLanguage';
import InfoCard from '../InfoCard';
import InfoList from '../InfoList';

export default function StorageDevicesItem({ siData }) {
  const translate = useLanguage();
  const [drivesInfo, setDrivesInfo] = useState(null);

  function formatBytes(bytes) {
    if (bytes < 1024) {
      return `${bytes} bytes`;
    } else if (bytes < 1024 * 1024) {
      const kb = (bytes / 1024).toFixed(2);
      return `${kb} KB`;
    } else if (bytes < 1024 * 1024 * 1024) {
      const mb = (bytes / (1024 * 1024)).toFixed(2);
      return `${mb} MB`;
    } else {
      const gb = (bytes / (1024 * 1024 * 1024)).toFixed(2);
      return `${gb} GB`;
    }
  }
  useEffect(() => {
    const data2 = siData.diskLayout;
    const mappedData = data2.map((drive, index) => {
      const keys = Object.keys(drive);
      const renderedKeyValues = keys.map((key) => (
        <p key={key}>
          <strong>{key.toUpperCase()}:</strong>{' '}
          {drive[key] === true
            ? 'TRUE'
            : drive[key] === false
            ? 'FALSE'
            : JSON.stringify(key).includes('bytes')
            ? formatBytes(drive[key])
            : JSON.stringify(key).includes('size')
            ? formatBytes(drive[key])
            : drive[key]}
        </p>
      ));

      return {
        label: <b>{drive.vendor.toUpperCase()}</b>,
        value: <div>{renderedKeyValues}</div>,
        key: index + 1,
      };
    });

    setDrivesInfo(mappedData);
  }, []);

  return (
    <>
      <Row gutter={[16, 16]}>
        <Col span={24}>
          <InfoCard title={translate('drives_info')}>
            <InfoList items={drivesInfo || []} />
          </InfoCard>
        </Col>
      </Row>
    </>
  );
}
