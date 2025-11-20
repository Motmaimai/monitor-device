import React from 'react';
import { Button, Form, Input, Select, Upload } from 'antd';

import useLanguage from '@/locale/useLanguage';
import { UploadOutlined } from '@ant-design/icons';

export default function ToolVersionForm() {
  const translate = useLanguage();

  return (
    <>
      <Form.Item
        name="title"
        label={translate('title')}
        rules={[
          {
            required: true,
          },
        ]}
      >
        <Input />
      </Form.Item>
      <Form.Item
        name="version"
        label={translate('version')}
        rules={[
          {
            required: true,
          },
        ]}
      >
        <Input />
      </Form.Item>
      <Form.Item
        label={translate('windows')}
        name="windows"
        rules={[
          {
            required: true,
          },
        ]}
      >
        <Select>
          <Select.Option value="windows10">{translate('windows10')}</Select.Option>
          <Select.Option value="windows7">{translate('windows7')}</Select.Option>
        </Select>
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
      <Form.Item
        name="file"
        label={translate('file')}
        valuePropName="fileList"
        getValueFromEvent={(e) => e.fileList}
      >
        <Upload action={null} beforeUpload={() => false}>
          <Button icon={<UploadOutlined />}>{translate('click_to_upload')}</Button>
        </Upload>
      </Form.Item>
    </>
  );
}
