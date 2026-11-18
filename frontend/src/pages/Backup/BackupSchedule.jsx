import { useEffect, useState } from 'react';
import {
  Alert,
  Button,
  Form,
  Input,
  InputNumber,
  Select,
  Skeleton,
  Space,
  Tag,
  message,
} from 'antd';
import {
  CalendarOutlined,
  ClockCircleOutlined,
  SaveOutlined,
  SafetyCertificateOutlined,
} from '@ant-design/icons';
import axios from 'axios';
import { API_BASE_URL } from '@/config/serverApiConfig';
import useLanguage from '@/locale/useLanguage';
import { useSettingsDraft } from '@/components/SettingsWorkspace/draft';
import { backupApi, errorText } from './api';
export default function BackupSchedule({ busy, onSaved }) {
  const t = useLanguage();
  const [form] = Form.useForm(),
    [tracking] = Form.useForm();
  const [config, setConfig] = useState(null),
    [error, setError] = useState('');
  const [saving, setSaving] = useState(false),
    [trackingSaving, setTrackingSaving] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [trackingDirty, setTrackingDirty] = useState(false);
  const { setDirty: setWorkspaceDirty } = useSettingsDraft();
  useEffect(() => {
    setWorkspaceDirty(dirty || trackingDirty);
  }, [dirty, trackingDirty, setWorkspaceDirty]);
  useEffect(() => () => setWorkspaceDirty(false), [setWorkspaceDirty]);
  useEffect(() => {
    const controller = new AbortController();
    backupApi('get', 'schedules', undefined, undefined, controller.signal)
      .then((data) => {
        setConfig(data.result);
        form.setFieldsValue(data.result);
        tracking.setFieldsValue({ cron: data.result.trackingCron });
      })
      .catch((err) => {
        if (err.code !== 'ERR_CANCELED') setError(errorText(err));
      });
    return () => controller.abort();
  }, [form, tracking]);
  const save = async (values) => {
    setSaving(true);
    try {
      const data = await backupApi('patch', 'schedules', values);
      setConfig(data.result);
      form.setFieldsValue(data.result);
      setDirty(false);
      message.success(t('backup_schedule_saved'));
      onSaved?.();
    } catch (err) {
      message.error(errorText(err));
    } finally {
      setSaving(false);
    }
  };
  const saveTracking = async ({ cron }) => {
    setTrackingSaving(true);
    try {
      const response = await axios.patch(
        API_BASE_URL + 'setting/updateBySettingKey/tracking_device',
        { settingValue: cron },
        { headers: { token: window.localStorage.getItem('token') }, withCredentials: true }
      );
      if (!response.data.success) throw Error(response.data.message);
      setTrackingDirty(false);
      message.success(t('backup_schedule_saved'));
    } catch (err) {
      message.error(errorText(err));
    } finally {
      setTrackingSaving(false);
    }
  };
  if (error) return <Alert type="error" showIcon message={error} />;
  if (!config) return <Skeleton active />;
  return (
    <div className="backup-schedule">
      <Alert
        showIcon
        type="info"
        message={t('backup_policy_title')}
        description={t('backup_policy_description')}
      />
      {config.warnings?.length > 0 && (
        <Alert
          showIcon
          type="warning"
          message={t('backup_legacy_schedule')}
          description={config.warnings.join(', ')}
        />
      )}
      {!config.schedulerEnabled && (
        <Alert type="info" showIcon message={t('backup_scheduler_inactive')} />
      )}
      <Form
        form={form}
        layout="vertical"
        onFinish={save}
        onValuesChange={() => setDirty(true)}
        disabled={saving || busy}
      >
        <div className="backup-schedule-zone">
          <Form.Item name="timezone" label={t('backup_timezone')} rules={[{ required: true }]}>
            <Select
              options={[
                { value: 'Asia/Bangkok', label: 'Asia/Bangkok (UTC+07:00)' },
                { value: 'Asia/Ho_Chi_Minh', label: 'Asia/Ho_Chi_Minh (UTC+07:00)' },
                { value: 'UTC', label: 'UTC (UTC+00:00)' },
              ]}
            />
          </Form.Item>
          <span className="backup-muted">{t('backup_timezone_hint')}</span>
        </div>
        <div className="backup-schedule-grid">
          {['DeviceHistory', 'AuditLog'].map((kind) => (
            <section className="backup-schedule-card" key={kind}>
              <div className="backup-card-heading">
                <CalendarOutlined />
                <div>
                  <h3>
                    {kind === 'DeviceHistory' ? t('backup_device_title') : t('backup_audit_title')}
                  </h3>
                  <span className="backup-muted">{t('backup_monthly')}</span>
                </div>
                <Tag color="blue">{t('backup_monthly_tag')}</Tag>
              </div>
              <div className="backup-time-fields">
                <Form.Item
                  name={[kind, 'day']}
                  label={t('backup_day')}
                  rules={[{ required: true, type: 'number', min: 1, max: 28 }]}
                >
                  <InputNumber min={1} max={28} precision={0} />
                </Form.Item>
                <Form.Item
                  name={[kind, 'hour']}
                  label={t('backup_hour')}
                  rules={[{ required: true, type: 'number', min: 0, max: 23 }]}
                >
                  <InputNumber min={0} max={23} precision={0} />
                </Form.Item>
                <Form.Item
                  name={[kind, 'minute']}
                  label={t('backup_minute')}
                  rules={[{ required: true, type: 'number', min: 0, max: 59 }]}
                >
                  <InputNumber min={0} max={59} precision={0} />
                </Form.Item>
              </div>
              <div className="backup-next-run">
                <ClockCircleOutlined />
                <div>
                  <span>{t('backup_next_run')}</span>
                  <strong>
                    {dirty
                      ? t('backup_save_to_preview')
                      : new Date(config[kind].nextRun).toLocaleString(undefined, {
                          timeZone: config.timezone,
                        })}
                  </strong>
                </div>
              </div>
              <div className="backup-cron-preview">
                <span>Cron</span>
                <code>{config[kind].cron}</code>
              </div>
            </section>
          ))}
        </div>
        <div className="backup-form-footer">
          <span className="backup-muted">
            <SafetyCertificateOutlined /> {t('backup_schedule_hint')}
          </span>
          <Space>
            <Button
              disabled={!dirty}
              onClick={() => {
                form.setFieldsValue(config);
                setDirty(false);
              }}
            >
              {t('cancel')}
            </Button>
            <Button
              type="primary"
              htmlType="submit"
              icon={<SaveOutlined />}
              loading={saving}
              disabled={!dirty || busy}
            >
              {t('save')}
            </Button>
          </Space>
        </div>
      </Form>
      <section className="backup-tracking">
        <div>
          <h3>{t('backup_tracking_title')}</h3>
          <p className="backup-muted">{t('backup_tracking_hint')}</p>
        </div>
        <Form
          form={tracking}
          layout="inline"
          onFinish={saveTracking}
          onValuesChange={() => setTrackingDirty(true)}
        >
          <Form.Item name="cron" rules={[{ required: true }]}>
            <Input aria-label={t('backup_tracking_title')} placeholder="0 * * * *" />
          </Form.Item>
          <Button htmlType="submit" loading={trackingSaving}>
            {t('save')}
          </Button>
        </Form>
      </section>
    </div>
  );
}
