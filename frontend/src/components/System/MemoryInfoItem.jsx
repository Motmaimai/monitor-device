import React, { useEffect, useRef, useState } from 'react';

import { Col, Descriptions, Divider, Row } from 'antd';

import useLanguage from '@/locale/useLanguage';
import InfoCard from '../InfoCard';
import InfoList from '../InfoList';

export default function MemoryInfoItem({ siData }) {
  const translate = useLanguage();
  const [meminfo, setMeminfo] = useState(null);
  const [memLayout, setMemLayout] = useState(null);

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
    setMeminfo(
      Object.keys(siData.mem).map((key, index) => ({
        label: <b>{key.toUpperCase()}</b>,
        value: formatBytes(siData.mem[key]),
        key: index + 1,
      }))
    );

    const mappedData = siData.memLayout.map((memory, index) => ({
      label: <b>{memory.bank}</b>,
      value: (
        <div>
          <p>
            <strong>Type:</strong> {memory.type}
          </p>
          <p>
            <strong>Clock Speed:</strong> {memory.clockSpeed} MHz
          </p>
          <p>
            <strong>Form Factor:</strong> {memory.formFactor}
          </p>
          <p>
            <strong>Manufacturer:</strong> {memory.manufacturer}
          </p>
          <p>
            <strong>Part Number:</strong> {memory.partNum}
          </p>
          <p>
            <strong>Serial Number:</strong> {memory.serialNum}
          </p>
          <p>
            <strong>Voltage Configured:</strong> {memory.voltageConfigured} V
          </p>
          <p>
            <strong>Voltage Min:</strong> {memory.voltageMin} V
          </p>
          <p>
            <strong>Voltage Max:</strong> {memory.voltageMax} V
          </p>
          <p>
            <strong>Size:</strong> {formatBytes(memory.size)} bytes
          </p>
        </div>
      ),
      key: index + 1,
    }));

    setMemLayout(mappedData);
  }, []);

  return (
    <>
      <Row gutter={[16, 16]}>
        <Col span={24}>
          <InfoCard title={translate('mem_info')}>
            <InfoList items={meminfo || []} />
          </InfoCard>
        </Col>
        <Col span={24}>
          <InfoCard title={translate('mem_layout')}>
            <InfoList items={memLayout || []} />
          </InfoCard>
        </Col>
      </Row>
    </>
  );
}
