import { Divider, Form, Input, Select, Space } from 'antd';
import { MinusCircleOutlined, PlusOutlined, UploadOutlined } from '@ant-design/icons';
import { message, Upload, Button } from 'antd';

import useLanguage from '@/locale/useLanguage';
import { useState } from 'react';
import AutoCompleteAsync from '@/components/AutoCompleteAsync';

const beforeUpload = (file) => {
  const isJpgOrPng = file.type === 'image/jpeg' || file.type === 'image/png';
  if (!isJpgOrPng) {
    message.error('You can only upload JPG/PNG file!');
  }
  const isLt2M = file.size / 1024 / 1024 < 2;
  if (!isLt2M) {
    message.error('Image must smaller than 2MB!');
  }
  return isJpgOrPng && isLt2M;
};

export default function AdminForm({ isUpdateForm = false }) {
  const translate = useLanguage();
  const [role, setRole] = useState();
  const handlerChangeRole = (value) => {
    setRole(value);
  };
  return (
    <>
      {' '}
      <Form.Item
        label={translate('username')}
        name="username"
        rules={[
          {
            required: true,
          },
        ]}
      >
        <Input autoComplete="off" />
      </Form.Item>
      <Form.Item
        label={translate('first_name')}
        name="name"
        rules={[
          {
            required: true,
          },
        ]}
      >
        <Input autoComplete="off" />
      </Form.Item>
      <Form.Item
        label={translate('last_name')}
        name="surname"
        rules={[
          {
            required: true,
          },
        ]}
      >
        <Input autoComplete="off" />
      </Form.Item>
      <Form.Item
        label={translate('email')}
        name="email"
        rules={[
          {
            required: true,
          },
          {
            type: 'email',
          },
        ]}
      >
        <Input autoComplete="off" />
      </Form.Item>
      {!isUpdateForm && (
        <Form.Item
          label={translate('Password')}
          name="password"
          rules={[
            {
              required: true,
            },
          ]}
        >
          <Input.Password autoComplete="new-password" />
        </Form.Item>
      )}
      <Form.Item
        label={translate('Role')}
        name="role"
        rules={[
          {
            required: true,
          },
        ]}
      >
        <Select onChange={handlerChangeRole}>
          <Select.Option value="admin">{translate('admin_super_admin')}</Select.Option>
          <Select.Option value="staffAdmin">{translate('staff_admin_crud')}</Select.Option>
          <Select.Option value="staff">{translate('staff_cru')}</Select.Option>
          <Select.Option value="createOnly">{translate('create_and_read_only')}</Select.Option>
          <Select.Option value="readOnly">{translate('read_only')}</Select.Option>
          <Select.Option value="tracker">{translate('tracker')}</Select.Option>
        </Select>
      </Form.Item>
      <Divider orientation="left">{translate('ip_access')}</Divider>
      <Form.List name="access">
        {(fields, { add, remove }) => (
          <>
            {fields.map(({ key, name, ...restField }) => (
              <Space key={key} style={{ display: 'flex', marginBottom: 8 }} align="baseline">
                <Form.Item
                  {...restField}
                  name={[name, 'ip4']}
                  rules={[{ required: true, message: 'Missing Ip Address' }]}
                >
                  <Input placeholder="Ip Address" />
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
      {role === 'tracker' ? (
        <>
          <Divider orientation="left">{translate('option')}</Divider>
          <Form.Item label={translate('factory')} name={['option', 'factory']}>
            <AutoCompleteAsync entity={'factory'} displayLabels={['name']} searchFields={'name'} />
          </Form.Item>
          <Form.Item label={translate('part')} name={['option', 'part']}>
            <AutoCompleteAsync entity={'part'} displayLabels={['name']} searchFields={'name'} />
          </Form.Item>
        </>
      ) : (
        <></>
      )}
      <Form.Item
        name="file"
        label={translate('Photo')}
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
