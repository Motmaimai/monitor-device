import React from 'react';
import { Button, Divider, Form, Input, Space, Switch } from 'antd';

import useLanguage from '@/locale/useLanguage';
import { MinusCircleOutlined, PlusOutlined } from '@ant-design/icons';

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
        name="note"
        label={translate('note')}
        rules={[
          {
            required: false,
          },
        ]}
      >
        <Input />
      </Form.Item>
      <Divider orientation="left">{translate('keywords')}</Divider>
      <Form.List name="keywords">
        {(fields, { add, remove }) => (
          <>
            {fields.map(({ key, name, ...restField }) => (
              <Space key={key} style={{ display: 'flex', marginBottom: 8 }} align="baseline">
                <Form.Item
                  {...restField}
                  name={[name, 'tag']}
                  rules={[{ required: true, message: 'Tag' }]}
                >
                  <Input placeholder="Tag" />
                </Form.Item>
                <MinusCircleOutlined onClick={() => remove(name)} />
              </Space>
            ))}
            <Form.Item>
              <Button type="dashed" onClick={() => add()} block icon={<PlusOutlined />}>
                Add field
              </Button>
            </Form.Item>
          </>
        )}
      </Form.List>
      <Form.Item name="isCheck" label={translate('is_check')}>
        <Switch defaultChecked defaultValue={true} />
      </Form.Item>
    </>
  );
}
