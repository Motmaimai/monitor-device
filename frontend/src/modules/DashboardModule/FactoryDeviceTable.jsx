import React, { useEffect, useRef, useState } from 'react';
import { ProTable } from '@ant-design/pro-components';
import { Button, Table, Typography } from 'antd';
import { FileExcelOutlined } from '@ant-design/icons';
import useLanguage from '@/locale/useLanguage';
import { Excel } from 'antd-table-saveas-excel';
const { Title } = Typography;

export default function FactoryDeviceTable({ data }) {
  const translate = useLanguage();
  const actionRef = useRef();
  const [dataSource, setDataSource] = useState();
  // Column cho bảng con (child parts)
  const childColumns = [
    {
      title: 'Phân Xưởng (Part)',
      dataIndex: 'part',
      key: 'part',
    },
    {
      title: 'Số lượng máy',
      dataIndex: 'count',
      key: 'count',
      align: 'center',
    },
  ];

  // Column bảng chính
  const columns = [
    {
      title: 'Nhà Máy (Factory)',
      dataIndex: 'factory',
      key: 'factory',
      ellipsis: true,
      search: false,
    },
    {
      title: 'Tổng số máy',
      dataIndex: 'count',
      key: 'count',
      align: 'center',
      search: false,
    },
  ];

  const flattenData = (list) => {
    const arr = [];
    list.forEach((factory) => {
      factory.child.forEach((part) => {
        arr.push({
          factory: factory.factory,
          part: part.part,
          count: part.count,
        });
      });
    });
    return arr;
  };

  const handelExportExcel = () => {
    const flat = flattenData(data);

    const excel = new Excel();
    excel
      .addSheet('Report')
      .addColumns([
        { title: translate('factory'), dataIndex: 'factory' },
        { title: translate('part'), dataIndex: 'part' },
        { title: translate('count'), dataIndex: 'count' },
      ])
      .addDataSource(flat)
      .saveAs('report_device_factory.xlsx');
  };

  useEffect(() => {
    if (Array.isArray(data)) {
      setDataSource(data);
    }
  }, [data]);

  return (
    <>
      <Title level={5}>Thống kê máy theo Nhà Máy & Phân Xưởng</Title>
      <ProTable
        actionRef={actionRef}
        columns={columns}
        dataSource={dataSource}
        rowKey={(record) => record.factory}
        pagination={false}
        search={false}
        toolBarRender={() => [
          // eslint-disable-next-line react/jsx-key
          <Button onClick={handelExportExcel}>
            <FileExcelOutlined />
            {translate('export_excel')}
          </Button>,
        ]}
        summary={(pageData) => {
          let total = 0;
          pageData.forEach((item) => {
            total += item.count || 0;
          });

          return (
            <ProTable.Summary.Row>
              <ProTable.Summary.Cell index={0}></ProTable.Summary.Cell>
              <ProTable.Summary.Cell index={1}>
                <b>Tổng</b>
              </ProTable.Summary.Cell>
              <ProTable.Summary.Cell index={2} align="center">
                <b>{total}</b>
              </ProTable.Summary.Cell>
            </ProTable.Summary.Row>
          );
        }}
        expandable={{
          expandedRowRender: (record) => (
            <Table
              columns={childColumns}
              dataSource={record.child}
              pagination={false}
              rowKey={(item) => item.part}
              size="small"
              summary={(pageData) => {
                let total = 0;
                pageData.forEach((item) => {
                  total += item.count || 0;
                });

                return (
                  <Table.Summary.Row>
                    <Table.Summary.Cell index={0}>
                      <b>Tổng</b>
                    </Table.Summary.Cell>
                    <Table.Summary.Cell index={1} align="center">
                      <b>{total}</b>
                    </Table.Summary.Cell>
                  </Table.Summary.Row>
                );
              }}
            />
          ),
        }}
      />
    </>
  );
}
