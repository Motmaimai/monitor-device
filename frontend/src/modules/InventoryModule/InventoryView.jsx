import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Button, Col, Form, Input, List, Row, Space } from 'antd';
import { useSearchParams } from 'react-router-dom';
import { ClearOutlined, SearchOutlined } from '@ant-design/icons';
import { useSelector } from 'react-redux';

import { request } from '@/request';
import useLanguage from '@/locale/useLanguage';
import AutoCompleteAsync from '@/components/AutoCompleteAsync';
import { selectAuth } from '@/redux/auth/selectors';
import { PageHeader, StatTile, DataState, RefreshButton } from '@/components/Monitor';
import { ProTable } from '@ant-design/pro-components';

import DeviceDrawer from './DeviceDrawer';

const stripEmpty = (obj) => {
  const out = {};
  Object.keys(obj || {}).forEach((k) => {
    const v = obj[k];
    if (![null, undefined, '', 'null', 'undefined'].includes(v)) out[k] = v;
  });
  return out;
};

/**
 * Shared, config-driven inventory screen for software / service / office / windows pages.
 * It owns data fetching, URL-synced filters (factory / part / keyword), summary tiles,
 * loading / empty / error states, a paginated table with a bounded inline device preview,
 * and a "view all" drawer. Pages supply only a `config` describing their columns, entity,
 * device rendering and export actions — no business logic is invented here.
 */
