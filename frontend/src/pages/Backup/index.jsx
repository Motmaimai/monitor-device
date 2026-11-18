import { useCallback, useEffect, useState } from 'react';
import {
  Alert,
  Button,
  Descriptions,
  Drawer,
  Empty,
  Modal,
  Result,
  Select,
  Space,
  Statistic,
  Table,
  Tabs,
  Tag,
  Typography,
  message,
} from 'antd';
import {
  CloudServerOutlined,
  DatabaseOutlined,
  ImportOutlined,
  ReloadOutlined,
  RollbackOutlined,
  SettingOutlined,
} from '@ant-design/icons';
import { useSelector } from 'react-redux';
import { selectAuth } from '@/redux/auth/selectors';
import { MonitorLayout } from '@/layout';
import useLanguage from '@/locale/useLanguage';
import BackupSchedule from './BackupSchedule';
import { backupApi, errorText } from './api';
import './style.css';
const date = (value) => (value ? new Date(value).toLocaleString() : '-');
const size = (bytes) =>
  !bytes
    ? '0 B'
    : bytes < 1048576
    ? `${(bytes / 1024).toFixed(1)} KB`
    : bytes < 1073741824
    ? `${(bytes / 1048576).toFixed(1)} MB`
    : `${(bytes / 1073741824).toFixed(2)} GB`;
