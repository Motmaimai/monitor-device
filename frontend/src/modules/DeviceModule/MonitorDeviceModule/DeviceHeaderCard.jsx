import { Card, Tag, Space, Typography, Divider } from 'antd';
import {
  DesktopOutlined,
  CheckCircleFilled,
  ClockCircleOutlined,
  EnvironmentOutlined,
} from '@ant-design/icons';
const { Title, Text } = Typography;

const statusConfig = {
  online: {
    color: 'green',
    icon: <CheckCircleFilled />,
    label: 'Online',
  },
  offline: {
    color: 'red',
    icon: <ClockCircleOutlined />,
    label: 'Offline',
  },
  warning: {
    color: 'orange',
    label: 'Warning',
  },
};

const DeviceHeaderCard = ({ device }) => {
  const status = statusConfig[device.status];

  return (
    <Card
      bordered={false}
      style={{
        borderRadius: 12,
      }}
    >
      {/* Top row */}
      <Space align="start" style={{ width: '100%', justifyContent: 'space-between' }}>
        <Space align="center" size="middle">
          <DesktopOutlined style={{ fontSize: 28, color: '#38bdf8' }} />

          <div>
            <Title level={4} style={{ margin: 0 }}>
              {device.name}
            </Title>

            <Space size="small">
              <Text type="secondary">IP: {device.ip}</Text>
              <Divider type="vertical" />
              <Text type="secondary">Last seen: {device.lastSeen}</Text>
            </Space>
          </div>
        </Space>

        <Tag icon={status.icon} color={status.color} style={{ fontSize: 14, padding: '4px 12px' }}>
          {status.label}
        </Tag>
      </Space>

      <Divider style={{ margin: '12px 0' }} />

      {/* Meta info */}
      <Space size="large">
        <Tag color="blue">
          <EnvironmentOutlined /> Factory: {device.factory}
        </Tag>

        <Tag color="cyan">Part: {device.part}</Tag>

        <Tag color="geekblue">OS: {device.os}</Tag>
      </Space>
    </Card>
  );
};

export default DeviceHeaderCard;
