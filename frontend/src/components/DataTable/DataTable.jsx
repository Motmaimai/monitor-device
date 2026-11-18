import { useCallback, useEffect } from 'react';
import {
  EyeOutlined,
  EditOutlined,
  DeleteOutlined,
  EllipsisOutlined,
  ReloadOutlined,
  PlusOutlined,
} from '@ant-design/icons';
import { Descriptions, Dropdown, Table, Button } from 'antd';
import { PageHeader } from '@ant-design/pro-layout';

import { useSelector, useDispatch } from 'react-redux';
import { crud } from '@/redux/crud/actions';
import { selectListItems } from '@/redux/crud/selectors';
import useLanguage from '@/locale/useLanguage';

import useResponsiveTable from '@/hooks/useResponsiveTable';
import { useCrudContext } from '@/context/crud';
import { useSearchParams } from 'react-router-dom';

function AddNewItem({ config }) {
  const { crudContextAction } = useCrudContext();
  const { collapsedBox, panel } = crudContextAction;
  const { ADD_NEW_ENTITY } = config;

  const handelClick = () => {
    panel.open();
    collapsedBox.close();
  };
  if (ADD_NEW_ENTITY) {
    return (
      <Button onClick={handelClick} type="primary" icon={<PlusOutlined />}>
        {ADD_NEW_ENTITY}
      </Button>
    );
  }
  return <></>;
}
export default function DataTable({ config, extra = [], searchTable }) {
  let { entity, dataTableColumns, actionButton = true, DATATABLE_TITLE } = config;
  const [searchParams, setSearchParams] = useSearchParams();
  const { crudContextAction } = useCrudContext();
  const { panel, collapsedBox, modal, readBox, editBox, advancedBox } = crudContextAction;
  const translate = useLanguage();

  const items = [
    {
      label: translate('Show'),
      key: 'read',
      icon: <EyeOutlined />,
    },
    {
      label: translate('Edit'),
      key: 'edit',
      icon: <EditOutlined />,
    },
    ...extra,
    {
      type: 'divider',
    },

    {
      label: translate('Delete'),
      key: 'delete',
      icon: <DeleteOutlined />,
    },
  ];

  const handleRead = (record) => {
    dispatch(crud.currentItem({ data: record }));
    panel.open();
    collapsedBox.open();
    readBox.open();
  };
  function handleEdit(record) {
    dispatch(crud.currentItem({ data: record }));
    dispatch(crud.currentAction({ actionType: 'update', data: record }));
    editBox.open();
    panel.open();
    collapsedBox.open();
  }
  function handleDelete(record) {
    dispatch(crud.currentAction({ actionType: 'delete', data: record }));
    modal.open();
  }

  function handleUpdatePassword(record) {
    dispatch(crud.currentItem({ data: record }));
    dispatch(crud.currentAction({ actionType: 'update', data: record }));
    advancedBox.open();
    panel.open();
    collapsedBox.open();
  }

  dataTableColumns = [
    ...dataTableColumns,
    actionButton
      ? {
          title: '',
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

                    case 'delete':
                      handleDelete(record);
                      break;
                    case 'updatePassword':
                      handleUpdatePassword(record);
                      break;

                    default:
                      break;
                  }
                  // else if (key === '2')handleCloseTask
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
        }
      : {},
  ];

  const { result: listResult, isLoading: listIsLoading } = useSelector(selectListItems);

  const { pagination, items: dataSource } = listResult;

  const dispatch = useDispatch();

  const handelDataTableLoad = useCallback(
    (pagination) => {
      setSearchParams({
        ...Object.fromEntries(searchParams.entries()),
        page: pagination.current || 1,
        items: pagination.pageSize || 20,
      });
    },
    [searchParams, setSearchParams]
  );
  const dispatcher = () =>
    dispatch(
      crud.list({
        entity,
        options: { page: 1, items: 20, ...Object.fromEntries(searchParams.entries()) },
      })
    );
  useEffect(() => {
    dispatch(
      crud.list({
        entity,
        options: { page: 1, items: 20, ...Object.fromEntries(searchParams.entries()) },
      })
    );
  }, [entity, searchParams, dispatch]);

  const { expandedRowData, tableColumns, tableHeader } = useResponsiveTable(
    dataTableColumns,
    items
  );

  return (
    <>
      <div ref={tableHeader}>
        <PageHeader
          onBack={() => window.history.back()}
          title={DATATABLE_TITLE}
          ghost={false}
          extra={[
            <Button onClick={dispatcher} key="refresh" icon={<ReloadOutlined />}>
              {translate('refresh')}
            </Button>,
            <AddNewItem key="add" config={config} />,
          ]}
          style={{
            padding: '20px 0px',
          }}
        >
          {searchTable}
        </PageHeader>
      </div>
      <Table
        columns={tableColumns}
        rowKey={(item) => item._id}
        dataSource={dataSource}
        pagination={{ ...pagination, pageSize: Number(pagination.pageSize || 20) }}
        loading={listIsLoading}
        onChange={handelDataTableLoad}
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
