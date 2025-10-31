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
        <Col className="gutter-row" span={6}>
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
        </Col>
      </Row>
    </>
  );
}
