import React from 'react';
import { Form, Input, Switch } from 'antd';

import useLanguage from '@/locale/useLanguage';

export default function SoftwareCheckSearchForm() {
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
      <Form.Item name="isCheck" label={translate('is_check')}>
        <Switch defaultChecked defaultValue={true} />
      </Form.Item>
    </>
  );
}
