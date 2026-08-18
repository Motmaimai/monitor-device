import React, { useState } from 'react';
import { Card, Tag, List, Space, Typography, Progress, Modal, Table } from 'antd';
import { FileExcelOutlined, DesktopOutlined } from '@ant-design/icons';
import useLanguage from '@/locale/useLanguage';
const { Text } = Typography;

export default function TopInstalledOffice({ data }) {
  const maxValue = data.total || 0;
  const translate = useLanguage();

  // State quản lý Modal hiển thị danh sách thiết bị
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [selectedOffice, setSelectedOffice] = useState(null);

  const handleOpenModal = (item) => {
    setSelectedOffice(item);
    setIsModalOpen(true);
  };

  const handleCloseModal = () => {
    setIsModalOpen(false);
    setSelectedOffice(null);
  };

  // Cột cho bảng hiển thị trong Modal
  const deviceColumns = [
    {
      title: 'Hostname',
      dataIndex: 'hostname',
      key: 'hostname',
      render: (text) => text || 'N/A',
    },
    {
      title: 'IP Address',
      dataIndex: 'ip4',
      key: 'ip4',
      render: (ip) => ip || 'N/A',
    },
    {
      title: 'Username',
      dataIndex: 'username',
      key: 'username',
      render: (text) => text || 'N/A',
    },
    {
      title: 'Factory / Part',
      key: 'factoryPart',
      render: (_, record) => `${record.factory || 'N/A'} / ${record.part || 'N/A'}`,
    },
    {
      title: 'Office Key / Info',
      dataIndex: 'last5Key',
      key: 'last5Key',
      render: (key) => key ? `Key: ...${key}` : 'N/A',
    },
  ];

  return (
    <>
      <Card
        title={translate('top_installed_software')}
        style={{
          borderRadius: 8,
          boxShadow: '0 2px 8px rgba(0,0,0,0.06)',
        }}
      >
        <List
          size="small"
          dataSource={data.list}
          itemLayout="horizontal"
          renderItem={(item) => (
            <List.Item>
              <Space direction="vertical" style={{ width: '100%' }} size={4}>
                <Space
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    width: '100%',
                  }}
                >
                  <Text 
                    strong 
                    style={{ cursor: 'pointer' }} 
                    onClick={() => handleOpenModal(item)}
                  >
                    <span>
                      <FileExcelOutlined style={{ marginRight: 8 }} />
                      {item.officeName}
                      {/KMS/i.test(item.officeName) && (
                        <Tag color="red" style={{ marginLeft: 8 }}>
                          KMS
                        </Tag>
                      )}
                    </span>
                  </Text>
                  
                  <Text 
                    type="secondary" 
                    style={{ cursor: 'pointer', color: '#1890ff' }}
                    onClick={() => handleOpenModal(item)}
                  >
                    <DesktopOutlined style={{ marginRight: 4 }} />
                    {item.total} devices
                  </Text>
                </Space>

                <Progress percent={Math.round((item.total / maxValue) * 100)} showInfo={false} />
              </Space>
            </List.Item>
          )}
        />
      </Card>

      {/* Modal hiển thị danh sách thiết bị cài Office tương ứng */}
      <Modal
        title={`Devices installed: ${selectedOffice?.officeName || ''}`}
        open={isModalOpen}
        onCancel={handleCloseModal}
        footer={null}
        width={800}
      >
        <Table
          dataSource={selectedOffice?.devices || []}
          columns={deviceColumns}
          rowKey="deviceId"
          pagination={{ pageSize: 20 }}
          size="small"
        />
      </Modal>
    </>
  );
}