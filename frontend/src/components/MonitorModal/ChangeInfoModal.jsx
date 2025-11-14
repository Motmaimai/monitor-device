import { useEffect, useState } from 'react';
import { Modal, Row, Tag } from 'antd';

import useLanguage from '@/locale/useLanguage';
import { ProTable } from '@ant-design/pro-components';
import { CheckCircleOutlined, CloseCircleOutlined, ExportOutlined } from '@ant-design/icons';
import { Link } from 'react-router-dom';
import { useMonitorContext } from '@/context/monitor';
import { formatDatetime } from '@/utils/helpers';

export default function ChangeInfoModal() {
  const translate = useLanguage();
  const { state, monitorContextAction } = useMonitorContext();
  const [loading, setLoading] = useState(true);
  const [dataSource, setDatasource] = useState([]);
  const { changeInfoModal } = state;
  const { modalChangeInfo } = monitorContextAction;

  useEffect(() => {
    if (changeInfoModal.action?.data) {
      setDatasource(changeInfoModal.action?.data);
      setLoading(false);
    }
  }, [changeInfoModal]);

  const handleOk = () => {
    modalChangeInfo.close();
  };
  const handleCancel = () => {
    modalChangeInfo.close();
  };

  const columns = [
    {
      title: translate('username'),
      width: 80,
      dataIndex: 'username',
    },
    {
      title: translate('ip4'),
      width: 80,
      dataIndex: 'ip4',
    },
    {
      title: translate('macs'),
      width: 80,
      dataIndex: 'macs',
    },
    {
      title: translate('firstCreated'),
      width: 100,
      dataIndex: 'firstCreated',
      render: (text) => {
        return formatDatetime(text);
      },
    },
    {
      title: translate('lastCreated'),
      width: 100,
      dataIndex: 'lastCreated',
      render: (text) => {
        return formatDatetime(text);
      },
    },
    {
      title: translate('hardwareChanged'),
      dataIndex: 'hardwareChanged',
      align: 'center',
      width: 50,
      render: (text) => {
        return text ? (
          <Tag color="red">
            <CloseCircleOutlined />
          </Tag>
        ) : (
          <Tag color="green">
            <CheckCircleOutlined />
          </Tag>
        );
      },
    },
    {
      title: translate('softwareChanged'),
      dataIndex: 'softwareChanged',
      align: 'center',
      width: 50,
      render: (text) => {
        return text ? (
          <Tag color="red">
            <CloseCircleOutlined />
          </Tag>
        ) : (
          <Tag color="green">
            <CheckCircleOutlined />
          </Tag>
        );
      },
    },
    {
      title: translate('action'),
      width: 80,
      align: 'center',
      dataIndex: 'action',
      render: (_, record) => {
        return (
          <Link to={`/device/history/${record.deviceId}`} target="_blank">
            {translate('go_to_history')} <ExportOutlined />
          </Link>
        );
      },
    },
  ];

  return (
    <Modal
      width={1000}
      title={translate('change_info_device_10_day')}
      open={changeInfoModal.isOpen}
      onOk={handleOk}
      onCancel={handleCancel}
    >
      <Row gutter={[5, 5]}>
        <ProTable
          style={{
            width: '100%',
          }}
          loading={loading}
          dataSource={dataSource}
          rowKey="key"
          pagination={{
            showQuickJumper: true,
          }}
          columns={columns}
          search={false}
          dateFormatter="string"
          headerTitle={translate('list_device_change')}
          toolBarRender={() => []}
        />
      </Row>
    </Modal>
  );
}
