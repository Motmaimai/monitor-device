import React from 'react';
import { Card, Typography } from 'antd';
import { Pie } from '@ant-design/plots';
import useLanguage from '@/locale/useLanguage';

const { Title, Text } = Typography;

export default function ViolationDonutChart({ data }) {
  const translate = useLanguage();
  const customLabel = (_, datum) => (
    <div style={{ color: '#fff', padding: 4 }}>
      {datum.type} : <b>{datum.value}</b>
    </div>
  );
  const config = {
    data,
    angleField: 'value',
    colorField: 'type',
    radius: 1,
    innerRadius: 0.7,
    label: {
      text: 'type',
      position: 'outside',
      textAlign: 'center',
      transform: [
        {
          type: 'contrastReverse',
        },
      ],
      render: customLabel,
    },
    interactions: [{ type: 'element-active' }],
    legend: false,
  };

  return (
    <Card
      style={{ height: '100%' }}
      title={
        <div>
          <Title level={5} style={{ margin: 0 }}>
            {translate('proportion_violation_levels')}
          </Title>
          <Text type="secondary">{translate('application_distribution_by_risk_level')}</Text>
        </div>
      }
    >
      <Pie {...config} />
    </Card>
  );
}
