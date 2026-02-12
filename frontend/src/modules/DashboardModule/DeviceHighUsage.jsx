import React, { useEffect, useState } from 'react';
import { Card, Progress, Tag, Table, Button, Statistic, Modal, Flex, Space } from 'antd';

import useLanguage from '@/locale/useLanguage';
import { useDispatch } from 'react-redux';
import { useNavigate } from 'react-router-dom';
import { monitor } from '@/redux/monitor/actions';
import { ArrowRightOutlined, FileExcelOutlined, WarningOutlined } from '@ant-design/icons';
import { Excel } from 'antd-table-saveas-excel';

const getStatus = (cpu, ram) => {
  const max = Math.max(cpu, ram);

  if (max >= 80) return { text: 'Critical', color: 'red' };
  if (max >= 60) return { text: 'Warning', color: 'orange' };
  return { text: 'Normal', color: 'green' };
};

export default function DeviceHighUsage({ data }) {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const translate = useLanguage();
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [pagination, setPagination] = useState({
    current: 1,
    pageSize: 20,
    showSizeChanger: true,
  });

  const showModal = () => {
    setIsModalOpen(true);
  };

  const handleCancel = () => {
    setIsModalOpen(false);
  };

  const columns = [
    {
      title: translate('no'),
      key: 'index',
      render: (_, __, index) => (pagination.current - 1) * pagination.pageSize + index + 1,
    },
    {
      title: translate('hostname'),
      dataIndex: 'hostname',
      key: 'hostname',
      ellipsis: true,
    },
    {
      title: translate('ip4'),
      dataIndex: 'ip4',
      key: 'ip4',
      ellipsis: true,
    },
    {
      title: translate('CPU_usage'),
      dataIndex: 'cpu',
      key: 'hide',
      render: (value) => (
        <Progress
          percent={value?.toFixed(0)}
          size="small"
          status={value >= 80 ? 'exception' : 'active'}
        />
      ),
    },
    {
      title: translate('CPU_usage'),
      dataIndex: 'cpu',
      hidden: true,
      render: (value) => value?.toFixed(0),
    },
    {
      title: translate('ram_usage'),
      dataIndex: 'ram',
      key: 'hide',
      render: (value) => (
        <Progress
          percent={value?.toFixed(0)}
          size="small"
          status={value >= 80 ? 'exception' : 'active'}
        />
      ),
    },
    {
      title: translate('ram_usage'),
      dataIndex: 'ram',
      hidden: true,
      render: (value) => value?.toFixed(0),
    },
    {
      title: translate('status'),
      dataIndex: 'status',
      render: (_, record) => {
        const status = getStatus(record.cpu, record.ram);
        return <Tag color={status.color}>{status.text}</Tag>;
      },
    },
    {
      title: translate('action'),
      key: 'action',
      render: (_, record) => {
        return (
          <Button
            onClick={() => {
              handleMonitor(record);
            }}
            icon={<ArrowRightOutlined />}
          >
            {translate('monitor')}
          </Button>
        );
      },
    },
  ];
  const handelExportExcel = async () => {
    let columnEx = columns.filter(function (element) {
      return element.key != 'hide' && element.key != 'action';
    });
    const excel = new Excel();
    excel
      .addSheet(`device-high-usage`)
      .addColumns(columnEx)
      .addDataSource(data, {
        str2Percent: true,
      })
      .saveAs(`device-high-usage.xlsx`);
  };
  const handleMonitor = (record) => {
    dispatch(monitor.currentItem({ data: record }));
    navigate(`/device/monitor/${record._id}`);
  };
  return (
    <>
      <Card>
        <div style={{ display: 'flex', justifyContent: 'space-between' }}>
          <Statistic
            title={translate('high_resource_usage')}
            value={data.length}
            valueStyle={{ color: '#faad14', fontWeight: 600 }}
            prefix={<WarningOutlined />}
          />
          <Button style={{ marginTop: 15 }} onClick={showModal} disabled={data.length === 0}>
            {translate('view_details')}
          </Button>
        </div>
      </Card>
      <Modal
        title={translate('high_resource_usage_details')}
        open={isModalOpen}
        onCancel={handleCancel}
        okButtonProps={{ style: { display: 'none' } }}
        cancelButtonProps={{ style: { display: 'none' } }}
        width={1200}
      >
        <Space style={{ float: 'right', marginBottom: 10 }}>
          <Button icon={<FileExcelOutlined />} onClick={handelExportExcel}>
            {translate('export_to_excel')}
          </Button>
        </Space>
        <Table
          rowKey="_id"
          columns={columns}
          dataSource={data}
          size="small"
          pagination={pagination}
          onChange={(p) => setPagination(p)}
        />
      </Modal>
    </>
  );
}
