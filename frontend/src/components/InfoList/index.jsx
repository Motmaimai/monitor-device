import { Row, Col, Typography } from 'antd';

const { Text } = Typography;

const InfoList = ({ items }) => {
  return (
    <Row gutter={[16, 12]}>
      {items.map((item) => (
        <Col span={12} key={item.label}>
          <Text type="secondary">{item.label}</Text>
          <br />
          <Text style={{ color: '#e5e7eb' }}>{item.value ?? '—'}</Text>
        </Col>
      ))}
    </Row>
  );
};

export default InfoList;
