import { useEffect, useState } from 'react';
import { Alert, Form, Input, Modal } from 'antd';
import { useSelector } from 'react-redux';
import { useProfileContext } from '@/context/profileContext';
import { request } from '@/request';
import { selectCurrentAdmin } from '@/redux/auth/selectors';
import useLanguage from '@/locale/useLanguage';
export default function PasswordModal() {
  const t = useLanguage(),
    user = useSelector(selectCurrentAdmin);
  const { state, profileContextAction } = useProfileContext();
  const [form] = Form.useForm(),
    [saving, setSaving] = useState(false),
    [error, setError] = useState(false);
  const open = state.passwordModal.isOpen;
  useEffect(() => {
    if (!open) {
      form.resetFields();
      setError(false);
    }
  }, [open, form]);
  const submit = async ({ password }) => {
    setSaving(true);
    setError(false);
    try {
      const result = await request.patch({
        entity: 'admin/password-update/' + user._id,
        jsonData: { password },
      });
      if (result?.success) {
        form.resetFields();
        profileContextAction.modal.close();
      } else setError(true);
    } catch {
      setError(true);
    } finally {
      setSaving(false);
    }
  };
  return (
    <Modal
      className="profile-password-modal"
      title={t('Update Password')}
      open={open}
      onCancel={() => {
        if (!saving) profileContextAction.modal.close();
      }}
      onOk={() => form.submit()}
      confirmLoading={saving}
      okText={t('update')}
      cancelText={t('cancel')}
      maskClosable={!saving}
      closable={!saving}
      forceRender
    >
      <Alert
        showIcon
        type={error ? 'error' : 'info'}
        message={t(error ? 'workspace_save_error' : 'workspace_password_hint')}
      />
      <Form form={form} layout="vertical" onFinish={submit} disabled={saving} preserve={false}>
        <Form.Item
          label={t('New Password')}
          name="password"
          rules={[{ required: true, min: 8 }]}
          hasFeedback
        >
          <Input.Password autoComplete="new-password" />
        </Form.Item>
        <Form.Item
          label={t('Confirm Password')}
          name="repassword"
          dependencies={['password']}
          hasFeedback
          rules={[
            { required: true },
            ({ getFieldValue }) => ({
              validator: (_, value) =>
                !value || getFieldValue('password') === value
                  ? Promise.resolve()
                  : Promise.reject(new Error(t('workspace_password_mismatch'))),
            }),
          ]}
        >
          <Input.Password autoComplete="new-password" />
        </Form.Item>
      </Form>
    </Modal>
  );
}
