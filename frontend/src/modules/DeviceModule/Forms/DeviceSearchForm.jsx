import { useState, useEffect, useRef } from 'react';
import { Form, Input, Row, Col, DatePicker } from 'antd';

import useLanguage from '@/locale/useLanguage';
const { RangePicker } = DatePicker;

export default function DeviceSearchForm() {
  const translate = useLanguage();

  return (
    <>
      <Row gutter={[12, 0]}>
        <Col className="gutter-row" span={12}>
          <Form.Item label={translate('ip4')} name="ip4">
            <Input />
          </Form.Item>
        </Col>
        <Col className="gutter-row" span={12}>
          <Form.Item label={translate('date')} name="updated">
            <RangePicker />
          </Form.Item>
        </Col>
      </Row>
    </>
  );
}
