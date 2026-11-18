import useLanguage from '@/locale/useLanguage';
import { Form, Input } from 'antd';
export default function ClientToolSettingForm() {
  const t = useLanguage();
  return (
    <>
      <Form.Item
        label={t('client-password')}
        name="client_password"
        rules={[{ required: true }]}
        extra={t('workspace_client_password_hint')}
      >
        <Input.Password autoComplete="new-password" />
      </Form.Item>
      <Form.Item
        label={t('password-device')}
        name="password_device"
        rules={[{ required: true }]}
        extra={t('workspace_device_password_hint')}
      >
        <Input.Password autoComplete="new-password" />
      </Form.Item>
    </>
  );
}
