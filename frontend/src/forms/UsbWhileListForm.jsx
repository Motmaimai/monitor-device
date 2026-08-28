import React from 'react';
import { Divider, Form, Input, Switch } from 'antd';

import useLanguage from '@/locale/useLanguage';

export default function UsbWhileListForm() {
  const translate = useLanguage();

  return (
    <>
      <Form.Item
        name="name"
        label={translate('name') || 'Tên thiết bị'}
        rules={[
          {
            required: true,
            message: 'Vui lòng nhập tên thiết bị',
          },
        ]}
      >
        <Input placeholder="Nhập tên hoặc mô tả USB" />
      </Form.Item>

      <Form.Item
        name="vendorId"
        label="Vendor ID (VID)"
        rules={[
          {
            required: true,
            message: 'Vui lòng nhập Vendor ID',
          },
        ]}
      >
        <Input placeholder="Ví dụ: 0781" />
      </Form.Item>

      <Form.Item
        name="productId"
        label="Product ID (PID)"
        rules={[
          {
            required: true,
            message: 'Vui lòng nhập Product ID',
          },
        ]}
      >
        <Input placeholder="Ví dụ: 5567" />
      </Form.Item>

      <Form.Item
        name="serialNumber"
        label="Serial Number / Instance ID"
        rules={[
          {
            required: false,
          },
        ]}
      >
        <Input placeholder="Không bắt buộc (Dùng cho định danh sâu)" />
      </Form.Item>
      
      <Form.Item
        name="note"
        label={translate('note') || 'Ghi chú'}
        rules={[
          {
            required: false,
          },
        ]}
      >
        <Input.TextArea placeholder="Ghi chú chi tiết về thiết bị..." />
      </Form.Item>

      <Divider />
      <Form.Item name="isCheck" label={translate('is_check') || 'Bật kiểm tra'} valuePropName="checked">
        <Switch defaultChecked />
      </Form.Item>
    </>
  );
}