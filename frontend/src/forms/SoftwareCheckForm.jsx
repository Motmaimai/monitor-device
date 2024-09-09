import React from 'react';
import { Form, Input, Select } from 'antd';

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
    </>
  );
}
