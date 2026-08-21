import { useEffect, useState } from 'react';
import { Modal, Row, Tag } from 'antd';
import { ProTable } from '@ant-design/pro-components';
import useLanguage from '@/locale/useLanguage';
import { useMonitorContext } from '@/context/monitor';

export default function ViolationModal() {
  const translate = useLanguage();
  const { state, monitorContextAction } = useMonitorContext();
  const [loading, setLoading] = useState(true);
  const [dataSource, setDatasource] = useState([]);
  
  const { violationModal } = state;
  const { modalViolation } = monitorContextAction;

  useEffect(() => {
    if (violationModal.isOpen && violationModal.action?.data) {
      setDatasource(violationModal.action.data);
      setLoading(false);
    }
  }, [violationModal]);

  const handleClose = () => {
    modalViolation.close();
  };

  const columns = [
    {
      title: translate('app_name'),
      dataIndex: 'appName',
      key: 'appName',
    },
    {
      title: translate('identify'),
      dataIndex: 'identify',
      key: 'identify',
    },
    {
      title: translate('level_violation'),
      dataIndex: 'levelViolation',
      key: 'levelViolation',
      align: 'center',
      render: (level) => {
        const color = level === 'critical' ? 'volcano' : level === 'high_rick' ? 'red' : level === 'medium_rick' ? 'orange' : 'green';
        return <Tag color={color}>{level}</Tag>;
      },
    },
  ];

  return (
    <Modal
      width={800}
      title={translate('list_software_violation')}
      open={violationModal.isOpen}
      onOk={handleClose}
      onCancel={handleClose}
    >
      <Row gutter={[5, 5]}>
        <ProTable
          style={{ width: '100%' }}
          loading={loading}
          dataSource={dataSource}
          rowKey="appName"
          pagination={{ pageSize: 10 }}
          columns={columns}
          search={false}
          toolBarRender={false}
        />
      </Row>
    </Modal>
  );
}