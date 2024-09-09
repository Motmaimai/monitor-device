import { useState, useEffect, useRef } from 'react';
import { Form, Input, Row, Col } from 'antd';

import useLanguage from '@/locale/useLanguage';

export default function DeviceSearchForm() {
  const translate = useLanguage();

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
