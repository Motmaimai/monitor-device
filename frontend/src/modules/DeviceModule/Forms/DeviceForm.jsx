import { useState, useEffect, useRef } from 'react';
import { Form, Input, Row, Col } from 'antd';

import useLanguage from '@/locale/useLanguage';
import AutoCompleteAsync from '@/components/AutoCompleteAsync';

export default function DeviceForm({ current = null }) {
  return <LoadDeviceForm current={current} />;
}

function LoadDeviceForm({ current = null }) {
  const translate = useLanguage();

  useEffect(() => {
    if (current) {
      console.log(current);
    }
  }, [current]);

  return (
    <>
      <Row gutter={[12, 0]}>
        <Col className="gutter-row" span={12}>
          <Form.Item
            label={translate('ip4')}
            name="ip4"
            rules={[
              {
                required: true,
              },
            ]}
          >
            <Input />
          </Form.Item>
        </Col>
      </Row>
    </>
  );
}
