import { UploadOutlined } from '@ant-design/icons';
import { Form, Upload, Button, message } from 'antd';
import useLanguage from '@/locale/useLanguage';
export default function SettingsImageUpload({ maxMB = 2, svg = false, required = false }) {
  const t = useLanguage();
  const beforeUpload = (file) => {
    const types = ['image/jpeg', 'image/png', ...(svg ? ['image/svg+xml'] : [])];
    if (!types.includes(file.type)) {
      message.error(t('workspace_image_type'));
      return Upload.LIST_IGNORE;
    }
    if (file.size > maxMB * 1024 * 1024) {
      message.error(`${t('workspace_image_max')} ${maxMB} MB`);
      return Upload.LIST_IGNORE;
    }
    return false;
  };
  return (
    <Form.Item
      name="file"
      label={t('workspace_image_file')}
      valuePropName="fileList"
      getValueFromEvent={(event) => event?.fileList}
      rules={
        required
          ? [{ required: true, type: 'array', min: 1, message: t('workspace_choose_image') }]
          : []
      }
      extra={`${svg ? 'PNG, JPG, SVG' : 'PNG, JPG'} · ${t('workspace_image_max')} ${maxMB} MB`}
    >
      <Upload
        beforeUpload={beforeUpload}
        accept={svg ? 'image/png,image/jpeg,image/svg+xml' : 'image/png,image/jpeg'}
        maxCount={1}
        listType="picture"
      >
        <Button icon={<UploadOutlined />}>{t('workspace_choose_image')}</Button>
      </Upload>
    </Form.Item>
  );
}
