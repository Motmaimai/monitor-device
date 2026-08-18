import React, { useEffect } from 'react';
import { Layout, Row, Col, Card, Statistic } from 'antd';
import {
  CheckCircleOutlined,
  CloseCircleOutlined,
} from '@ant-design/icons';
import useLanguage from '@/locale/useLanguage';

const { Content } = Layout;

export default function DeviceStatus({ data }) {
  const { online, offline } = data;
  const translate = useLanguage();

  return (
    <>
      <Content style={{ marginBottom: 10 }}>
        <Row gutter={16}>
          {/* ONLINE */}
          <Col xs={24} sm={12} md={12}>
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
          <Col xs={24} sm={12} md={12}>
            <Card>
              <Statistic
                title={translate('offline')}
                value={offline}
                valueStyle={{ color: '#8c8c8c', fontWeight: 600 }}
                prefix={<CloseCircleOutlined />}
              />
            </Card>
          </Col>
        </Row>
      </Content>
    </>
  );
}
