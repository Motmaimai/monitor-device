import React from 'react';
import { Form, Input } from 'antd';
import useLanguage from '@/locale/useLanguage';

export default function FactoryForm() {
  const translate = useLanguage();

  return (
    <>
      <Form.Item
        name="name"
        label={translate('name')}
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
