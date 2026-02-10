import React, { useMemo, useState } from 'react';
import { Table, Card, Tag, Space, Button, Statistic, Modal } from 'antd';
import useLanguage from '@/locale/useLanguage';
import { ArrowRightOutlined, CloseSquareOutlined } from '@ant-design/icons';
import { useDispatch } from 'react-redux';
import { useNavigate } from 'react-router-dom';
import { monitor } from '@/redux/monitor/actions';

export default function DeviceInfringing({ data }) {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const translate = useLanguage();
  const [isModalOpen, setIsModalOpen] = useState(false);

  const showModal = () => {
    setIsModalOpen(true);
  };

  const handleCancel = () => {
    setIsModalOpen(false);
  };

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
      width: 100,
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
    <>
      <Card>
        <div style={{ display: 'flex', justifyContent: 'space-between' }}>
          <Statistic
            title={translate('infringing_software_count')}
            value={data.length}
            valueStyle={{ color: '#ff4d4f', fontWeight: 600 }}
            prefix={<CloseSquareOutlined />}
          />
          <Button style={{ marginTop: 15 }} onClick={showModal} disabled={data.length === 0}>
            {translate('view_details')}
          </Button>
        </div>
      </Card>
      <Modal
        title={translate('infringing_software_details')}
        open={isModalOpen}
        onCancel={handleCancel}
        okButtonProps={{ style: { display: 'none' } }}
        cancelButtonProps={{ style: { display: 'none' } }}
        width={1200}
      >
        <Table
          rowKey="deviceId"
          columns={columns}
          dataSource={data}
          pagination={{
            showSizeChanger: true,
            pageSize: 20,
          }}
          size="small"
        />
      </Modal>
    </>
  );
}
