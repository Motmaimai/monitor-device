import { useEffect, useState } from 'react';
import {
  EyeOutlined,
  EditOutlined,
  DeleteOutlined,
  FilePdfOutlined,
  RedoOutlined,
  PlusOutlined,
  EllipsisOutlined,
  FileExcelOutlined,
} from '@ant-design/icons';
import { Descriptions, Dropdown, Button, Flex, Progress, Spin, Card, Table } from 'antd';
import { PageHeader } from '@ant-design/pro-layout';

import { useSelector, useDispatch } from 'react-redux';
import useLanguage from '@/locale/useLanguage';
import { monitor } from '@/redux/monitor/actions';
import { selectListItems } from '@/redux/monitor/selectors';
import { useMonitorContext } from '@/context/monitor';
import { generate as uniqueId } from 'shortid';
import { useNavigate } from 'react-router-dom';

import useResponsiveTable from '@/hooks/useResponsiveTable';
import { Excel } from 'antd-table-saveas-excel';
import SearchTable from './SearchTable';
import { ProTable } from '@ant-design/pro-components';
import { request } from '@/request';
import ExpandedTableRow from './ExpandedTableRow';
import { selectAuth } from '@/redux/auth/selectors';

export default function DataTable({ config, extra = [], headerAction = [], SearchForm }) {
  const translate = useLanguage();
  let { entity, dataTableColumns, create = true } = config;
  const { DATATABLE_TITLE } = config;
  const { current: authCurrent } = useSelector(selectAuth);
  const { result: listResult, isLoading: listIsLoading } = useSelector(selectListItems);

  const { pagination, items: dataSource } = listResult;

  const { state, monitorContextAction } = useMonitorContext();

  const [selectedRowKeys, setSelectedRowKeys] = useState([]);
  const [selectedRowItems, setSelectedRowItems] = useState([]);
  const [summaryCount, setSummaryCount] = useState({});
  const [buttonActionLoading, setButtonActionLoading] = useState(new Map());
  const [loadProcess, setLoadProcess] = useState(null);
  const [options, setOptions] = useState({});
  const { modal, modalChangeInfo, optionSearch } = monitorContextAction;
  const { searchOption } = state;

  const items = [
    {
      label: translate('edit'),
      key: 'edit',
      icon: <EditOutlined />,
    },
    {
      label: translate('read'),
      key: 'read',
      icon: <EyeOutlined />,
    },
    {
      label: translate('monitor'),
      key: 'monitor',
      icon: <FilePdfOutlined />,
    },
    ...extra,
    {
      type: 'divider',
    },
    {
      label: translate('delete'),
      key: 'delete',
      icon: <DeleteOutlined />,
    },
  ];

  const buttons = [
    {
      label: translate('export_excel'),
      key: 'export_excel',
      icon: <FileExcelOutlined />,
    },
    ...headerAction,
  ];

  const navigate = useNavigate();

  const buttonActions = () => {
    let actions = [];
    buttons.forEach((element) => {
      actions.push(
        <Button
          loading={buttonActionLoading.get(element.key)}
          onClick={() => {
            handleButtonAction(element.key);
          }}
          key={`${uniqueId()}`}
          icon={element.icon}
        >
          {element.label}
        </Button>
      );
    });
    actions.push(
      <Button onClick={handelDataTableLoad} key={`${uniqueId()}`} icon={<RedoOutlined />}>
        {translate('refresh')}
      </Button>
    );
    return actions;
  };

  const handleButtonAction = (key) => {
    let map = new Map();
    map.set(key, true);
    setButtonActionLoading(map);
    switch (key) {
      case 'export_excel':
        handelExportExcel().then(() => {
          buttonActionLoading.delete(key);
          setButtonActionLoading(buttonActionLoading);
        });
        break;
      case 'device_change':
        request.get({ entity: '/device-history/scan-change' }).then((result) => {
          if (result.success) {
            modalChangeInfo.open(result.result);
            buttonActionLoading.delete(key);
            setButtonActionLoading(buttonActionLoading);
          }
        });
        break;
    }
  };

  const handleEdit = (record) => {
    dispatch(monitor.currentAction({ actionType: 'update', data: record }));
    navigate(`/${entity}/update/${record._id}`);
  };

  const handleRead = (record) => {
    dispatch(monitor.currentItem({ data: record }));
    navigate(`/${entity}/read/${record._id}`);
  };

  const handleMonitor = (record) => {
    dispatch(monitor.currentItem({ data: record }));
    navigate(`/${entity}/monitor/${record._id}`);
  };

  const handleEventLog = (record) => {
    dispatch(monitor.currentItem({ data: record }));
    navigate(`/${entity}/event-log/${record._id}`);
  };

  const handleHistory = (record) => {
    dispatch(monitor.currentItem({ data: record }));
    navigate(`/${entity}/history/${record._id}`);
  };

  const handleDelete = (record) => {
    dispatch(monitor.currentAction({ actionType: 'delete', data: record }));
    modal.open();
  };

  const handelExportExcel = async () => {
    await request
      .list({ entity: entity, options: { ...options, items: pagination.total } })
      .then((result) => {
        let data = result.result;
        let columns = tableColumns.filter(function (element) {
          return element.key != 'hide' && element.key != 'action';
        });
        const excel = new Excel();
        excel
          .addSheet(`${entity}`)
          .addColumns(columns)
          .addDataSource(data, {
            str2Percent: true,
          })
          .saveAs(`${entity}.xlsx`);
      });
  };

  dataTableColumns = [
    ...dataTableColumns,
    ...(authCurrent?.role === 'admin'
      ? [
          {
            title: translate('action'),
            key: 'action',
            render: (_, record) => (
              <Dropdown
                menu={{
                  items,
                  onClick: ({ key }) => {
                    switch (key) {
                      case 'read':
                        handleRead(record);
                        break;
                      case 'edit':
                        handleEdit(record);
                        break;
                      case 'monitor':
                        handleMonitor(record);
                        break;
                      case 'event-log':
                        handleEventLog(record);
                        break;
                      case 'delete':
                        handleDelete(record);
                        break;
                      case 'history':
                        handleHistory(record);
                        break;
                      default:
                        break;
                    }
                  },
                }}
                trigger={['click']}
              >
                <EllipsisOutlined
                  style={{ cursor: 'pointer', fontSize: '24px' }}
                  onClick={(e) => e.preventDefault()}
                />
              </Dropdown>
            ),
          },
        ]
      : []),
  ];

  const dispatch = useDispatch();

  const handelDataTableLoad = (pagination) => {
    const option = { ...options, page: pagination.current || 1, items: pagination.pageSize || 10 };
    setOptions(option);
  };

  const handelSelectedRow = () => {
    console.log(selectedRowKeys);
  };

  const onSelectChange = (newSelectedRowKeys, selectedRows) => {
    setSelectedRowItems(selectedRows);
    setSelectedRowKeys(newSelectedRowKeys);
  };

  const rowSelection = {
    selectedRowKeys,
    onChange: onSelectChange,
  };

  const [expandedRowKeys, setExpandedRowKeys] = useState([]);
  const [expandedRowData, setExpandedRowData] = useState({});
  const [loading, setLoading] = useState({});

  const handleExpand = async (expanded, record) => {
    if (expanded) {
      const key = record._id;
      let url = `device/check-installed-apps/${record._id}`;
      request
        .get({ entity: url })
        .then((response) => {
          setLoading((prev) => ({ ...prev, [key]: true }));
          setExpandedRowData((prev) => ({ ...prev, [key]: response.result }));
        })
        .finally(() => {
          setLoading((prev) => ({ ...prev, [key]: false }));
        });
    }
  };

  const renderExpandedRow = (record) => {
    const key = record._id;
    const isLoading = loading[key];
    const data = expandedRowData[key];

    return <ExpandedTableRow data={data} isLoading={isLoading} />;
  };

  const getSummaryCount = (options = {}) => {
    request.get({ entity: '/device/summary-count', options: options }).then((result) => {
      setSummaryCount(result.result);
    });
  };

  const dispatcher = () => {
    getSummaryCount();
    dispatch(monitor.list({ entity }));
  };

  useEffect(() => {
    if (options) {
      getSummaryCount(options);
      dispatch(monitor.list({ entity, options }));
    }
  }, [options]);

  useEffect(() => {
    if (searchOption.data) {
      setOptions({ ...searchOption.data });
    }
  }, [searchOption]);

  useEffect(() => {
    const controller = new AbortController();
    dispatcher();
    return () => {
      controller.abort();
    };
  }, []);

  const { tableColumns, tableHeader } = useResponsiveTable(dataTableColumns, items);

  return (
    <>
      <div ref={tableHeader}>
        <PageHeader
          title={DATATABLE_TITLE}
          ghost={true}
          extra={buttonActions()}
          style={{
            padding: '20px 0px',
          }}
        >
          {(() => {
            if (loadProcess != null) {
              return (
                <Flex gap="small" vertical style={{ padding: '0px 0px 10px 0px' }}>
                  <Progress percent={loadProcess} />
                </Flex>
              );
            }
            return null;
          })()}
          <SearchTable config={config} SearchForm={SearchForm} />
        </PageHeader>
      </div>
      <ProTable
        key={`${uniqueId()}`}
        // eslint-disable-next-line react/jsx-key
        toolBarRender={() => [
          // eslint-disable-next-line react/jsx-key
          <Button>
            {translate('online')} - {summaryCount.online}
          </Button>,
          // eslint-disable-next-line react/jsx-key
          <Button>
            {translate('infringement')} - {summaryCount.infringement}
          </Button>,
          // eslint-disable-next-line react/jsx-key
          <Button>
            {translate('total')} - {pagination.total}
          </Button>,
        ]}
        size="small"
        bordered={true}
        rowSelection={rowSelection}
        columns={tableColumns}
        rowKey={(item) => item._id}
        dataSource={dataSource}
        pagination={{
          ...pagination,
          pageSizeOptions: [20, 50, 100, pagination.total],
          showSizeChanger: true,
        }}
        loading={listIsLoading}
        onChange={handelDataTableLoad}
        search={false}
        expandable={{
          expandedRowRender: renderExpandedRow,
          onExpand: handleExpand,
          expandedRowKeys,
          onExpandedRowsChange: (keys) => setExpandedRowKeys(keys),
        }}
      />
    </>
  );
}
