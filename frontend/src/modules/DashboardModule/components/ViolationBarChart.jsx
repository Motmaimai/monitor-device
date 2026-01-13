import React from 'react';
import { Card, Typography } from 'antd';
import { Bar } from '@ant-design/plots';
import useLanguage from '@/locale/useLanguage';

const { Title, Text } = Typography;

export default function ViolationBarChart({ data }) {
  const translate = useLanguage();
  const formatEnumLabel = (value) => {
    if (!value) return value;
    return value
      .split('_')
      .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
      .join(' ');
  };
  const config = {
    data,
    xField: 'appName',
    yField: 'deviceCount',
    label: {
      text: (datum) => formatEnumLabel(datum.levelViolation),
      style: {
        textAlign: (d) => (+d.frequency > 0.008 ? 'right' : 'start'),
        fill: (d) => (+d.frequency > 0.008 ? '#fff' : '#000'),
        dx: (d) => (+d.frequency > 0.008 ? -5 : 5),
      },
    },
  };

  return (
    <Card
      style={{ height: '100%' }}
      bodyStyle={{ padding: 20 }}
      title={
        <div>
          <Title level={5} style={{ margin: 0 }}>
            {translate('top_app_violation')}
          </Title>
          <Text type="secondary">{translate('The_applications_that_pose_the_highest_risk')}</Text>
        </div>
      }
    >
      <Bar {...config} />
    </Card>
  );
}
