import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Alert,
  Button,
  DatePicker,
  Drawer,
  Empty,
  Input,
  Pagination,
  Segmented,
  Select,
  Skeleton,
  Space,
  Table,
  Tag,
  Tooltip,
} from 'antd';
import {
  AppstoreOutlined,
  ArrowRightOutlined,
  ClockCircleOutlined,
  DesktopOutlined,
  DownloadOutlined,
  HistoryOutlined,
  ReloadOutlined,
  SearchOutlined,
} from '@ant-design/icons';
import { request } from '@/request';
import useLanguage from '@/locale/useLanguage';
import { formatBytes, formatDateTime, primaryInterface } from '@/utils/format';
import SystemInfo from '@/components/System/SystemInfo';
import { compareSnapshots, snapshotId, snapshotSoftware, snapshotTime } from './snapshotDiff.mjs';
import './history.css';

const PAGE_SIZE = 20;
const timeLabel = (snapshot) => {
  const raw = snapshotTime(snapshot);
  const date = new Date(raw);
  return !raw || Number.isNaN(date.getTime())
    ? '—'
    : formatDateTime(raw) + ':' + String(date.getSeconds()).padStart(2, '0');
};
const timestamp = (snapshot) => new Date(snapshotTime(snapshot)).getTime() || 0;

