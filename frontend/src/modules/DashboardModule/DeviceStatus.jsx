import React, { useEffect } from 'react';
import { Layout, Row, Col, Card, Statistic } from 'antd';
import {
  SafetyOutlined,
  WarningOutlined,
  CheckCircleOutlined,
  CloseCircleOutlined,
} from '@ant-design/icons';
import useLanguage from '@/locale/useLanguage';

const { Content } = Layout;

export default function DeviceStatus({ data }) {
  const { online, offline, infringing, nonInfringing } = data;
  const translate = useLanguage();

  return (
    <>
      <Content style={{ marginBottom: 10 }}>
        <Row gutter={16}>
          {/* ONLINE */}
          <Col xs={24} sm={12} md={6}>
            <Card>
              <Statistic
                title={translate('online')}
                value={online}
                valueStyle={{ color: '#52c41a', fontWeight: 600 }}
                prefix={<CheckCircleOutlined />}
              />
            </Card>
          </Col>

          {/* OFFLINE */}
          <Col xs={24} sm={12} md={6}>
            <Card>
              <Statistic
                title={translate('offline')}
                value={offline}
                valueStyle={{ color: '#8c8c8c', fontWeight: 600 }}
                prefix={<CloseCircleOutlined />}
              />
            </Card>
          </Col>

          {/* INFRINGING */}
          <Col xs={24} sm={12} md={6}>
            <Card>
              <Statistic
                title={translate('infringing')}
                value={infringing}
                valueStyle={{ color: '#ff4d4f', fontWeight: 600 }}
                prefix={<WarningOutlined />}
              />
            </Card>
          </Col>

          {/* NON-INFRINGING */}
          <Col xs={24} sm={12} md={6}>
            <Card>
              <Statistic
                title={translate('non_infringing')}
                value={nonInfringing}
                valueStyle={{ color: '#1890ff', fontWeight: 600 }}
                prefix={<SafetyOutlined />}
              />
            </Card>
          </Col>
        </Row>
      </Content>
    </>
  );
}
