import React, { useEffect, useRef, useState } from 'react';

import { Col, Descriptions, Divider, Row } from 'antd';

import useLanguage from '@/locale/useLanguage';
import InfoCard from '../InfoCard';
import InfoList from '../InfoList';
import { formatSizeUnits } from '@/utils/helpers';

export default function NetworkInterfacesItem({ siData }) {
  const translate = useLanguage();
  const [interfaceInfo, setInterfaceInfo] = useState(null);
  const [defInterface, setDefInterface] = useState(null);

  useEffect(() => {
    const data2 = Array.isArray(siData.networkInterfaces) ? siData.networkInterfaces : [];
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
            ? formatSizeUnits(drive[key])
            : JSON.stringify(key).includes('speed')
            ? drive[key] + ' Mbps'
            : drive[key]}
        </p>
      ));

      return {
        label: <b>{String(drive.ifaceName || drive.iface || `#${index + 1}`).toUpperCase()}</b>,
        value: <div>{renderedKeyValues}</div>,
        key: index + 1,
      };
    });
    setInterfaceInfo(mappedData);

    setDefInterface([
      {
        label: 'Default Interface',
        value: siData.networkInterfaceDefault,
        key: 1,
      },
      {
        label: 'Gateway',
        value: siData.networkGatewayDefault,
        key: 2,
      },
    ]);
  }, []);

  return (
    <>
      <Row gutter={[16, 16]}>
        <Col span={24}>
          <InfoCard title={translate('network_if')}>
            <InfoList items={interfaceInfo || []} />
          </InfoCard>
        </Col>
        <Col span={24}>
          <InfoCard title={translate('default_network')}>
            <InfoList items={defInterface || []} />
          </InfoCard>
        </Col>
      </Row>
    </>
  );
}
