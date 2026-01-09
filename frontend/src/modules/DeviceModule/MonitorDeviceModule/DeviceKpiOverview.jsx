import KpiCard from '@/components/KipCard';
import useLanguage from '@/locale/useLanguage';
import {
  HddOutlined,
  RadarChartOutlined,
  ThunderboltOutlined,
  SafetyCertificateOutlined,
  RiseOutlined,
} from '@ant-design/icons';

import { Row, Col } from 'antd';
import { useEffect, useState } from 'react';

const DeviceKpiOverview = ({ metrics }) => {
  const translate = useLanguage();
  const [network, setNetwork] = useState([]);

  const pollNetwork = (data) => {
    console.log(data);

    const down = data.rx_sec ? ((data.rx_sec * 8) / 1024 / 1024).toFixed(2) : 0;
    return down;
  };

  useEffect(() => {
    if (metrics.network) {
      const array = [];
      metrics.network.forEach((network) => {
        array.push(
          <Col xs={24} sm={12} md={8} lg={6}>
            <KpiCard
              title={network.iface}
              value={pollNetwork(network)}
              unit="Mbps"
              icon={<ThunderboltOutlined />}
              status="success"
            />
          </Col>
        );
      });
      setNetwork(array);
    }
  }, [metrics]);
  return (
    <Row gutter={[16, 16]}>
      <Col xs={24} sm={12} md={8} lg={6}>
        <KpiCard
          title="CPU Usage"
          value={metrics.cpu}
          unit="%"
          icon={<RiseOutlined />}
          status={metrics.cpu > 80 ? 'danger' : metrics.cpu > 60 ? 'warning' : 'success'}
        />
      </Col>

      <Col xs={24} sm={12} md={8} lg={6}>
        <KpiCard
          title="RAM Usage"
          value={`${metrics.ramUsed}/${metrics.ramTotal}`}
          unit="GB"
          icon={<RadarChartOutlined />}
          status={
            metrics.ramPercent > 80 ? 'danger' : metrics.ramPercent > 60 ? 'warning' : 'success'
          }
        />
      </Col>

      <Col xs={24} sm={12} md={8} lg={6}>
        <KpiCard
          title="Disk Usage (C:)"
          value={metrics.disk}
          unit="%"
          icon={<HddOutlined />}
          status={metrics.disk > 85 ? 'danger' : metrics.disk > 70 ? 'warning' : 'success'}
        />
      </Col>

      <Col xs={24} sm={12} md={8} lg={6}>
        <KpiCard
          title="Uptime"
          value={metrics.uptime}
          unit="days"
          icon={<RadarChartOutlined />}
          status="success"
        />
      </Col>

      <Col xs={24} sm={12} md={8} lg={6}>
        <KpiCard
          title="Security"
          value="Protected"
          unit=""
          icon={<SafetyCertificateOutlined />}
          status="success"
        />
      </Col>

      <Col xs={24} sm={12} md={8} lg={6}>
        <KpiCard
          title={translate('version')}
          value={metrics.version}
          unit=""
          icon={<SafetyCertificateOutlined />}
          status="success"
        />
      </Col>
      {network}
    </Row>
  );
};

export default DeviceKpiOverview;
