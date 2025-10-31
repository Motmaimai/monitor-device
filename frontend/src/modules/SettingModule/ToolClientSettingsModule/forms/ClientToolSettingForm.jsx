import useLanguage from '@/locale/useLanguage';
import { Form, Input } from 'antd';

export default function ClientToolSettingForm() {
  const translate = useLanguage();
  return (
    <>
      <Form.Item
        label={translate('client-password')}
        name="client_password"
        rules={[
          {
            required: true,
          },
        ]}
      >
        <Input autoComplete="off" />
      </Form.Item>
    </>
  );
}
