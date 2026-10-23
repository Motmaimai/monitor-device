import { useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams, useNavigate } from 'react-router-dom';
import {
  EditOutlined,
  DeleteOutlined,
  RedoOutlined,
  EllipsisOutlined,
  FileExcelOutlined,
  SettingOutlined,
  ArrowDownOutlined,
  ScheduleOutlined,
  UsbOutlined,
  CloseCircleOutlined,
  DashboardOutlined,
  HistoryOutlined,
  FilterOutlined,
  SearchOutlined,
  MenuFoldOutlined,
  MenuUnfoldOutlined,
} from '@ant-design/icons';
import { Dropdown, Button, Input, Popconfirm, Table, Tooltip, Badge } from 'antd';

import { useSelector, useDispatch } from 'react-redux';
import useLanguage from '@/locale/useLanguage';
import { monitor } from '@/redux/monitor/actions';
import { selectListItems } from '@/redux/monitor/selectors';
import { useMonitorContext } from '@/context/monitor';
import { useAppContext } from '@/context/appContext';

import { request } from '@/request';
import ExpandedTableRow from './ExpandedTableRow';
import { selectAuth } from '@/redux/auth/selectors';
import { exportDevices } from '@/utils/helpers';
import { forEachFactoryPart } from '@/utils/factoryParts';
import { PageHeader, UpdatedAt } from '@/components/Monitor';

// Lean rows for the table and export; detail/edit pages re-read the full document.
const LIST_VIEW = 'summary';
const PAGE_SIZES = [20, 50, 100, 200];
const SEARCH_DEBOUNCE_MS = 400;
// Params that are not filters (used to tell whether the filter panel has anything set).
const NON_FILTER_PARAMS = new Set(['page', 'items', 'sortBy', 'sortOrder', 'q']);

