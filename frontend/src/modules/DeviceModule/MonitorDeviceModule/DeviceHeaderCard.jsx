import { Card, Tag, Space, Typography, Divider, Button } from 'antd';
import {
  DesktopOutlined,
  CheckCircleFilled,
  ClockCircleOutlined,
  EnvironmentOutlined,
  CheckOutlined,
  CloseOutlined,
  DownloadOutlined,
} from '@ant-design/icons';
import useLanguage from '@/locale/useLanguage';
import { DOWNLOAD_BASE_URL } from '@/config/serverApiConfig';
import { formatDatetime } from '@/utils/helpers';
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

const violationConfig = {
  violation: {
    color: 'red',
    icon: <CloseOutlined />,
    label: 'Violation',
  },
  noViolation: {
    color: 'green',
    icon: <CheckOutlined />,
    label: 'No violation',
  },
};

const DeviceHeaderCard = ({ device }) => {
  const entity = 'device';
  const translate = useLanguage();
  const status = statusConfig[device.status];
  const violation = violationConfig[device.violation];

  const handleDownload = () => {
    window.open(`${DOWNLOAD_BASE_URL}${entity}/${entity}-${device._id}.pdf`, '_blank');
  };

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
              <Text type="secondary">
                {translate('ip')}: {device.ip}
              </Text>
              <Divider type="vertical" />
              <Text type="secondary">
                {translate('last_seen')} : {formatDatetime(device.lastSeen)}
              </Text>
            </Space>
          </div>
        </Space>
        <Space>
          <Button icon={<DownloadOutlined />} onClick={handleDownload}>
            {translate('download_pdf')}
          </Button>
          <Tag
            icon={violation.icon}
            color={violation.color}
            style={{ fontSize: 14, padding: '4px 12px' }}
          >
            {violation.label}
          </Tag>
          <Tag
            icon={status.icon}
            color={status.color}
            style={{ fontSize: 14, padding: '4px 12px' }}
          >
            {status.label}
          </Tag>
        </Space>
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
