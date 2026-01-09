import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  EyeOutlined,
  EditOutlined,
  DeleteOutlined,
  FilePdfOutlined,
  RedoOutlined,
  EllipsisOutlined,
  FileExcelOutlined,
  SettingOutlined,
  ArrowDownOutlined,
  ScheduleOutlined,
  UsbOutlined,
} from '@ant-design/icons';
import { Dropdown, Button, Flex, Progress } from 'antd';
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
import { ProTable } from '@ant-design/pro-components';
import { request } from '@/request';
import ExpandedTableRow from './ExpandedTableRow';
import { selectAuth } from '@/redux/auth/selectors';

export default function DataTable({ config, extra = [], headerAction = [], searchForm }) {
  const [searchParams, setSearchParams] = useSearchParams();
  const translate = useLanguage();
  let { entity, dataTableColumns, create = true } = config;
  const { DATATABLE_TITLE } = config;
  const { current: authCurrent } = useSelector(selectAuth);
  const { result: listResult, isLoading: listIsLoading } = useSelector(selectListItems);
  const { pagination, items: dataSource } = listResult;
  const { monitorContextAction } = useMonitorContext();
  const [selectedRowKeys, setSelectedRowKeys] = useState([]);
  const [selectedRowItems, setSelectedRowItems] = useState([]);
  const [summaryCount, setSummaryCount] = useState({});
  const [buttonActionLoading, setButtonActionLoading] = useState(new Map());
  const [loadProcess, setLoadProcess] = useState(null);
  const { modal, modalChangeInfo, modalSoftWare } = monitorContextAction;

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
    {
      label: translate('history'),
      key: 'history',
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
    {
      type: 'divider',
    },
    {
      label: translate('soft-ware-check'),
      key: 'soft-ware-check',
      icon: <DeleteOutlined />,
    },
    {
      type: 'divider',
    },
    {
      label: translate('block-install'),
      key: 'block-install',
      icon: <ArrowDownOutlined />,
    },
    {
      label: translate('block-setting'),
      key: 'block-setting',
      icon: <SettingOutlined />,
    },
    {
      label: translate('block-task-manager'),
      key: 'block-task-manager',
      icon: <ScheduleOutlined />,
    },
    {
      label: translate('block-usb'),
      key: 'block-usb',
      icon: <UsbOutlined />,
    },
  ];

  const getRowActions = (record, role) => {
    if (role === 'tracker') {
      return [
        {
          label: translate('soft-ware-check'),
          key: 'soft-ware-check',
          icon: <DeleteOutlined />,
        },
      ];
    }
    return [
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
      {
        label: translate('history'),
        key: 'history',
        icon: <FilePdfOutlined />,
      },
      { type: 'divider' },

      {
        label: translate('delete'),
        key: 'delete',
        icon: <DeleteOutlined />,
      },
      {
        type: 'divider',
      },
      {
        label: translate('soft-ware-check'),
        key: 'soft-ware-check',
        icon: <DeleteOutlined />,
      },
      { type: 'divider' },

      // --- BLOCK / UNBLOCK dynamic ---
      {
        label: record.options?.blockInstall
          ? translate('unblock-install')
          : translate('block-install'),
        key: record.options?.blockInstall ? 'unblock-install' : 'block-install',
        icon: <ArrowDownOutlined />,
      },
      {
        label: record.options?.blockSetting
          ? translate('unblock-setting')
          : translate('block-setting'),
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
  };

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
      if (!element.role) {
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
      }
      if (authCurrent.role === element.role)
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
      case 'export_excel_by_part':
        handelExportExcelByPart().then(() => {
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

  const handleBlockSetting = (record) => {
    request.post({ entity: `${entity}/block-setting/${record._id}` });
  };
  const handleBlockInstall = (record) => {
    request.post({ entity: `${entity}/block-install/${record._id}` });
  };
  const handleBlockTaskManager = (record) => {
    request.post({ entity: `${entity}/block-task-manager/${record._id}` });
  };
  const handleBlockUsb = (record) => {
    request.post({ entity: `${entity}/block-usb/${record._id}` });
  };

  const handleUnblockSetting = (record) => {
    request.post({ entity: `${entity}/unblock-setting/${record._id}` });
  };
  const handleUnblockInstall = (record) => {
    request.post({ entity: `${entity}/unblock-install/${record._id}` });
  };
  const handleUnblockTaskManager = (record) => {
    request.post({ entity: `${entity}/unblock-task-manager/${record._id}` });
  };
  const handleUnblockUsb = (record) => {
    request.post({ entity: `${entity}/unblock-usb/${record._id}` });
  };

  const handleDelete = (record) => {
    dispatch(monitor.currentAction({ actionType: 'delete', data: record }));
    modal.open();
  };

  const handleSoftWareCheck = (record) => {
    modalSoftWare.open(record);
  };

  const handelExportExcel = async () => {
    const params = Object.fromEntries(searchParams.entries());
    await request
      .list({ entity: entity, options: { ...params, items: pagination.total } })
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

  const handelExportExcelByPart = async () => {
    const factories = await request.listAll({ entity: 'factory' });
    if (factories.success) {
      for (const factory of factories.result || []) {
        const options = { factory: factory._id };
        const parts = await request.listAll({ entity: 'part', options });
        if (parts.success) {
          for (const part of parts.result || []) {
            const devices = await request.listAll({
              entity: entity,
              options: { factory: factory._id, part: part._id },
            });
            if (devices.success) {
              const data3 = devices.result;
              let columns = tableColumns.filter(function (element) {
                return element.key != 'hide' && element.key != 'action';
              });
              const excel = new Excel();
              excel
                .addSheet(`${entity}`)
                .addColumns(columns)
                .addDataSource(data3, {
                  str2Percent: true,
                })
                .saveAs(`${entity}_${factory.name}_${part.name}.xlsx`);
            }
          }
        }
      }
    }
  };

  dataTableColumns = [
    ...dataTableColumns,
    ...(authCurrent?.role === 'admin'
      ? [
          {
            title: translate('action'),
            key: 'action',
            render: (_, record) => {
              return (
                <Dropdown
                  menu={{
                    items: getRowActions(record),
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
                        case 'block-setting':
                          handleBlockSetting(record);
                          break;
                        case 'block-install':
                          handleBlockInstall(record);
                          break;
                        case 'block-task-manager':
                          handleBlockTaskManager(record);
                          break;
                        case 'block-usb':
                          handleBlockUsb(record);
                          break;
                        case 'unblock-setting':
                          handleUnblockSetting(record);
                          break;
                        case 'unblock-install':
                          handleUnblockInstall(record);
                          break;
                        case 'unblock-task-manager':
                          handleUnblockTaskManager(record);
                          break;
                        case 'unblock-usb':
                          handleUnblockUsb(record);
                          break;
                        case 'soft-ware-check':
                          handleSoftWareCheck(record);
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
              );
            },
          },
        ]
      : [
          {
            title: translate('action'),
            key: 'action',
            render: (_, record) => {
              return (
                <Dropdown
                  menu={{
                    items: getRowActions(record, 'tracker'),
                    onClick: ({ key }) => {
                      switch (key) {
                        case 'soft-ware-check':
                          handleSoftWareCheck(record);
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
              );
            },
          },
        ]),
  ];

  const dispatch = useDispatch();

  const handelDataTableLoad = (pagination) => {
    const params = Object.fromEntries(searchParams.entries());
    const option = {
      ...params,
      page: pagination.current || 1,
      items: pagination.pageSize || 10,
    };
    setSearchParams(option);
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

  useEffect(() => {
    const params = Object.fromEntries(searchParams.entries());
    if (params) {
      getSummaryCount(params);
      dispatch(monitor.list({ entity, options: params }));
    }
  }, [searchParams]);

  useEffect(() => {
    const controller = new AbortController();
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
          {searchForm}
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
