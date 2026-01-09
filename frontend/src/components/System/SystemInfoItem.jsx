import React, { useEffect, useState } from 'react';

import { Col, Row } from 'antd';

import useLanguage from '@/locale/useLanguage';
import InfoCard from '../InfoCard';
import InfoList from '../InfoList';

export default function SystemInfoItem({ siData }) {
  const translate = useLanguage();

  const [systeminfo, setsysteminfo] = useState(null);
  const [systembios, setsystembios] = useState(null);
  const [systembaseb, setsystembaseb] = useState(null);
  const [systemchassis, setsystemchassis] = useState(null);

  useEffect(() => {
    setsysteminfo(
      Object.keys(siData.system).map((key, index) => ({
        label: <b>{key.toUpperCase()}</b>,
        value: siData.system[key] === false ? 'No' : siData.system[key],
        key: index + 1,
      }))
    );

    setsystembios(
      Object.keys(siData.bios).map((key, index) => ({
        label: <b>{key.toUpperCase()}</b>,
        value: siData.bios[key] === false ? 'No' : siData.bios[key],
        key: index + 1,
      }))
    );

    setsystembaseb(
      Object.keys(siData.baseboard).map((key, index) => ({
        label: <b>{key.toUpperCase()}</b>,
        value: siData.baseboard[key] === false ? 'No' : siData.baseboard[key],
        key: index + 1,
      }))
    );

    setsystemchassis(
      Object.keys(siData.chassis).map((key, index) => ({
        label: <b>{key.toUpperCase()}</b>,
        value: siData.chassis[key] === false ? 'No' : siData.chassis[key],
        key: index + 1,
      }))
    );
  }, []);

  return (
    <>
      <Row gutter={[16, 16]}>
        <Col span={24}>
          <InfoCard title={translate('system_overview')}>
            <InfoList items={systeminfo || []} />
          </InfoCard>
        </Col>
        <Col span={24}>
          <InfoCard title={translate('bios_information')}>
            <InfoList items={systembios || []} />
          </InfoCard>
        </Col>
        <Col span={24}>
          <InfoCard title={translate('baseboard')}>
            <InfoList items={systembaseb || []} />
          </InfoCard>
        </Col>
        <Col span={24}>
          <InfoCard title={translate('chassis')}>
            <InfoList items={systemchassis || []} />
          </InfoCard>
        </Col>
      </Row>
    </>
  );
}
