import { useState, useEffect, useRef } from 'react';
import { Form, Input, Row, Col, Card } from 'antd';

import useLanguage from '@/locale/useLanguage';
import AutoCompleteAsync from '@/components/AutoCompleteAsync';
import SystemInfo from '@/components/System/SystemInfo';
import { Typography } from 'antd';
const { Paragraph, Text } = Typography;

export default function DeviceForm({ current = null }) {
  return <LoadDeviceForm current={current} />;
}

function LoadDeviceForm({ current = null }) {
  const translate = useLanguage();

  return (
    <>
      <Row gutter={[12, 0]}>
        <Col span={4}>
          <Card title={translate('information')}>
            <Form.Item label={translate('username')} name={['info', 'username']}>
              <Input />
            </Form.Item>
            <Form.Item label={translate('factory')} name={['info', 'factory']}>
              <AutoCompleteAsync
                entity={'factory'}
                displayLabels={['name']}
                searchFields={'name'}
                // onUpdateValue={autoCompleteUpdate}
              />
            </Form.Item>
            <Form.Item label={translate('part')} name={['info', 'part']}>
              <AutoCompleteAsync
                entity={'part'}
                displayLabels={['name']}
                searchFields={'name'}
                // onUpdateValue={autoCompleteUpdate}
              />
            </Form.Item>
            <Paragraph>
              Note :
              <Text strong> Updated content will be linked to the device every 30 minutes.</Text>
            </Paragraph>
          </Card>
        </Col>
        <Col span={20}>
          <SystemInfo systemInfo={current} position="top" />
        </Col>
      </Row>
    </>
  );
}
