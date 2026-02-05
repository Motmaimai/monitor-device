import React, { useEffect, useState } from 'react';
import { Card, Progress, Tag, Table, Button } from 'antd';

import useLanguage from '@/locale/useLanguage';
import { useDispatch } from 'react-redux';
import { useNavigate } from 'react-router-dom';
import { monitor } from '@/redux/monitor/actions';
import { ArrowRightOutlined } from '@ant-design/icons';

const getStatus = (ram) => {
  const max = Math.max(ram);

  if (max >= 80) return { text: 'Critical', color: 'red' };
  if (max >= 60) return { text: 'Warning', color: 'orange' };
  return { text: 'Normal', color: 'green' };
};

export default function DeviceHighUsage({ data }) {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const translate = useLanguage();
  const columns = [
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
      title: 'CPU Usage',
      dataIndex: 'cpu',
      key: 'cpu',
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
      key: 'ram',
      render: (value) => (
        <Progress
          percent={value?.toFixed(0)}
          size="small"
          status={value >= 80 ? 'exception' : 'active'}
        />
      ),
    },
    {
      title: translate('status'),
      key: 'status',
      render: (_, record) => {
        const status = getStatus(record.ram);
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

  const handleMonitor = (record) => {
    dispatch(monitor.currentItem({ data: record }));
    navigate(`/device/monitor/${record._id}`);
  };
  return (
    <>
      <Card
        title={translate('high_resource_usage')}
        style={{
          borderRadius: 8,
          boxShadow: '0 2px 8px rgba(0,0,0,0.06)',
        }}
      >
        <Table rowKey="_id" columns={columns} dataSource={data} size="middle" />
      </Card>
    </>
  );
}