const colors = {
  completed: 'success',
  failed: 'error',
  interrupted: 'warning',
  queued: 'default',
  archiving: 'processing',
  verifying: 'processing',
  purging: 'orange',
  running: 'processing',
};
export function BackupWorkspace({ initialTab = 'archives', embedded = false }) {
  const t = useLanguage(),
    { current } = useSelector(selectAuth);
  const allowed = ['admin', 'staffAdmin'].includes(current?.role);
  const [tab, setTab] = useState(initialTab),
    [kind, setKind] = useState(undefined);
  const [page, setPage] = useState(1),
    [items, setItems] = useState(20);
  const [data, setData] = useState({ result: [], pagination: {}, active: null });
  const [loading, setLoading] = useState(false),
    [error, setError] = useState(''),
    [revision, setRevision] = useState(0);
  const [pending, setPending] = useState(false),
    [selectedId, setSelectedId] = useState(null);
  const [action, setAction] = useState(null);
  const refresh = useCallback(() => setRevision((v) => v + 1), []);
  useEffect(() => {
    if (!allowed) return;
    const controller = new AbortController();
    setLoading(true);
    backupApi(
      'get',
      'list',
      undefined,
      { page, items, ...(kind ? { kind } : {}) },
      controller.signal
    )
      .then((result) => {
        setData(result);
        setError('');
      })
      .catch((err) => {
        if (err.code !== 'ERR_CANCELED') setError(errorText(err));
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [allowed, kind, page, items, revision]);
  useEffect(() => {
    if (!data.active) return;
    const timer = setInterval(refresh, 4000);
    return () => clearInterval(timer);
  }, [data.active, refresh]);
  const execute = async () => {
    setPending(true);
    try {
      const path = action.type === 'run' ? 'run' : `${action.type}/${action.record._id}`;
      await backupApi('post', path, action.type === 'run' ? { kind: action.kind } : {});
      message.success(t('backup_operation_started'));
      if (action.type === 'run') {
        setKind(action.kind);
        setPage(1);
      }
      setAction(null);
      setTab('archives');
      refresh();
    } catch (err) {
      message.error(errorText(err));
      refresh();
    } finally {
      setPending(false);
    }
  };
  const selected = data.result.find((record) => record._id === selectedId);
  const status = (state) => <Tag color={colors[state]}>{t('backup_status_' + state)}</Tag>;
  if (!allowed) return <Result status="403" title="403" subTitle={t('backup_restricted')} />;
  const columns = [
    {
      title: t('backup_archive'),
      key: 'archive',
      width: 260,
      render: (_, record) => (
        <>
          <Button type="link" className="backup-name" onClick={() => setSelectedId(record._id)}>
            {record.legacyName || record.kind}
          </Button>
          <div className="backup-muted">{date(record.created)}</div>
          <Typography.Text type="secondary" className="backup-short-id">
            {record._id.slice(0, 8)} ·{' '}
            {record.format.startsWith('legacy') ? t('backup_legacy') : 'EJSON / GZIP'}
          </Typography.Text>
        </>
      ),
    },
    {
      title: t('backup_scope'),
      key: 'scope',
      width: 200,
      render: (_, record) => (
        <>
          <Tag>{record.kind}</Tag>
          <div className="backup-muted">
            {record.cutoff
              ? `${t('backup_before')} ${date(record.cutoff)}`
              : t('backup_legacy_scope')}
          </div>
        </>
      ),
    },
    {
      title: t('backup_records'),
      key: 'count',
      width: 150,
      render: (_, record) => (
        <>
          <strong>{record.count?.toLocaleString() ?? '-'}</strong>
          <div className="backup-muted">{size(record.bytes)}</div>
          {!!record.purged && (
            <div className="backup-muted">
              {t('backup_purged')}: {record.purged.toLocaleString()}
            </div>
          )}
        </>
      ),
    },
    {
      title: t('backup_state'),
      key: 'status',
      width: 190,
      render: (_, record) => (
        <>
          {status(record.status)}
          {record.verified && (
            <div>
              <Tag color="green">{t('backup_verified')}</Tag>
            </div>
          )}
          {record.restore && (
            <div className="backup-restore-state">
              {t('backup_restore')}: {status(record.restore.status)}
              <span className="backup-muted">
                {record.restore.processed?.toLocaleString() || 0}/
                {record.count?.toLocaleString() || 0}
              </span>
            </div>
          )}
        </>
      ),
    },
    {
      title: t('backup_actions'),
      key: 'actions',
      width: 170,
      render: (_, record) => (
        <Space direction="vertical" size={4}>
          <Button size="small" onClick={() => setSelectedId(record._id)}>
            {t('backup_details')}
          </Button>
          {record.format.startsWith('legacy') ? (
            <Button
              size="small"
              icon={<ImportOutlined />}
              disabled={!!data.active}
              onClick={() => setAction({ type: 'import', record })}
            >
              {t('backup_import')}
            </Button>
          ) : (
            <Button
              size="small"
              icon={<RollbackOutlined />}
              disabled={!!data.active || !record.verified}
              onClick={() => setAction({ type: 'restore', record })}
            >
              {t('backup_restore')}
            </Button>
          )}
        </Space>
      ),
    },
  ];
  const archives = (
    <>
      <div className="backup-toolbar">
        <Space wrap>
          <Select
            allowClear
            placeholder={t('backup_all_types')}
            value={kind}
            aria-label={t('backup_all_types')}
            onChange={(value) => {
              setKind(value);
              setPage(1);
            }}
            options={['DeviceHistory', 'AuditLog'].map((value) => ({ value, label: value }))}
          />
          <span className="backup-muted">{t('backup_restore_hint')}</span>
        </Space>
        <Space wrap>
          {['DeviceHistory', 'AuditLog'].map((type) => (
            <Button
              key={type}
              disabled={!!data.active}
              icon={<DatabaseOutlined />}
              onClick={() => setAction({ type: 'run', kind: type })}
            >
              {t('backup_run')} {type}
            </Button>
          ))}
        </Space>
      </div>
      <Table
        columns={columns}
        rowKey="_id"
        dataSource={data.result}
        loading={loading}
        scroll={{ x: 1000 }}
        locale={{ emptyText: <Empty description={t('backup_empty')} /> }}
        pagination={{
          current: page,
          pageSize: items,
          total: data.pagination.count,
          showSizeChanger: true,
          pageSizeOptions: [20, 50, 100],
        }}
        onChange={(pagination) => {
          setPage(pagination.current);
          setItems(pagination.pageSize);
        }}
      />
    </>
  );
  return (
    <div className={`backup-workspace ${embedded ? 'backup-embedded' : ''}`}>
      <div className="backup-header">
        <div>
          <div className="backup-eyebrow">
            <CloudServerOutlined /> {t('backup_eyebrow')}
          </div>
          <h1>{t('backup_title')}</h1>
          <p>{t('backup_subtitle')}</p>
        </div>
        <Button icon={<ReloadOutlined />} loading={loading} onClick={refresh}>
          {t('refresh')}
        </Button>
      </div>
      {error && (
        <Alert
          showIcon
          type="error"
          message={error}
          action={<Button onClick={refresh}>{t('refresh')}</Button>}
        />
      )}
      {data.active && (
        <Alert
          showIcon
          type="info"
          message={`${t('backup_in_progress')}: ${data.active.kind} · ${t(
            'backup_operation_' + data.active.operation
          )}`}
          description={t('backup_progress_hint')}
        />
      )}
      <div className="backup-stats">
        <div>
          <Statistic title={t('backup_archive_count')} value={data.pagination.count || 0} />
        </div>
        <div>
          <Statistic title={t('backup_policy')} value={t('backup_monthly_tag')} />
        </div>
        <div>
          <Statistic title={t('backup_storage_policy')} value="GZIP + SHA-256" />
        </div>
      </div>
      <div className="backup-panel">
        <Tabs
          activeKey={tab}
          onChange={setTab}
          items={[
            {
              key: 'archives',
              label: (
                <>
                  <DatabaseOutlined /> {t('backup_archive_list')}
                </>
              ),
              children: archives,
            },
            {
              key: 'schedule',
              label: (
                <>
                  <SettingOutlined /> {t('backup_schedule_tab')}
                </>
              ),
              children: <BackupSchedule busy={!!data.active} onSaved={refresh} />,
            },
          ]}
        />
      </div>
      <Modal
        open={!!action}
        title={t(
          action?.type === 'restore'
            ? 'backup_restore_confirm'
            : action?.type === 'import'
            ? 'backup_import_confirm'
            : 'backup_run_confirm'
        )}
        onCancel={() => {
          if (!pending) setAction(null);
        }}
        onOk={execute}
        confirmLoading={pending}
        okText={t(
          action?.type === 'restore'
            ? 'backup_restore'
            : action?.type === 'import'
            ? 'backup_import'
            : 'backup_run'
        )}
        cancelText={t('cancel')}
      >
        <p>
          {t(
            action?.type === 'restore'
              ? 'backup_restore_confirm_hint'
              : action?.type === 'import'
              ? 'backup_import_hint'
              : 'backup_run_confirm_hint'
          )}
        </p>
        <Tag>{action?.kind || action?.record?.kind}</Tag>
        {action?.record && (
          <p className="backup-muted">{action.record.legacyName || action.record._id}</p>
        )}
      </Modal>
      <Drawer
        open={!!selectedId}
        onClose={() => setSelectedId(null)}
        title={t('backup_details')}
        width={720}
      >
        {selected ? (
          <Space direction="vertical" size="large" style={{ width: '100%' }}>
            {selected.error && <Alert type="warning" showIcon message={selected.error} />}
            <Descriptions
              bordered
              column={1}
              size="small"
              items={[
                ['backup_archive', selected._id],
                ['backup_scope', selected.kind],
                ['backup_state', status(selected.status)],
                ['backup_created', date(selected.created)],
                ['backup_before', date(selected.cutoff)],
                ['backup_records', selected.count ?? '-'],
                ['backup_size', size(selected.bytes)],
                ['backup_purged', selected.purged || 0],
                ['backup_retained', selected.retained || 0],
                [
                  'backup_checksum',
                  <Typography.Text
                    key="sha"
                    copyable={!!selected.sha256}
                    style={{ wordBreak: 'break-all' }}
                  >
                    {selected.sha256 || '-'}
                  </Typography.Text>,
                ],
                ['backup_format', selected.format],
                ['backup_created_by', selected.actor?.username || t('backup_automatic')],
              ].map(([label, children]) => ({ key: label, label: t(label), children }))}
            />
            {selected.legacyName && (
              <Alert type="info" showIcon message={t('backup_import_hint')} />
            )}
            {selected.restore && (
              <div>
                <h3>{t('backup_restore_result')}</h3>
                <Descriptions
                  column={1}
                  bordered
                  size="small"
                  items={[
                    ['backup_state', status(selected.restore.status)],
                    ['backup_inserted', selected.restore.inserted || 0],
                    ['backup_skipped', selected.restore.skipped || 0],
                    ['backup_created', date(selected.restore.startedAt)],
                    ['backup_completed_at', date(selected.restore.completedAt)],
                  ].map(([label, children]) => ({ key: label, label: t(label), children }))}
                />
                {selected.restore.error && <Alert type="error" message={selected.restore.error} />}
              </div>
            )}
          </Space>
        ) : (
          <Empty description={t('backup_select_again')} />
        )}
      </Drawer>
    </div>
  );
}
export default function BackupPage() {
  return (
    <MonitorLayout>
      <BackupWorkspace />
    </MonitorLayout>
  );
}