export default function InventoryView({ config }) {
  const {
    entity,
    titleKey,
    subtitleKey,
    keyword, // { param, labelKey, match(record, needle) } | null
    columns,
    rowKey = 'key',
    summaryTiles, // (rows, totals) => [{ key, labelKey, value, unit, tone, hint }]
    renderDevice, // (item) => node  (used in inline preview and drawer)
    deviceSearchText, // (item) => string
    groupLabel, // (record) => string  (drawer header)
    exportActions, // (rows, { authCurrent }) => ReactNode[]  | undefined
    maxInlineDevices = 5,
  } = config;

  const translate = useLanguage();
  const { current: authCurrent } = useSelector(selectAuth);
  const [searchParams, setSearchParams] = useSearchParams();
  const [form] = Form.useForm();

  const [rows, setRows] = useState();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [disableFactory, setDisableFactory] = useState(false);
  const [disablePart, setDisablePart] = useState(false);
  const [drawer, setDrawer] = useState({ open: false, record: null });
  const debounceRef = useRef();

  // --- data fetch (re-runs whenever the URL filters change) ---
  const paramsKey = searchParams.toString();
  const fetchData = useCallback(() => {
    const params = stripEmpty(Object.fromEntries(searchParams.entries()));
    form.setFieldsValue(params);
    setLoading(true);
    setError(null);
    request
      .get({ entity, options: params })
      .then((res) => {
        const data = (res?.result || []).map((x, i) => ({ ...x, key: i }));
        const needle = keyword ? (params[keyword.param] || '').toLowerCase() : '';
        setRows(needle && keyword?.match ? data.filter((x) => keyword.match(x, needle)) : data);
        setLoading(false);
      })
      .catch((e) => {
        setError(e?.message || String(e));
        setRows([]);
        setLoading(false);
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [entity, paramsKey]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  // --- lock factory/part when the user's account scopes them ---
  useEffect(() => {
    const opts = authCurrent?.option || [];
    if (opts.length === 0) return;
    const locked = {};
    opts.forEach((el) => {
      form.setFieldValue(el.key, el.value);
      if (el.key === 'part') {
        setDisablePart(true);
        locked.part = el.value;
      }
      if (el.key === 'factory') {
        setDisableFactory(true);
        locked.factory = el.value;
      }
    });
    setSearchParams((prev) => ({ ...Object.fromEntries(prev.entries()), ...locked }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authCurrent]);

  const patchParams = (patch) => {
    const next = stripEmpty({ ...Object.fromEntries(searchParams.entries()), ...patch });
    setSearchParams(next);
  };

  const onKeywordChange = (e) => {
    const v = e.target.value;
    clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => patchParams({ [keyword.param]: v }), 350);
  };

  const onClear = () => {
    form.resetFields();
    const locked = {};
    if (disableFactory) locked.factory = form.getFieldValue('factory');
    if (disablePart) locked.part = form.getFieldValue('part');
    setSearchParams(stripEmpty(locked));
  };

  // --- totals + summary ---
  const totals = useMemo(() => {
    const list = rows || [];
    return {
      groups: list.length,
      installs: list.reduce((s, r) => s + (r.count || 0), 0),
    };
  }, [rows]);

  const tiles = useMemo(
    () => (summaryTiles ? summaryTiles(rows || [], totals) : []),
    [rows, totals, summaryTiles]
  );

  const empty = !loading && !error && (rows || []).length === 0;

  const openDrawer = (record) => setDrawer({ open: true, record });

  const tableColumns = useMemo(
    () => [...columns, { title: translate('devices'), dataIndex: 'devices', hidden: true }],
    [columns, translate]
  );

  return (
    <>
      <PageHeader
        title={translate(titleKey)}
        subtitle={subtitleKey ? translate(subtitleKey) : undefined}
        actions={<RefreshButton onClick={fetchData} loading={loading} />}
      />

      {tiles.length > 0 && (
        <div className="md-grid md-grid--stats md-section">
          {tiles.map((t) => (
            <StatTile
              key={t.key}
              label={translate(t.labelKey)}
              value={t.value}
              unit={t.unit}
              hint={t.hint}
              tone={t.tone || 'neutral'}
              loading={loading && rows === undefined}
            />
          ))}
        </div>
      )}

      <div className="md-panel md-section">
        <div className="md-filters">
          <Row gutter={[5, 5]}>
            <Form style={{ width: '100%' }} form={form} layout="inline" onFinish={() => {}}>
              {keyword && (
                <Col className="gutter-row" xs={24} md={12} xl={8}>
                  <Form.Item label={translate(keyword.labelKey)} name={keyword.param}>
                    <Input
                      allowClear
                      placeholder={translate(keyword.labelKey)}
                      onChange={onKeywordChange}
                      prefix={<SearchOutlined />}
                    />
                  </Form.Item>
                </Col>
              )}
              <Col className="gutter-row" xs={24} md={12} xl={keyword ? 6 : 10}>
                <Form.Item label={translate('factory')} name="factory">
                  <AutoCompleteAsync
                    disabled={disableFactory}
                    entity={'factory'}
                    displayLabels={['name']}
                    searchFields={'name'}
                    onChange={(value) => patchParams({ factory: value })}
                  />
                </Form.Item>
              </Col>
              <Col className="gutter-row" xs={24} md={12} xl={keyword ? 6 : 10}>
                <Form.Item label={translate('part')} name="part">
                  <AutoCompleteAsync
                    disabled={disablePart}
                    entity={'part'}
                    displayLabels={['name']}
                    searchFields={'name'}
                    onChange={(value) => patchParams({ part: value })}
                  />
                </Form.Item>
              </Col>
              <Col className="gutter-row" xs={24} md={12} xl={4}>
                <div className="md-filters__actions">
                  <Space size="small">
                    <Button onClick={onClear} icon={<ClearOutlined />}>
                      {translate('clear')}
                    </Button>
                    <Button type="primary" onClick={fetchData} icon={<SearchOutlined />}>
                      {translate('search')}
                    </Button>
                  </Space>
                </div>
              </Col>
            </Form>
          </Row>
        </div>

        <div className="md-panel__body--flush">
          {error || empty ? (
            <div style={{ padding: 16 }}>
              <DataState
                loading={false}
                error={error}
                empty={empty}
                onRetry={fetchData}
                emptyText={translate('no_data_collected')}
              />
            </div>
          ) : (
            <ProTable
              rowKey={rowKey}
              loading={loading}
              columns={tableColumns}
              search={false}
              options={false}
              dataSource={rows}
              pagination={{
                defaultPageSize: 20,
                showSizeChanger: true,
                pageSizeOptions: ['20', '50', '100'],
                showTotal: (t) => `${t}`,
              }}
              toolBarRender={exportActions ? () => exportActions(rows || [], { authCurrent }) : false}
              expandable={{
                rowExpandable: (record) => (record.devices || []).length > 0,
                expandedRowRender: (record) => {
                  const devices = record.devices || [];
                  const preview = devices.slice(0, maxInlineDevices);
                  return (
                    <div className="md-inv-expand">
                      <List
                        size="small"
                        dataSource={preview}
                        renderItem={(item) => <List.Item>{renderDevice(item)}</List.Item>}
                      />
                      {devices.length > maxInlineDevices && (
                        <Button type="link" size="small" onClick={() => openDrawer(record)}>
                          {translate('view_all')} ({devices.length})
                        </Button>
                      )}
                    </div>
                  );
                },
              }}
            />
          )}
        </div>
      </div>

      <DeviceDrawer
        open={drawer.open}
        onClose={() => setDrawer({ open: false, record: null })}
        title={drawer.record ? (groupLabel ? groupLabel(drawer.record) : '') : ''}
        subtitle={
          drawer.record ? `${translate('devices')}: ${(drawer.record.devices || []).length}` : undefined
        }
        devices={drawer.record?.devices}
        renderDevice={renderDevice}
        searchText={deviceSearchText}
      />
    </>
  );
}