export default function HistoryDeviceItem({ selectedItem }) {
  const t = useLanguage();
  const [query, setQuery] = useState({ page: 1 });
  const [range, setRange] = useState(null);
  const [refresh, setRefresh] = useState(0);
  const [rows, setRows] = useState([]);
  const [count, setCount] = useState(0);
  const [cache, setCache] = useState({});
  const [target, setTarget] = useState(null);
  const [baseline, setBaseline] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [mode, setMode] = useState('changes');
  const [category, setCategory] = useState('all');
  const [search, setSearch] = useState('');
  const [drawer, setDrawer] = useState(null);
  const sequence = useRef(0);
  const invalidate = useCallback(() => ++sequence.current, []);

  useEffect(() => {
    let active = true;
    invalidate();
    setLoading(true);
    setError(false);
    setRows([]);
    setTarget(null);
    setBaseline(null);
    request
      .list({
        entity: 'device-history',
        options: { ...query, items: PAGE_SIZE, device: selectedItem._id },
      })
      .then((response) => {
        if (!active) return;
        if (!response?.success) {
          setError(true);
          setLoading(false);
          return;
        }
        const items = Array.isArray(response.result) ? response.result : [];
        setRows(items);
        setCount(Number(response.pagination?.count) || 0);
        setCache((previous) => ({
          ...previous,
          ...Object.fromEntries(items.map((v) => [snapshotId(v), v])),
        }));
        setTarget(items[0] || null);
        setBaseline(items[1] || null);
        setLoading(false);
      })
      .catch(() => {
        if (active) {
          setError(true);
          setLoading(false);
        }
      });
    return () => {
      active = false;
      invalidate();
    };
  }, [query, selectedItem._id, refresh, invalidate]);

  const snapshots = useMemo(
    () =>
      Object.values(cache).sort(
        (a, b) => timestamp(b) - timestamp(a) || snapshotId(b).localeCompare(snapshotId(a))
      ),
    [cache]
  );
  const comparison = useMemo(() => compareSnapshots(baseline, target), [baseline, target]);
  const stats = useMemo(
    () => ({
      hardware: comparison.rows.filter((v) => v.group === 'hardware').length,
      software: comparison.rows.filter((v) => v.group === 'software').length,
      system: comparison.rows.filter((v) => v.group === 'system').length,
    }),
    [comparison]
  );
  const filtered = comparison.rows.filter(
    (v) =>
      (category === 'all' || category === v.group) &&
      [t(v.label), v.component, v.before, v.after]
        .join(' ')
        .toLowerCase()
        .includes(search.toLowerCase().trim())
  );
  const programs = snapshotSoftware(target).filter((v) =>
    [v.name, v.values.publisher, v.values.version, v.id]
      .join(' ')
      .toLowerCase()
      .includes(search.toLowerCase().trim())
  );
  const identity = target || selectedItem;
  const net = primaryInterface(identity.networkInterfaces);

  const selectTarget = async (snapshot) => {
    const seq = invalidate();
    setTarget(snapshot);
    setSearch('');
    const local = rows.findIndex((v) => snapshotId(v) === snapshotId(snapshot));
    const index = snapshots.findIndex((v) => snapshotId(v) === snapshotId(snapshot));
    const previous = local >= 0 ? rows[local + 1] : snapshots[index + 1];
    setBaseline(previous || null);
    if (!previous && local === rows.length - 1 && query.page * PAGE_SIZE < count) {
      const response = await request.list({
        entity: 'device-history',
        options: { ...query, page: query.page + 1, items: PAGE_SIZE, device: selectedItem._id },
      });
      if (seq !== sequence.current) return;
      if (response?.success && response.result?.length) {
        setCache((old) => ({
          ...old,
          ...Object.fromEntries(response.result.map((v) => [snapshotId(v), v])),
        }));
        setBaseline(response.result[0]);
      }
    }
  };
  const applyRange = () => {
    setCache({});
    setQuery({
      page: 1,
      ...(range?.length === 2
        ? { created: [range[0].startOf('day').valueOf(), range[1].endOf('day').valueOf()] }
        : {}),
    });
  };
  const clearRange = () => {
    setRange(null);
    setCache({});
    setQuery({ page: 1 });
  };
  const exportChanges = () => {
    const safe = (v) =>
      '"' +
      String(v ?? '')
        .replace(/^\s*[=+@-]/, "'$&")
        .replaceAll('"', '""') +
      '"';
    const data = [
      [t('history_component'), t('history_change_type'), timeLabel(baseline), timeLabel(target)],
      ...filtered.map((v) => [
        v.component === v.label ? t(v.label) : v.component,
        t('history_' + v.status),
        v.before,
        v.after,
      ]),
    ];
    const url = URL.createObjectURL(
      new Blob(['\uFEFF' + data.map((row) => row.map(safe).join(',')).join('\r\n')], {
        type: 'text/csv;charset=utf-8',
      })
    );
    const link = document.createElement('a');
    link.href = url;
    link.download = 'device-history-comparison.csv';
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  const value = (content, kind) => (
    <div className={'dh-value dh-value--' + kind}>
      {content || <span className="dh-muted">—</span>}
    </div>
  );
  const changeColumns = [
    {
      title: t('history_component'),
      dataIndex: 'component',
      width: 220,
      render: (v, row) => (
        <div className="dh-component">
          <span>{v === row.label ? t(row.label) : v}</span>
          <small>{t('history_' + row.group)}</small>
        </div>
      ),
    },
    {
      title: t('history_change_type'),
      dataIndex: 'status',
      width: 120,
      render: (v) => (
        <Tag color={{ added: 'green', removed: 'red', changed: 'blue' }[v]}>
          {t('history_' + v)}
        </Tag>
      ),
    },
    {
      title: (
        <div>
          {t('history_before')}
          <small className="dh-column-time">{timeLabel(baseline)}</small>
        </div>
      ),
      dataIndex: 'before',
      render: (v) => value(v, 'before'),
    },
    {
      title: (
        <div>
          {t('history_after')}
          <small className="dh-column-time">{timeLabel(target)}</small>
        </div>
      ),
      dataIndex: 'after',
      render: (v) => value(v, 'after'),
    },
  ];
  const softwareColumns = [
    { title: t('app_name'), dataIndex: 'name', render: (v) => <strong>{v || '—'}</strong> },
    { title: t('version'), render: (_, v) => v.values.version || '—' },
    { title: t('publisher'), render: (_, v) => v.publisher || '—' },
    { title: 'Identifier', dataIndex: 'id', ellipsis: true },
  ];
  const options = snapshots.map((v) => ({
    value: snapshotId(v),
    label: timeLabel(v) + ' · #' + snapshotId(v).slice(-5),
  }));

  return (
    <div className="dh-workspace">
      <section className="dh-hero">
        <div className="dh-hero__heading">
          <div className="dh-hero__icon">
            <HistoryOutlined />
          </div>
          <div>
            <span className="dh-eyebrow">{t('history_asset_journal')}</span>
            <h2>{t('history_workspace_title')}</h2>
            <p>{t('history_workspace_hint')}</p>
          </div>
        </div>
        <div className="dh-hero__actions">
          <Tag icon={<ClockCircleOutlined />}>
            {count} {t('history_snapshots')}
          </Tag>
          <Button
            icon={<ReloadOutlined />}
            onClick={() => setRefresh((v) => v + 1)}
            loading={loading}
          >
            {t('refresh')}
          </Button>
        </div>
      </section>
      <div className="dh-filterbar">
        <Space wrap>
          <DatePicker.RangePicker value={range} onChange={setRange} format="DD/MM/YYYY" />
          <Button type="primary" icon={<SearchOutlined />} onClick={applyRange}>
            {t('search')}
          </Button>
          <Button type="text" onClick={clearRange}>
            {t('clear')}
          </Button>
        </Space>
        <span className="dh-muted">{t('history_recorded_time')}</span>
      </div>
      <div className="dh-grid">
        <aside className="dh-timeline" aria-label={t('history_snapshot_timeline')}>
          <div className="dh-timeline__title">
            <strong>{t('history_snapshot_timeline')}</strong>
            <small>{t('history_newest_first')}</small>
          </div>
          {loading ? (
            <div className="dh-loading">
              <Skeleton active paragraph={{ rows: 8 }} />
            </div>
          ) : error ? (
            <div className="dh-loading">
              <Alert type="error" message={t('history_load_error')} />
              <Button onClick={() => setRefresh((v) => v + 1)}>{t('refresh')}</Button>
            </div>
          ) : !rows.length ? (
            <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={t('history_no_snapshots')} />
          ) : (
            <div className="dh-timeline__items">
              {rows.map((record, i) => {
                const selected = snapshotId(target) === snapshotId(record),
                  reference = snapshotId(baseline) === snapshotId(record);
                return (
                  <button
                    type="button"
                    key={snapshotId(record)}
                    className={
                      'dh-snapshot' +
                      (selected ? ' is-selected' : '') +
                      (reference ? ' is-reference' : '')
                    }
                    onClick={() => selectTarget(record)}
                    aria-pressed={selected}
                  >
                    <span className="dh-snapshot__dot" />
                    <span className="dh-snapshot__body">
                      <strong>{timeLabel(record)}</strong>
                      <small>
                        #{snapshotId(record).slice(-7)}
                        {i === 0 && query.page === 1 && !query.created
                          ? ' · ' + t('history_latest')
                          : ''}
                      </small>
                      <span className="dh-snapshot__tags">
                        {selected && <Tag color="blue">{t('history_selected')}</Tag>}
                        {reference && <Tag>{t('history_reference')}</Tag>}
                      </span>
                    </span>
                  </button>
                );
              })}
            </div>
          )}
          <div className="dh-timeline__pagination">
            <Pagination
              simple
              size="small"
              current={query.page}
              pageSize={PAGE_SIZE}
              total={count}
              onChange={(page) => setQuery((old) => ({ ...old, page }))}
              hideOnSinglePage
            />
          </div>
        </aside>
        <main className="dh-main">
          {loading ? (
            <div className="dh-empty-panel">
              <Skeleton active paragraph={{ rows: 10 }} />
            </div>
          ) : !target ? (
            <div className="dh-empty-panel">
              <Empty description={t(error ? 'history_load_error' : 'history_no_snapshots')} />
            </div>
          ) : (
            <>
              <div className="dh-identity">
                <div>
                  <span className="dh-eyebrow">{t('history_selected_snapshot')}</span>
                  <h3>
                    <DesktopOutlined />{' '}
                    {identity.osInfo?.hostname || selectedItem.osInfo?.hostname || '—'}
                  </h3>
                  <span className="dh-muted">
                    {timeLabel(target)} ·{' '}
                    {identity.info?.username || selectedItem.info?.username || '—'}
                    {net?.ip4 ? ' · ' + net.ip4 : ''}
                  </span>
                </div>
                <Button onClick={() => setDrawer(target)}>
                  {t('history_full_snapshot')} <ArrowRightOutlined />
                </Button>
              </div>
              <div className="dh-summary">
                {[
                  ['hardware', <DesktopOutlined key="hw" />],
                  ['software', <AppstoreOutlined key="sw" />],
                  ['system', <HistoryOutlined key="os" />],
                ].map(([group, icon]) => (
                  <button
                    type="button"
                    className={'dh-stat' + (category === group ? ' is-active' : '')}
                    key={group}
                    onClick={() => {
                      setCategory(category === group ? 'all' : group);
                      setMode('changes');
                    }}
                  >
                    <span>
                      {icon} {t('history_' + group)}
                    </span>
                    <strong>{comparison.comparable ? stats[group] : '—'}</strong>
                    <small>{t('history_changes_in_pair')}</small>
                  </button>
                ))}
              </div>
              <section className="dh-comparison">
                <div className="dh-comparison__heading">
                  <div>
                    <h3>{t('history_compare_snapshots')}</h3>
                    <p>{t('history_compare_hint')}</p>
                  </div>
                  <Tooltip title={t('history_export_hint')}>
                    <Button
                      icon={<DownloadOutlined />}
                      disabled={!comparison.comparable || !filtered.length}
                      onClick={exportChanges}
                    >
                      CSV
                    </Button>
                  </Tooltip>
                </div>
                <div className="dh-selectors">
                  <div>
                    <label>{t('history_before')}</label>
                    <Select
                      aria-label={t('history_before')}
                      value={snapshotId(baseline) || undefined}
                      placeholder={t('history_pick_reference')}
                      options={options.map((v) => ({
                        ...v,
                        disabled:
                          v.value === snapshotId(target) ||
                          timestamp(cache[v.value]) > timestamp(target),
                      }))}
                      onChange={(id) => {
                        ++sequence.current;
                        setBaseline(cache[id]);
                      }}
                      showSearch
                      optionFilterProp="label"
                    />
                  </div>
                  <ArrowRightOutlined className="dh-selectors__arrow" />
                  <div>
                    <label>{t('history_after')}</label>
                    <Select
                      aria-label={t('history_after')}
                      value={snapshotId(target)}
                      options={options}
                      onChange={(id) => selectTarget(cache[id])}
                      showSearch
                      optionFilterProp="label"
                    />
                  </div>
                </div>
                <p className="dh-choice-hint">{t('history_loaded_choices')}</p>
                <div className="dh-viewbar">
                  <Segmented
                    value={mode}
                    onChange={(v) => {
                      setMode(v);
                      setSearch('');
                    }}
                    options={[
                      { label: t('history_changes_view'), value: 'changes' },
                      { label: t('history_snapshot_view'), value: 'snapshot' },
                    ]}
                  />
                  <Input
                    allowClear
                    prefix={<SearchOutlined />}
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder={t('history_search_changes')}
                  />
                </div>
                {mode === 'changes' ? (
                  <>
                    <div className="dh-categorybar">
                      <Segmented
                        value={category}
                        onChange={setCategory}
                        options={['all', 'hardware', 'software', 'system'].map((v) => ({
                          value: v,
                          label: t('history_' + v) + (v !== 'all' ? ' (' + stats[v] + ')' : ''),
                        }))}
                      />
                    </div>
                    {!comparison.comparable ? (
                      <div className="dh-empty-panel">
                        <Empty
                          image={Empty.PRESENTED_IMAGE_SIMPLE}
                          description={t('history_reference_needed')}
                        />
                      </div>
                    ) : (
                      <>
                        {comparison.unavailable.length > 0 && (
                          <Alert
                            className="dh-coverage"
                            type="info"
                            showIcon
                            message={t('history_partial_notice')}
                            description={comparison.unavailable.map(t).join(' · ')}
                          />
                        )}
                        <Table
                          className="dh-change-table"
                          columns={changeColumns}
                          dataSource={filtered}
                          rowKey="key"
                          size="middle"
                          scroll={{ x: 760 }}
                          pagination={{
                            pageSize: 15,
                            showSizeChanger: false,
                            hideOnSinglePage: true,
                          }}
                          locale={{
                            emptyText: (
                              <Empty
                                image={Empty.PRESENTED_IMAGE_SIMPLE}
                                description={
                                  search || category !== 'all'
                                    ? t('history_no_matching_changes')
                                    : t('history_no_changes')
                                }
                              />
                            ),
                          }}
                        />
                      </>
                    )}
                  </>
                ) : (
                  <div className="dh-snapshot-overview">
                    <div className="dh-facts">
                      {[
                        [t('history_processor'), identity.cpu?.brand],
                        [
                          t('history_memory_capacity'),
                          identity.mem?.total != null ? formatBytes(identity.mem.total) : null,
                        ],
                        [t('history_operating_system'), identity.osInfo?.distro],
                        [
                          t('history_disk'),
                          Array.isArray(identity.diskLayout) ? identity.diskLayout.length : null,
                        ],
                      ].map(([label, detail]) => (
                        <div key={label}>
                          <small>{label}</small>
                          <strong>{detail ?? '—'}</strong>
                        </div>
                      ))}
                    </div>
                    <h4>
                      {t('history_software')} (
                      {Array.isArray(target.program) ? target.program.length : '—'})
                    </h4>
                    {!Array.isArray(target.program) && (
                      <Alert type="info" message={t('history_partial_notice')} />
                    )}
                    <Table
                      columns={softwareColumns}
                      dataSource={programs}
                      rowKey="key"
                      scroll={{ x: 650 }}
                      pagination={{ pageSize: 12, showSizeChanger: false, hideOnSinglePage: true }}
                      size="small"
                    />
                  </div>
                )}
              </section>
              <p className="dh-footnote">
                <ClockCircleOutlined /> {t('history_snapshot_notice')}
              </p>
            </>
          )}
        </main>
      </div>
      <Drawer
        title={t('history_full_snapshot') + ' · ' + timeLabel(drawer)}
        width="min(1100px, 96vw)"
        open={!!drawer}
        onClose={() => setDrawer(null)}
        destroyOnClose
      >
        <SystemInfo systemInfo={drawer} position="top" />
      </Drawer>
    </div>
  );
}
