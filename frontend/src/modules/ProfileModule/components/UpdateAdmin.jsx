import { useEffect, useState } from 'react';
import { Alert, Avatar, Button, Form, Input, Space } from 'antd';
import { SaveOutlined } from '@ant-design/icons';
import { useDispatch, useSelector } from 'react-redux';
import { useProfileContext } from '@/context/profileContext';
import { useSettingsDraft } from '@/components/SettingsWorkspace/draft';
import SettingsImageUpload from '@/components/SettingsWorkspace/ImageUpload';
import { updateProfile } from '@/redux/auth/actions';
import { selectCurrentAdmin } from '@/redux/auth/selectors';
import { BASE_URL } from '@/config/serverApiConfig';
import useLanguage from '@/locale/useLanguage';
export default function UpdateAdmin() {
  const t = useLanguage(),
    dispatch = useDispatch(),
    user = useSelector(selectCurrentAdmin);
  const { profileContextAction } = useProfileContext(),
    { setDirty } = useSettingsDraft();
  const [form] = Form.useForm();
  const [saving, setSaving] = useState(false),
    [error, setError] = useState(false);
  useEffect(() => {
    form.setFieldsValue({ name: user?.name, surname: user?.surname, email: user?.email });
  }, [form, user]);
  useEffect(() => () => setDirty(false), [setDirty]);
  const cancel = () => {
    form.resetFields();
    setDirty(false);
    profileContextAction.updatePanel.close();
  };
  const submit = async (values) => {
    setSaving(true);
    setError(false);
    try {
      const jsonData = {
        name: values.name.trim(),
        surname: values.surname.trim(),
        email: values.email.trim(),
      };
      if (values.file?.[0]?.originFileObj) jsonData.file = values.file[0].originFileObj;
      const result = await dispatch(updateProfile({ entity: 'profile', id: user._id, jsonData }));
      if (result?.success) {
        setDirty(false);
        profileContextAction.updatePanel.close();
      } else setError(true);
    } catch {
      setError(true);
    } finally {
      setSaving(false);
    }
  };
  return (
    <section className="settings-panel">
      <div className="settings-panel-heading">
        <div>
          <h2>{t('workspace_edit_profile')}</h2>
          <p>{t('workspace_profile_edit_hint')}</p>
        </div>
      </div>
      <Form
        form={form}
        layout="vertical"
        onFinish={submit}
        onValuesChange={() => setDirty(true)}
        disabled={saving}
      >
        <div className="settings-panel-body">
          {error && (
            <Alert
              showIcon
              type="error"
              className="settings-inline-alert"
              message={t('workspace_save_error')}
            />
          )}
          <div className="profile-preview-row">
            <Avatar size={64} src={user?.photo ? BASE_URL + user.photo : undefined}>
              {user?.name?.slice(0, 1).toUpperCase()}
            </Avatar>
            <span className="settings-muted">{t('workspace_photo_hint')}</span>
          </div>
          <div className="profile-form-grid">
            <Form.Item
              name="name"
              label={t('first_name')}
              rules={[{ required: true, whitespace: true, max: 128 }]}
            >
              <Input autoComplete="given-name" />
            </Form.Item>
            <Form.Item
              name="surname"
              label={t('last_name')}
              rules={[{ required: true, whitespace: true, max: 128 }]}
            >
              <Input autoComplete="family-name" />
            </Form.Item>
            <Form.Item
              name="email"
              className="profile-full-width"
              label={t('email')}
              rules={[{ required: true }, { type: 'email' }]}
            >
              <Input autoComplete="email" />
            </Form.Item>
            <div className="profile-full-width">
              <SettingsImageUpload />
            </div>
          </div>
        </div>
        <div className="settings-form-footer">
          <span className="settings-form-hint">{t('workspace_role_managed')}</span>
          <Space>
            <Button disabled={saving} onClick={cancel}>
              {t('cancel')}
            </Button>
            <Button type="primary" htmlType="submit" loading={saving} icon={<SaveOutlined />}>
              {t('save')}
            </Button>
          </Space>
        </div>
      </Form>
    </section>
  );
}
