import { useEffect, useRef, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { settingsAction } from '@/redux/settings/actions';
import { selectSettings } from '@/redux/settings/selectors';
import { Alert, Button, Form, Space, Spin } from 'antd';
import { SaveOutlined, CheckCircleOutlined, EditOutlined } from '@ant-design/icons';
import { useSettingsDraft } from '@/components/SettingsWorkspace/draft';
import useLanguage from '@/locale/useLanguage';
export default function UpdateSettingForm({ config, children, withUpload, uploadSettingKey }) {
  const { entity, settingsCategory } = config;
  const dispatch = useDispatch(),
    { result, isLoading } = useSelector(selectSettings);
  const t = useLanguage(),
    [form] = Form.useForm();
  const [dirty, setDirty] = useState(false),
    [saving, setSaving] = useState(false),
    [error, setError] = useState(false);
  const dirtyRef = useRef(false),
    baseline = useRef({});
  const { setDirty: setWorkspaceDirty } = useSettingsDraft();
  useEffect(() => {
    baseline.current = result[settingsCategory] || {};
    if (!dirtyRef.current) {
      form.resetFields();
      form.setFieldsValue(baseline.current);
    }
  }, [result, settingsCategory, form]);
  useEffect(() => () => setWorkspaceDirty(false), [setWorkspaceDirty]);
  const changeDirty = (value) => {
    dirtyRef.current = value;
    setDirty(value);
    setWorkspaceDirty(value);
  };
  const reset = () => {
    form.resetFields();
    form.setFieldsValue(baseline.current);
    changeDirty(false);
    setError(false);
  };
  const onSubmit = async (values) => {
    setSaving(true);
    setError(false);
    try {
      const payload = { ...values };
      const outcome = withUpload
        ? await dispatch(
            settingsAction.upload({
              entity,
              settingKey: uploadSettingKey,
              jsonData: { file: payload.file?.[0]?.originFileObj },
            })
          )
        : await dispatch(
            settingsAction.updateMany({
              entity,
              jsonData: {
                settings: Object.entries(payload)
                  .filter(([, value]) => value !== undefined)
                  .map(([settingKey, settingValue]) => ({
                    settingKey,
                    settingValue:
                      typeof settingValue === 'string' && !/password|secret|token/i.test(settingKey)
                        ? settingValue.trim()
                        : settingValue,
                  })),
              },
            })
          );
      if (outcome?.success) reset();
      else setError(true);
    } catch {
      setError(true);
    } finally {
      setSaving(false);
    }
  };
  return (
    <Spin spinning={isLoading && !saving}>
      <Form
        form={form}
        layout="vertical"
        onFinish={onSubmit}
        onValuesChange={() => changeDirty(true)}
        disabled={saving}
      >
        <div className="settings-panel-body">
          {error && (
            <Alert
              className="settings-inline-alert"
              type="error"
              showIcon
              message={t('workspace_save_error')}
            />
          )}
          {children}
        </div>
        <div className="settings-form-footer">
          <span className="settings-form-hint">
            {dirty ? <EditOutlined /> : <CheckCircleOutlined />}
            {t(dirty ? 'workspace_unsaved' : 'workspace_up_to_date')}
          </span>
          <Space>
            <Button onClick={reset} disabled={!dirty || saving}>
              {t('cancel')}
            </Button>
            <Button
              type="primary"
              htmlType="submit"
              icon={<SaveOutlined />}
              loading={saving}
              disabled={!dirty}
            >
              {t('save')}
            </Button>
          </Space>
        </div>
      </Form>
    </Spin>
  );
}
