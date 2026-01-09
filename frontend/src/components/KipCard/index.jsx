import { Card, Space, Typography } from 'antd';

const { Text, Title } = Typography;

const statusColor = {
  success: '#22c55e',
  warning: '#f59e0b',
  danger: '#ef4444',
};

const KpiCard = ({ title, value, unit, icon, status }) => {
  return (
    <Card
      bordered={false}
      style={{
        borderRadius: 12,
        height: '100%',
      }}
    >
      <Space direction="vertical" size={4} style={{ width: '100%' }}>
        <Space align="center" style={{ justifyContent: 'space-between', width: '100%' }}>
          <Text>{title}</Text>
          <span style={{ color: statusColor[status], fontSize: 20 }}>{icon}</span>
        </Space>

        <Title level={3} style={{ margin: 0 }}>
          {value}
          <Text style={{ marginLeft: 4, fontSize: 14 }}>{unit}</Text>
        </Title>
      </Space>
    </Card>
  );
};

export default KpiCard;
