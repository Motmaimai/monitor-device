import React from 'react';
import { Form, Input, Select } from 'antd';

import useLanguage from '@/locale/useLanguage';
import AutoCompleteAsync from '@/components/AutoCompleteAsync';

export default function PartForm() {
  const translate = useLanguage();

  return (
    <>
      <Form.Item
        name="factory"
        label={translate('factory')}
        rules={[
          {
            required: true,
          },
        ]}
      >
        <AutoCompleteAsync
          entity={'factory'}
          displayLabels={['name']}
          searchFields={'name'}
          // onUpdateValue={autoCompleteUpdate}
        />
      </Form.Item>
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
