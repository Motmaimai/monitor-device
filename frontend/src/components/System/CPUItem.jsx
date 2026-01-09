import React, { useEffect, useRef, useState } from 'react';

import { Col, Descriptions, Divider, Row } from 'antd';

import useLanguage from '@/locale/useLanguage';
import InfoCard from '../InfoCard';
import InfoList from '../InfoList';

export default function CPUItem({ siData }) {
  const translate = useLanguage();
  const [cpuinfo, setCpuinfo] = useState(null);
  const [cpuCache, setCpuCache] = useState(null);

  function formatBytes(bytes) {
    if (bytes < 1024) {
      return `${bytes} bytes`;
    } else if (bytes < 1024 * 1024) {
      const kb = (bytes / 1024).toFixed(2);
      return `${kb} KB`;
    } else {
      const mb = (bytes / (1024 * 1024)).toFixed(2);
      return `${mb} MB`;
    }
  }

  useEffect(() => {
    setCpuinfo(
      Object.keys(siData.cpu)
        .filter((key) => key !== 'cache')
        .map((key, index) => ({
          label: <b>{key.toUpperCase()}</b>,
          value:
            siData.cpu[key] === false
              ? 'No'
              : JSON.stringify(key).includes('speed')
              ? siData.cpu[key] + 'GHz'
              : siData.cpu[key],
          key: index + 1,
        }))
    );

    setCpuCache(
      Object.keys(siData.cpuCache)
        .filter((key) => key !== 'cache')
        .map((key, index) => ({
          label: <b>{key.toUpperCase()}</b>,
          value:
            siData.cpuCache[key] === false
              ? 'No'
              : JSON.stringify(key).includes('speed')
              ? siData.cpuCache[key] + 'GHz'
              : formatBytes(siData.cpuCache[key]),
          key: index + 1,
        }))
    );
  }, []);

  return (
    <>
      <Row gutter={[16, 16]}>
        <Col span={24}>
          <InfoCard title={translate('cpu')}>
            <InfoList items={cpuinfo || []} />
          </InfoCard>
        </Col>
        <Col span={24}>
          <InfoCard title={translate('cpu_cache')}>
            <InfoList items={cpuCache || []} />
          </InfoCard>
        </Col>
      </Row>
    </>
  );
}
