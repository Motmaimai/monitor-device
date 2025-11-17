import React from 'react';
import { Form, Input, Switch } from 'antd';

import useLanguage from '@/locale/useLanguage';

export default function SoftwareCheckForm() {
  const translate = useLanguage();

  return (
    <>
      <Form.Item
        name="identify"
        label={translate('identify')}
        rules={[
          {
            required: true,
          },
        ]}
      >
        <Input />
      </Form.Item>
      <Form.Item
        name="is_check"
        label={translate('is_check')}
        rules={[
          {
            required: true,
          },
        ]}
      >
        <Switch defaultChecked />
      </Form.Item>
    </>
  );
}
