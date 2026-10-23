import { Card, Typography, Divider } from 'antd';

const { Title } = Typography;

const InfoCard = ({ title, icon, children }) => {
  return (
    <Card
      bordered={false}
      style={{
        borderRadius: 12,
      }}
    >
      <Title level={5} style={{ color: 'var(--md-text)', marginBottom: 12 }}>
        {icon} {title}
      </Title>

      <Divider style={{ margin: '8px 0' }} />

      {children}
    </Card>
  );
};

export default InfoCard;
