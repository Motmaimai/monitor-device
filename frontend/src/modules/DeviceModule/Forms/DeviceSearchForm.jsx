import { useState, useEffect, useRef } from 'react';
import { Form, Input, Row, Col, DatePicker, Switch } from 'antd';

import useLanguage from '@/locale/useLanguage';
import AutoCompleteAsync from '@/components/AutoCompleteAsync';
const { RangePicker } = DatePicker;

export default function DeviceSearchForm() {
  const translate = useLanguage();

  return (
    <>
      <Row gutter={[12, 0]}>
        <Col className="gutter-row" span={6}>
          <Form.Item label={translate('ip4')} name="ip4">
            <Input placeholder={translate('id_address')} />
          </Form.Item>
        </Col>
        <Col className="gutter-row" span={6}>
          <Form.Item label={translate('mac')} name="mac">
            <Input placeholder={translate('mac')} />
          </Form.Item>
        </Col>
        <Col className="gutter-row" span={6}>
          <Form.Item label={translate('factory')} name="factory">
            <AutoCompleteAsync entity={'factory'} displayLabels={['name']} searchFields={'name'} />
          </Form.Item>
        </Col>
        <Col className="gutter-row" span={6}>
          <Form.Item label={translate('part')} name="part">
            <AutoCompleteAsync entity={'part'} displayLabels={['name']} searchFields={'name'} />
          </Form.Item>
        </Col>
        <Col className="gutter-row" span={6}>
          <Form.Item label={translate('is_online')} name="isOnline">
            <Switch defaultChecked={false} />
          </Form.Item>
        </Col>
        <Col className="gutter-row" span={6}>
          <Form.Item label={translate('software_infringement')} name="softwareInfringement">
            <Switch defaultChecked={false} />
          </Form.Item>
        </Col>
      </Row>
    </>
  );
}
