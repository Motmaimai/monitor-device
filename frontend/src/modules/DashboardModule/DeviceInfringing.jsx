import React, { useMemo, useState } from 'react';
import { Table, Card, Tag, Space, Button, Statistic, Modal } from 'antd';
import useLanguage from '@/locale/useLanguage';
import { ArrowRightOutlined, CloseSquareOutlined, FileExcelOutlined } from '@ant-design/icons';
import { useDispatch } from 'react-redux';
import { useNavigate } from 'react-router-dom';
import { monitor } from '@/redux/monitor/actions';
import { Excel } from 'antd-table-saveas-excel';

export default function DeviceInfringing({ data }) {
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
    },
    {
      title: translate('username'),
      dataIndex: 'username',
    },
    {
      title: translate('factory'),
      dataIndex: 'factory',
      render: (factory) => factory || '-',
    },
    {
      title: translate('part'),
      dataIndex: 'part',
      render: (part) => part || '-',
    },
    {
      title: translate('ip4'),
      dataIndex: 'ip4',
    },
    {
      title: translate('infringing_software'),
      dataIndex: 'infringingSoftware',
      key: 'hide',
      render: (list) => {
        if (!list?.length) return '-';

        const preview = list.slice(0, 2);
        const remaining = list.length - preview.length;

        return (
          <Space wrap>
            {preview.map((s, idx) => (
              <Tag key={idx} color="volcano" title={s.note}>
                {s.identify} {s.levelViolation && `(${s.levelViolation})`}
              </Tag>
            ))}

            {remaining > 0 && <Tag>+{remaining} more</Tag>}
          </Space>
        );
      },
    },
    {
      title: translate('infringing_software'),
      dataIndex: 'infringingSoftware',
      hidden: true,
      render: (list) => {
        if (!list?.length) return '-';
        return list.map((s) => `${s.identify} (${s.levelViolation || 'none'})`).join(', ');
      },
    },
    {
      title: translate('software_count'),
      dataIndex: 'infringingSoftware',
      width: 100,
      key: 'hide',
      sorter: (a, b) => (a.infringingSoftware?.length || 0) - (b.infringingSoftware?.length || 0),
      render: (list) => <Tag color="red">{list?.length || 0}</Tag>,
    },
    {
      title: translate('software_count'),
      dataIndex: 'infringingSoftware',
      width: 100,
      hidden: true,
      render: (list) => list?.length || 0,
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
      .addSheet(`device-infringing`)
      .addColumns(columnEx)
      .addDataSource(data, {
        str2Percent: true,
      })
      .saveAs(`device-infringing.xlsx`);
  };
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
        <Space style={{ float: 'right', marginBottom: 10 }}>
          <Button icon={<FileExcelOutlined />} onClick={handelExportExcel}>
            {translate('export_to_excel')}
          </Button>
        </Space>
        <Table
          rowKey="deviceId"
          columns={columns}
          dataSource={data}
          pagination={pagination}
          size="small"
          onChange={(p) => setPagination(p)}
        />
      </Modal>
    </>
  );
}
