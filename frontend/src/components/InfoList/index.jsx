import { Row, Col, Typography } from 'antd';
import { generate as uniqueId } from 'shortid';
const { Text } = Typography;

const InfoList = ({ items }) => {
  return (
    <Row gutter={[16, 12]}>
      {items.map((item) => (
        <Col span={12} key={uniqueId()}>
          <Text type="secondary">{item.label}</Text>
          <br />
          <Text style={{ color: 'var(--md-text)' }}>{item.value ?? '—'}</Text>
        </Col>
      ))}
    </Row>
  );
};

export default InfoList;
