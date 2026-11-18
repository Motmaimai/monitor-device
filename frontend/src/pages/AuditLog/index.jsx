import { useEffect, useState } from 'react';
import {
  Alert,
  Button,
  DatePicker,
  Descriptions,
  Drawer,
  Empty,
  Form,
  Input,
  Result,
  Segmented,
  Select,
  Space,
  Statistic,
  Table,
  Tag,
  Typography,
  message,
} from 'antd';
import { AuditOutlined, DownloadOutlined, ReloadOutlined, SearchOutlined } from '@ant-design/icons';
import axios from 'axios';
import dayjs from 'dayjs';
import { useSearchParams } from 'react-router-dom';
import { useSelector } from 'react-redux';
import { selectAuth } from '@/redux/auth/selectors';
import { API_BASE_URL } from '@/config/serverApiConfig';
import { MonitorLayout } from '@/layout';
import useLanguage from '@/locale/useLanguage';
import './style.css';
const colors = {
  success: 'success',
  failure: 'error',
  denied: 'warning',
  interrupted: 'orange',
  legacy: 'default',
};
const api = (method, path, params, signal, responseType) =>
  axios.request({
    method,
    url: API_BASE_URL + 'audit-log/' + path,
    params,
    signal,
    responseType,
    headers: { token: window.localStorage.getItem('token') },
    withCredentials: true,
  });
const date = (value) => (value ? new Date(value).toLocaleString() : '-');
const value = (data) =>
  data == null ? '-' : typeof data === 'object' ? JSON.stringify(data, null, 2) : String(data);
