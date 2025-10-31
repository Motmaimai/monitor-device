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

function AddNewItem({ config, hasCreate = true }) {
  const navigate = useNavigate();
  const { ADD_NEW_ENTITY, entity } = config;

  const handleClick = () => {
    navigate(`/${entity.toLowerCase()}/create`);
  };

  if (hasCreate)
    return (
      <Button onClick={handleClick} type="primary" icon={<PlusOutlined />}>
        {ADD_NEW_ENTITY}
      </Button>
    );
  else return null;
}

export default function DataTable({ config, extra = [], headerAction = [], SearchForm }) {
  const translate = useLanguage();
  let { entity, dataTableColumns, create = true } = config;
  const { DATATABLE_TITLE } = config;

  const { result: listResult, isLoading: listIsLoading } = useSelector(selectListItems);

  const { pagination, items: dataSource } = listResult;

  const { monitorContextAction } = useMonitorContext();

  const [selectedRowKeys, setSelectedRowKeys] = useState([]);
  const [selectedRowItems, setSelectedRowItems] = useState([]);
  const [loadProcess, setLoadProcess] = useState(null);

  const { modal } = monitorContextAction;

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
      // <AddNewItem config={config} key={`${uniqueId()}`} hasCreate={create} />
    );
    return actions;
  };

  const handleButtonAction = (key) => {
    switch (key) {
      case 'export_excel':
        handelExportExcel();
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

  const handelExportExcel = () => {
    let columns = tableColumns.filter(function (element) {
      return element.key != 'hide' && element.key != 'action';
    });
    const data = dataSource.map((value) => {
      let software = '';
      value.program.forEach((element) => {
        software += `${element.appName} \n`;
      });
      return {
        ...value,
        software: software,
      };
    });
    const excel = new Excel();
    excel
      .addSheet(`${entity}`)
      .addColumns(columns)
      .addDataSource(data, {
        str2Percent: true,
      })
      .saveAs(`${entity}.xlsx`);
  };

  dataTableColumns = [
    ...dataTableColumns,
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
  ];

  const dispatch = useDispatch();

  const handelDataTableLoad = (pagination) => {
    const options = { page: pagination.current || 1, items: pagination.pageSize || 10 };
    dispatch(monitor.list({ entity, options }));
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
    const columns = [
      {
        title: translate('display_name'),
        dataIndex: 'DisplayName',
        key: 'DisplayName',
      },
      {
        title: translate('install_date'),
        dataIndex: 'InstallDate',
        key: 'InstallDate',
      },
    ];

    if (isLoading) {
      return (
        <div style={{ padding: '16px', textAlign: 'center' }}>
          <Spin />
        </div>
      );
    }

    if (!data) {
      return <div>No data found.</div>;
    }

    return <Table size="small" dataSource={data} columns={columns} />;
  };

  const dispatcher = () => {
    dispatch(monitor.list({ entity }));
  };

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
        size="small"
        bordered={true}
        rowSelection={rowSelection}
        columns={tableColumns}
        rowKey={(item) => item._id}
        dataSource={dataSource}
        pagination={pagination}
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
