import useLanguage from '@/locale/useLanguage';
import { Form, Input } from 'antd';

export default function ClientToolSettingForm() {
  const translate = useLanguage();
  return (
    <>
      <Form.Item
        label={translate('backup_device_history')}
        name="backup_device_history"
        rules={[
          {
            required: true,
          },
        ]}
      >
        <Input autoComplete="off" />
      </Form.Item>
      <Form.Item
        label={translate('backup_audit_log')}
        name="backup_audit_log"
        rules={[
          {
            required: true,
          },
        ]}
      >
        <Input autoComplete="off" />
      </Form.Item>
      <Form.Item
        label={translate('tracking_device')}
        name="tracking_device"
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
