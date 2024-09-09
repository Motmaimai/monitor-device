import { Component, useEffect, useState } from 'react';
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
import { Descriptions, Dropdown, Table, Button, message, Flex, Progress } from 'antd';
import { PageHeader } from '@ant-design/pro-layout';

import { useSelector, useDispatch } from 'react-redux';
import useLanguage from '@/locale/useLanguage';
import { monitor } from '@/redux/monitor/actions';
import { selectListAllItem, selectListItems } from '@/redux/monitor/selectors';
import { useMonitorContext } from '@/context/monitor';
import { generate as uniqueId } from 'shortid';
import { useNavigate } from 'react-router-dom';

import useResponsiveTable from '@/hooks/useResponsiveTable';
import { Excel } from 'antd-table-saveas-excel';
import useWebSocket, { ReadyState } from 'react-use-websocket';
import serviceMessage from '@/utils/serviceMessage';
import columnsCheckLicenses from '@/utils/columnCheckLicense';
import SearchTable from './SearchTable';
import { ProTable } from '@ant-design/pro-components';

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
  const { result: listAll } = useSelector(selectListAllItem);

  const { pagination, items: dataSource } = listResult;

  const { monitorContextAction } = useMonitorContext();

  const [selectedRowKeys, setSelectedRowKeys] = useState([]);
  const [selectedRowItems, setSelectedRowItems] = useState([]);
  const [loadProcess, setLoadProcess] = useState(null);
  const [dataCheckSheet, setDataCheckSheet] = useState([]);
  const [columnCheckSheet, setColumnCheckSheet] = useState([]);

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
      </Button>,
      <AddNewItem config={config} key={`${uniqueId()}`} hasCreate={create} />
    );
    return actions;
  };

  const handleButtonAction = (key) => {
    switch (key) {
      case 'export_excel':
        handelExportExcel();
        break;
      case 'check_license':
        handleCheckLicense();
        break;
    }
  };

  const handleCheckLicense = () => {
    setLoadProcess(0);
    let count = 0;
    const DEVICE_INFO = 'DEVICE_INFO';
    const check_license_data = [];
    selectedRowItems.forEach((element) => {
      const network = element.networkInterfaces.find((x) => {
        return x.default;
      });

      let url = `ws://${network.ip4}:8000`;
      let socket = new WebSocket(url);
      socket.onopen = () => {
        if (socket.readyState === ReadyState.OPEN) {
          serviceMessage.type = DEVICE_INFO;
          socket.send(JSON.stringify(serviceMessage));
          socket.onmessage = (message) => {
            let data = JSON.parse(message.data);
            check_license_data.push(data.data);
            socket.close();
          };
        }
      };
      socket.onclose = () => {
        count++;
        if (count == selectedRowItems.length) {
          setDataCheckSheet(check_license_data);
          softwareCheck();
        }
      };
    });
  };

  const softwareCheck = () => {
    let entity = 'software-check';
    dispatch(monitor.softwareCheck({ entity }));
  };

  useEffect(() => {
    let software = [];
    if (Array.isArray(listAll)) {
      listAll.forEach((element) => {
        software.push({
          title: element.identify,
          dataIndex: element.identify,
          key: element.identify,
        });
      });
      let softwareColumns = {
        title: 'Software',
        children: [
          {
            title: 'Window',
            dataIndex: ['os', 'distro'],
            key: ['os', 'distro'],
          },
          {
            title: 'Office',
            dataIndex: 'office',
            key: 'office',
          },
          ...software,
        ],
      };
      columnsCheckLicenses.push(softwareColumns);
      mapProgramCheckLicense(listAll, columnsCheckLicenses, dataCheckSheet);
    }
  }, [listAll]);

  const mapProgramCheckLicense = (softwareColumns, columns, dataSource) => {
    if (Array.isArray(dataSource) && Array.isArray(softwareColumns)) {
      dataSource.forEach((device, index) => {
        device.program.forEach((program) => {
          softwareColumns.forEach((checked) => {
            if (program.appIdentifier == checked.identify) {
              dataSource[index][
                checked.identify
              ] = `${program.appIdentifier} | ${program.appVersion}`;
            }
          });
        });
        let process = (index + 1 / dataSource.length) * 100;
        setLoadProcess(process);
      });
      const excel = new Excel();
      excel
        .addSheet(`Check License`)
        .addColumns(columns)
        .addDataSource(dataSource, {
          str2Percent: true,
        })
        .saveAs(`Check_License.xlsx`);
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

    const excel = new Excel();
    excel
      .addSheet(`${entity}`)
      .addColumns(columns)
      .addDataSource(dataSource, {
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
    console.log('selectedRowKeys changed: ', newSelectedRowKeys);
    console.log('selectedRows changed: ', selectedRows);
    setSelectedRowItems(selectedRows);
    setSelectedRowKeys(newSelectedRowKeys);
  };

  const rowSelection = {
    selectedRowKeys,
    onChange: onSelectChange,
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

  const { expandedRowData, tableColumns, tableHeader } = useResponsiveTable(
    dataTableColumns,
    items
  );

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
        expandable={
          expandedRowData.length
            ? {
                expandedRowRender: (record) => (
                  <Descriptions title="" bordered column={1}>
                    {expandedRowData.map((item, index) => {
                      return (
                        <Descriptions.Item key={index} label={item.title}>
                          {item.render?.(record[item.dataIndex])?.children
                            ? item.render?.(record[item.dataIndex])?.children
                            : item.render?.(record[item.dataIndex])
                            ? item.render?.(record[item.dataIndex])
                            : Array.isArray(item.dataIndex)
                            ? record[item.dataIndex[0]]?.[item.dataIndex[1]]
                            : record[item.dataIndex]}
                        </Descriptions.Item>
                      );
                    })}
                  </Descriptions>
                ),
              }
            : null
        }
      />
    </>
  );
}
