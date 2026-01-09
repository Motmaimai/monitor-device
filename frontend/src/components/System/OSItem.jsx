import React, { useEffect, useRef, useState } from 'react';

import { Col, Descriptions, Divider, Row } from 'antd';

import useLanguage from '@/locale/useLanguage';
import InfoCard from '../InfoCard';
import InfoList from '../InfoList';

export default function OSItem({ siData }) {
  const translate = useLanguage();
  const [osInfo, setOsInfo] = useState(null);
  const [osUuid, setOsUuid] = useState(null);
  const [osShell, setOsShell] = useState(null);

  useEffect(() => {
    setOsInfo(
      Object.keys(siData.osInfo).map((key, index) => ({
        label: <b>{key.toUpperCase()}</b>,
        value:
          siData.osInfo[key] === false
            ? 'No'
            : siData.osInfo[key] === true
            ? 'Yes'
            : siData.osInfo[key],
        key: index + 1,
      }))
    );

    setOsUuid(
      Object.keys(siData.uuid).map((key, index) => ({
        label: <b>{key.toUpperCase()}</b>,
        value:
          siData.uuid[key] === false ? 'No' : siData.uuid[key] === true ? 'Yes' : siData.uuid[key],
        key: index + 1,
      }))
    );

    const filteredData = Object.keys(siData.versions)
      .filter((key) => siData.versions[key] !== '')
      .map((key, index) => ({
        label: <b>{key.toUpperCase()}</b>,
        value: siData.versions[key],
        key: index + 1,
      }));

    setOsShell(filteredData);
  }, []);

  return (
    <>
      <Row gutter={[16, 16]}>
        <Col span={24}>
          <InfoCard title={translate('os_info')}>
            <InfoList items={osInfo || []} />
          </InfoCard>
        </Col>
        <Col span={24}>
          <InfoCard title={translate('os_uuid')}>
            <InfoList items={osUuid || []} />
          </InfoCard>
        </Col>
        <Col span={24}>
          <InfoCard title={translate('os_shell')}>
            <InfoList items={osShell || []} />
          </InfoCard>
        </Col>
      </Row>
    </>
  );
}