export default function AuditLog() {
  const t = useLanguage();
  const { current } = useSelector(selectAuth);
  const allowed = ['admin', 'staffAdmin'].includes(current?.role);
  const [params, setParams] = useSearchParams();
  const [form] = Form.useForm();
  const [data, setData] = useState({ result: [], pagination: {}, summary: {} });
  const [health, setHealth] = useState(null);
  const [loading, setLoading] = useState(false),
    [exporting, setExporting] = useState(false);
  const [error, setError] = useState(''),
    [revision, setRevision] = useState(0);
  const [detail, setDetail] = useState(null),
    [detailLoading, setDetailLoading] = useState(false);
  useEffect(() => {
    form.resetFields();
    form.setFieldsValue(Object.fromEntries(params));
  }, [params, form]);
  useEffect(() => {
    if (!allowed) return;
    const controller = new AbortController();
    setLoading(true);
    setError('');
    Promise.all([
      api('get', 'list', Object.fromEntries(params), controller.signal),
      api('get', 'health', {}, controller.signal),
    ])
      .then(([list, status]) => {
        setData(list.data);
        setHealth(status.data.result);
      })
      .catch((err) => {
        if (err.code !== 'ERR_CANCELED') setError(err.response?.data?.message || err.message);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [allowed, params, revision]);
  const submit = (values) => {
    const next = {
      view: params.get('view') || 'activity',
      page: '1',
      items: params.get('items') || '20',
    };
    for (const key of ['q', 'actor', 'action', 'outcome', 'from', 'to']) {
      const entry = values[key] ?? (['from', 'to'].includes(key) ? params.get(key) : undefined);
      if (entry) next[key] = entry;
    }
    setParams(next);
  };
  const inspect = async (row) => {
    setDetail(row);
    setDetailLoading(true);
    try {
      setDetail((await api('get', 'read/' + row._id)).data.result);
    } catch (err) {
      message.error(err.response?.data?.message || err.message);
      setDetail(null);
    } finally {
      setDetailLoading(false);
    }
  };
  const download = async () => {
    setExporting(true);
    try {
      const response = await api('post', 'export', Object.fromEntries(params), undefined, 'blob');
      const url = URL.createObjectURL(response.data),
        link = document.createElement('a');
      link.href = url;
      link.download = 'audit-events.csv';
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      setRevision((v) => v + 1);
    } catch (err) {
      let text = err.message;
      if (err.response?.data?.text) {
        try {
          text = JSON.parse(await err.response.data.text()).message;
        } catch {
          /* use network message */
        }
      }
      message.error(text);
    } finally {
      setExporting(false);
    }
  };
  if (!allowed) return <Result status="403" title="403" subTitle={t('audit_restricted')} />;
  const columns = [
    { title: t('timestamp'), dataIndex: 'timestamp', width: 180, render: date },
    {
      title: t('audit_actor'),
      key: 'actor',
      width: 180,
      render: (_, row) => (
        <>
          <strong>{row.user?.name || row.user?.username || t('audit_unverified')}</strong>
          <div className="audit-muted">
            {row.user?.username} {row.user?.role && <Tag>{row.user.role}</Tag>}
          </div>
        </>
      ),
    },
    {
      title: t('audit_action'),
      key: 'action',
      render: (_, row) => (
        <>
          <Button type="link" className="audit-event-link" onClick={() => inspect(row)}>
            {row.action}
          </Button>
          <div className="audit-muted">{row.summary}</div>
        </>
      ),
    },
    {
      title: t('audit_resource'),
      key: 'resource',
      width: 220,
      render: (_, row) => (
        <>
          <div>{row.resource?.label || row.resource?.type || '-'}</div>
          <Typography.Text
            type="secondary"
            copyable={row.resource?.id ? { text: row.resource.id } : false}
          >
            {row.resource?.id}
          </Typography.Text>
        </>
      ),
    },
    {
      title: t('audit_outcome'),
      dataIndex: 'outcome',
      width: 140,
      render: (outcome) => <Tag color={colors[outcome]}>{t('audit_' + outcome)}</Tag>,
    },
    { title: 'IP', dataIndex: ['request', 'ip'], width: 150 },
  ];
  return (
    <MonitorLayout>
      <div className="audit-workspace">
        <div className="audit-header">
          <div>
            <div className="audit-eyebrow">
              <AuditOutlined /> {t('audit_control')}
            </div>
            <h1>{t('audit_title')}</h1>
            <p>{t('audit_subtitle')}</p>
          </div>
          <Space wrap>
            <Button
              icon={<ReloadOutlined />}
              onClick={() => setRevision((v) => v + 1)}
              loading={loading}
            >
              {t('refresh')}
            </Button>
            <Button icon={<DownloadOutlined />} onClick={download} loading={exporting}>
              {t('audit_export')}
            </Button>
          </Space>
        </div>
        {error && (
          <Alert
            showIcon
            type="error"
            message={error}
            action={<Button onClick={() => setRevision((v) => v + 1)}>{t('refresh')}</Button>}
          />
        )}
        {health?.degraded && (
          <Alert
            type="warning"
            showIcon
            message={t('audit_degraded')}
            description={`${t('audit_pending')}: ${health.pending}. ${
              health.lastError || health.spoolError || ''
            }`}
          />
        )}
        <div className="audit-stats">
          {[
            ['total', data.pagination.count || 0],
            ['success', data.summary.success || 0],
            ['failure', (data.summary.failure || 0) + (data.summary.interrupted || 0)],
            ['denied', data.summary.denied || 0],
          ].map(([key, count]) => (
            <div key={key} className={'audit-stat audit-stat-' + key}>
              <Statistic title={t('audit_' + key)} value={count} />
            </div>
          ))}
        </div>
        <section className="audit-panel">
          <div className="audit-panel-heading">
            <Segmented
              value={params.get('view') || 'activity'}
              options={['activity', 'legacy', 'all'].map((v) => ({
                value: v,
                label: t('audit_view_' + v),
              }))}
              onChange={(view) => setParams({ ...Object.fromEntries(params), view, page: '1' })}
            />
            <span className="audit-muted">{t('audit_default_range')}</span>
          </div>
          <Form form={form} onFinish={submit} className="audit-filters" layout="vertical">
            <Form.Item name="q" label={t('search')}>
              <Input allowClear prefix={<SearchOutlined />} placeholder={t('audit_search_hint')} />
            </Form.Item>
            <Form.Item name="actor" label={t('audit_actor')}>
              <Input allowClear placeholder={t('username')} />
            </Form.Item>
            <Form.Item name="action" label={t('audit_action')}>
              <Input allowClear placeholder="factory.update" />
            </Form.Item>
            <Form.Item name="outcome" label={t('audit_outcome')}>
              <Select
                allowClear
                placeholder={t('audit_view_all')}
                options={['success', 'failure', 'denied', 'interrupted'].map((v) => ({
                  value: v,
                  label: t('audit_' + v),
                }))}
              />
            </Form.Item>
            <Form.Item label={t('audit_range')}>
              <DatePicker.RangePicker
                showTime
                value={
                  params.get('from') && params.get('to')
                    ? [dayjs(params.get('from')), dayjs(params.get('to'))]
                    : null
                }
                onChange={(dates) => {
                  const next = { ...Object.fromEntries(params), page: '1' };
                  delete next.from;
                  delete next.to;
                  if (dates) {
                    next.from = dates[0].toISOString();
                    next.to = dates[1].toISOString();
                  }
                  setParams(next);
                }}
              />
            </Form.Item>
            <Space>
              <Button
                onClick={() => {
                  form.resetFields();
                  setParams({});
                }}
              >
                {t('clear')}
              </Button>
              <Button type="primary" htmlType="submit" icon={<SearchOutlined />}>
                {t('search')}
              </Button>
            </Space>
          </Form>
          {params.get('view') !== 'activity' && params.get('view') && (
            <Alert type="info" showIcon message={t('audit_legacy_hint')} />
          )}
          <Table
            columns={columns}
            rowKey="_id"
            dataSource={error ? [] : data.result}
            loading={loading}
            scroll={{ x: 1100 }}
            locale={{ emptyText: <Empty description={t('audit_empty')} /> }}
            pagination={{
              current: Number(params.get('page') || 1),
              pageSize: Number(params.get('items') || 20),
              total: data.pagination.count,
              showSizeChanger: true,
              pageSizeOptions: [20, 50, 100],
              showTotal: (n) => `${n} ${t('audit_events')}`,
            }}
            onChange={(p) =>
              setParams({
                ...Object.fromEntries(params),
                page: String(p.current),
                items: String(p.pageSize),
              })
            }
          />
          <div className="audit-storage-status">
            {health
              ? `${t('audit_pending')}: ${health.pending} · ${t('audit_last_stored')}: ${date(
                  health.lastStoredAt
                )}`
              : t('audit_health_unknown')}
          </div>
        </section>
        <Drawer
          title={t('audit_detail')}
          open={!!detail}
          onClose={() => setDetail(null)}
          width={820}
        >
          {detail && (
            <Space direction="vertical" size="large" style={{ width: '100%' }}>
              {detailLoading && <Alert type="info" message={t('loading')} />}
              {detail.legacy && <Alert type="info" message={t('audit_legacy_hint')} />}
              <Descriptions
                bordered
                column={1}
                size="small"
                items={[
                  ['audit_action', detail.action],
                  ['audit_outcome', t('audit_' + detail.outcome)],
                  ['audit_actor', detail.user?.username || t('audit_unverified')],
                  ['timestamp', date(detail.timestamp)],
                  ['audit_resource', value(detail.resource)],
                  ['audit_event_id', detail.eventId || detail._id],
                  ['audit_request_id', detail.requestId],
                  ['audit_source', detail.source],
                  ['request', value(detail.request)],
                  ['response', value(detail.response)],
                ].map(([label, content]) => ({
                  key: label,
                  label: t(label),
                  children: (
                    <Typography.Text
                      copyable={!!content}
                      style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}
                    >
                      {content || '-'}
                    </Typography.Text>
                  ),
                }))}
              />
              <div>
                <h3>{t('audit_changes')}</h3>
                <Table
                  size="small"
                  pagination={false}
                  rowKey="field"
                  scroll={{ x: 500 }}
                  dataSource={detail.changes || []}
                  locale={{ emptyText: t('audit_no_evidence') }}
                  columns={[
                    { title: t('audit_field'), dataIndex: 'field', width: 150 },
                    ...['before', 'after'].map((key) => ({
                      title: t('audit_' + key),
                      dataIndex: key,
                      render: (v) => <pre className="audit-value">{value(v)}</pre>,
                    })),
                  ]}
                />
              </div>
              {detail.metadata && (
                <div>
                  <h3>{t('audit_context')}</h3>
                  <pre className="audit-value">{value(detail.metadata)}</pre>
                </div>
              )}
            </Space>
          )}
        </Drawer>
      </div>
    </MonitorLayout>
  );
}
