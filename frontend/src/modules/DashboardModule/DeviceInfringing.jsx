import React, { useMemo, useState } from 'react';
import { Table, Card, Tag, Space, Button } from 'antd';
import useLanguage from '@/locale/useLanguage';
import { ArrowRightOutlined } from '@ant-design/icons';
import { useDispatch } from 'react-redux';
import { useNavigate } from 'react-router-dom';
import { monitor } from '@/redux/monitor/actions';

export default function DeviceInfringing({ data }) {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const translate = useLanguage();
  const columns = [
    {
      title: translate('hostname'),
      dataIndex: 'hostname',
    },
    {
      title: translate('ip4'),
      dataIndex: 'ip4',
    },
    {
      title: translate('infringing_software'),
      dataIndex: 'infringingSoftware',
      render: (list) => {
        if (!list?.length) return '-';

        const preview = list.slice(0, 2);
        const remaining = list.length - preview.length;

        return (
          <Space wrap>
            {preview.map((s) => (
              <Tag key={s} color="volcano">
                {s}
              </Tag>
            ))}

            {remaining > 0 && <Tag>+{remaining} more</Tag>}
          </Space>
        );
      },
    },
    {
      title: translate('software_count'),
      dataIndex: 'infringingSoftware',
      width: 150,
      sorter: (a, b) => (a.infringingSoftware?.length || 0) - (b.infringingSoftware?.length || 0),
      render: (list) => <Tag color="red">{list?.length || 0}</Tag>,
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
    navigate(`/device/monitor/${record.deviceId}`);
  };

  return (
    <Card title={translate('device_infringing_software')}>
      <Table
        rowKey="deviceId"
        columns={columns}
        dataSource={data}
        pagination={{
          pageSize: 20,
          showSizeChanger: true,
        }}
      />
    </Card>
  );
}