export default function DataTable({ config, extra = [], headerAction = [], searchForm, canToggleSidePanel }) {
  const [searchParams, setSearchParams] = useSearchParams();
  const translate = useLanguage();
  const navigate = useNavigate();
  const dispatch = useDispatch();
  let { entity, dataTableColumns } = config;
  const { DATATABLE_TITLE } = config;
  const { current: authCurrent } = useSelector(selectAuth);
  const { result: listResult, isLoading: listIsLoading } = useSelector(selectListItems);
  const { pagination, items: dataSource } = listResult;
  const { monitorContextAction } = useMonitorContext();
  const { modalChangeInfo, modalViolation } = monitorContextAction;
  const { state: stateApp, appContextAction } = useAppContext();

  const [selectedRowKeys, setSelectedRowKeys] = useState([]);
  const [summaryCount, setSummaryCount] = useState({});
  const [buttonActionLoading, setButtonActionLoading] = useState({});
  const [isDeleting, setIsDeleting] = useState(false);
  const [updatedAt, setUpdatedAt] = useState(null);

  const params = useMemo(() => Object.fromEntries(searchParams.entries()), [searchParams]);
  const activeFilters = Object.keys(params).filter((k) => !NON_FILTER_PARAMS.has(k)).length;
  const [filtersOpen, setFiltersOpen] = useState(activeFilters > 0);
  const [quickSearch, setQuickSearch] = useState(params.q || '');

  /* ---------- data loading ---------- */

  const load = useCallback(() => {
    request.get({ entity: '/device/summary-count', options: params }).then((result) => {
      if (result?.success) setSummaryCount(result.result || {});
    });
    dispatch(
      monitor.list({ entity, options: { items: PAGE_SIZES[0], ...params, view: LIST_VIEW } })
    );
    setUpdatedAt(new Date());
  }, [params, entity, dispatch]);

  useEffect(() => {
    load();
  }, [load]);

  // Keep the box in sync when the URL changes elsewhere (back button, dashboard link).
  useEffect(() => {
    setQuickSearch(params.q || '');
  }, [params.q]);

  // Debounced quick search → URL param q (resets to page 1).
  useEffect(() => {
    const value = quickSearch.trim();
    if (value === (params.q || '')) return undefined;
    const timer = setTimeout(() => {
      const next = { ...params, page: 1 };
      if (value) next.q = value;
      else delete next.q;
      setSearchParams(next);
    }, SEARCH_DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [quickSearch, params, setSearchParams]);

  const setLoadingFor = (key, value) => setButtonActionLoading((prev) => ({ ...prev, [key]: value }));

  /* ---------- row actions ---------- */

  const handleEdit = (record) => {
    dispatch(monitor.currentAction({ actionType: 'update', data: record }));
    navigate(`/${entity}/update/${record._id}`);
  };

  const handleMonitor = (record) => {
    dispatch(monitor.currentItem({ data: record }));
    navigate(`/${entity}/monitor/${record._id}`);
  };

  const handleHistory = (record) => {
    dispatch(monitor.currentItem({ data: record }));
    navigate(`/${entity}/history/${record._id}`);
  };

  // block-* / unblock-* policy toggles; reload so the menu shows the new state.
  const handlePolicy = (action, record) => {
    request.post({ entity: `${entity}/${action}/${record._id}` }).then((result) => {
      if (result?.success) load();
    });
  };

  const handleSoftwareViolations = (record) => {
    request.get({ entity: `/device/software-violations/${record._id}` }).then((result) => {
      if (result?.success) {
        modalViolation.open({
          deviceId: record._id,
          deviceName: record.info?.username || record.primaryMac || record._id,
          violations: result.result || [],
          // Cho modal báo lại để bảng cập nhật số liệu vi phạm sau khi duyệt bản quyền.
          onChanged: load,
        });
      }
    });
  };

  const getRowActions = (record) => [
    { label: translate('monitor'), key: 'monitor', icon: <DashboardOutlined /> },
    { label: translate('history'), key: 'history', icon: <HistoryOutlined /> },
    { label: translate('edit'), key: 'edit', icon: <EditOutlined /> },
    { label: translate('software_violations'), key: 'software-violations', icon: <CloseCircleOutlined /> },
    ...extra.filter((item) => !['history', 'monitor', 'edit'].includes(item.key)),
    { type: 'divider' },
    {
      label: record.options?.blockInstall ? translate('unblock-install') : translate('block-install'),
      key: record.options?.blockInstall ? 'unblock-install' : 'block-install',
      icon: <ArrowDownOutlined />,
    },
    {
      label: record.options?.blockSetting ? translate('unblock-setting') : translate('block-setting'),
      key: record.options?.blockSetting ? 'unblock-setting' : 'block-setting',
      icon: <SettingOutlined />,
    },
    {
      label: record.options?.blockTaskManager
        ? translate('unblock-task-manager')
        : translate('block-task-manager'),
      key: record.options?.blockTaskManager ? 'unblock-task-manager' : 'block-task-manager',
      icon: <ScheduleOutlined />,
    },
    {
      label: record.options?.blockUsb ? translate('unblock-usb') : translate('block-usb'),
      key: record.options?.blockUsb ? 'unblock-usb' : 'block-usb',
      icon: <UsbOutlined />,
    },
  ];

  const onRowAction = (key, record) => {
    switch (key) {
      case 'edit':
        handleEdit(record);
        break;
      case 'monitor':
        handleMonitor(record);
        break;
      case 'history':
        handleHistory(record);
        break;
      case 'software-violations':
        handleSoftwareViolations(record);
        break;
      default:
        if (/^(un)?block-/.test(key)) handlePolicy(key, record);
    }
  };

  /* ---------- header actions ---------- */

  const handleExportExcel = async () => {
    const result = await request.list({
      entity,
      options: { ...params, page: 1, items: pagination.total || 1, view: LIST_VIEW },
    });
    if (result?.success) exportDevices(result.result || []);
  };

  const handleExportExcelByPart = () =>
    forEachFactoryPart(async (factory, part) => {
      const devices = await request.listAll({
        entity,
        options: { factory: factory.id, part: part.id },
      });
      if (devices?.success && devices.result?.length > 0) {
        exportDevices(devices.result, `${factory.name}_${part.name}`);
      }
    });

  const handleDeviceChange = async () => {
    const result = await request.get({ entity: '/device-history/scan-change' });
    if (result?.success) modalChangeInfo.open(result.result);
  };

  const runAction = async (key, fn) => {
    setLoadingFor(key, true);
    try {
      await fn();
    } finally {
      setLoadingFor(key, false);
    }
  };

  const handleButtonAction = (key) => {
    switch (key) {
      case 'export_excel':
        return runAction(key, handleExportExcel);
      case 'export_excel_by_part':
        return runAction(key, handleExportExcelByPart);
      case 'device_change':
        return runAction(key, handleDeviceChange);
      default:
        return undefined;
    }
  };

  const headerButtons = [
    { label: translate('export_excel'), key: 'export_excel', icon: <FileExcelOutlined /> },
    ...headerAction,
  ].filter((element) => !element.role || authCurrent.role === element.role);

  const handleDeleteList = async () => {
    setIsDeleting(true);
    try {
      const result = await request.post({
        entity: `/${entity}/deleteList`,
        jsonData: { ids: selectedRowKeys },
      });
      if (result?.success) {
        setSelectedRowKeys([]);
        load();
      }
    } finally {
      setIsDeleting(false);
    }
  };

  /* ---------- table ---------- */

  const sortBy = params.sortBy;
  const sortOrder = params.sortOrder === 'asc' ? 'ascend' : params.sortOrder === 'desc' ? 'descend' : null;

  const columns = [
    ...dataTableColumns.map((column) =>
      column.sortKey
        ? { ...column, sorter: true, sortOrder: sortBy === column.sortKey ? sortOrder : null }
        : column
    ),
    {
      key: 'action',
      fixed: 'right',
      width: 44,
      render: (_, record) => (
        <Dropdown
          menu={{ items: getRowActions(record), onClick: ({ key }) => onRowAction(key, record) }}
          trigger={['click']}
        >
          <Button type="text" size="small" icon={<EllipsisOutlined />} aria-label={translate('action')} />
        </Dropdown>
      ),
    },
  ];

  const handleTableChange = (nextPagination, _filters, sorter) => {
    const next = {
      ...params,
      page: nextPagination.current || 1,
      items: nextPagination.pageSize || PAGE_SIZES[0],
    };
    const sortKey = sorter?.column?.sortKey;
    if (sortKey && sorter.order) {
      next.sortBy = sortKey;
      next.sortOrder = sorter.order === 'ascend' ? 'asc' : 'desc';
    } else {
      delete next.sortBy;
      delete next.sortOrder;
    }
    setSearchParams(next);
  };

  /* ---------- expanded row: rule check of installed apps ---------- */

  const [expandedRowKeys, setExpandedRowKeys] = useState([]);
  const [expandedRowData, setExpandedRowData] = useState({});
  const [expandLoading, setExpandLoading] = useState({});

  const handleExpand = (expanded, record) => {
    if (!expanded) return;
    const key = record._id;
    setExpandLoading((prev) => ({ ...prev, [key]: true }));
    request
      .get({ entity: `device/check-installed-apps/${record._id}` })
      .then((response) => {
        setExpandedRowData((prev) => ({ ...prev, [key]: response?.success ? response.result : null }));
      })
      .finally(() => {
        setExpandLoading((prev) => ({ ...prev, [key]: false }));
      });
  };

  const total = pagination.total || 0;

  return (
    <>
      <PageHeader
        title={DATATABLE_TITLE}
        actions={
          <>
            <UpdatedAt value={updatedAt} />
            {headerButtons.map((element) => (
              <Button
                key={element.key}
                loading={Boolean(buttonActionLoading[element.key])}
                onClick={() => handleButtonAction(element.key)}
                icon={element.icon}
              >
                {element.label}
              </Button>
            ))}
            <Button onClick={load} icon={<RedoOutlined />} loading={listIsLoading}>
              {translate('refresh')}
            </Button>
          </>
        }
      />

      <section className="md-panel">
        <div className="md-toolbar">
          {canToggleSidePanel && (
            <Tooltip title={translate('factory')}>
              <Button
                icon={stateApp.isDeviceMenuClose ? <MenuUnfoldOutlined /> : <MenuFoldOutlined />}
                onClick={() => appContextAction.deviceMenu.collapse()}
                aria-label={translate('factory')}
              />
            </Tooltip>
          )}
          <Input
            allowClear
            prefix={<SearchOutlined />}
            placeholder={translate('quick_search_devices')}
            value={quickSearch}
            onChange={(e) => setQuickSearch(e.target.value)}
            style={{ width: 280, maxWidth: '100%' }}
          />
          <Badge count={activeFilters} size="small" offset={[-4, 4]}>
            <Button icon={<FilterOutlined />} onClick={() => setFiltersOpen((open) => !open)}>
              {translate('filters')}
            </Button>
          </Badge>
          <span className="md-toolbar__spacer" />
          <div className="md-counters" aria-live="polite">
            <span>
              {translate('total')} <strong>{total}</strong>
            </span>
            <span>
              {translate('online')} <strong>{summaryCount.online ?? '—'}</strong>
            </span>
            <span>
              {translate('offline')}{' '}
              <strong>{summaryCount.online === undefined ? '—' : Math.max(0, total - summaryCount.online)}</strong>
            </span>
            <span>
              {translate('infringement')} <strong>{summaryCount.infringement ?? '—'}</strong>
            </span>
          </div>
          {selectedRowKeys.length > 0 && (
            <Popconfirm
              title={translate('delete_selected_confirm').replace('{count}', selectedRowKeys.length)}
              okText={translate('delete')}
              okButtonProps={{ danger: true }}
              cancelText={translate('cancel')}
              onConfirm={handleDeleteList}
            >
              <Button danger loading={isDeleting} icon={<DeleteOutlined />}>
                {translate('delete_selected')} ({selectedRowKeys.length})
              </Button>
            </Popconfirm>
          )}
        </div>

        {filtersOpen && searchForm}

        <Table
          className="md-table"
          size="small"
          rowSelection={{ selectedRowKeys, onChange: (keys) => setSelectedRowKeys(keys) }}
          columns={columns}
          rowKey={(item) => item._id}
          dataSource={dataSource}
          loading={listIsLoading}
          scroll={{ x: 'max-content' }}
          pagination={{
            ...pagination,
            pageSizeOptions: PAGE_SIZES,
            showSizeChanger: true,
            showTotal: (count, range) => `${range[0]}–${range[1]} / ${count}`,
          }}
          onChange={handleTableChange}
          expandable={{
            expandedRowRender: (record) => (
              <ExpandedTableRow data={expandedRowData[record._id]} isLoading={expandLoading[record._id]} />
            ),
            onExpand: handleExpand,
            expandedRowKeys,
            onExpandedRowsChange: (keys) => setExpandedRowKeys(keys),
          }}
        />
      </section>
    </>
  );
}
