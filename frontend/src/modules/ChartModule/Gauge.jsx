import React, { useEffect, useState, useId } from 'react';
import { Gauge } from '@antv/g2plot';
import { Card } from 'antd';

export default function ChartGauge({
  name = 'Gauge',
  fontSize = 60,
  percent = 80, // %
}) {
  const id = useId();

  useEffect(() => {
    let data = parseFloat(percent / 100).toFixed(2);
    const gauge = new Gauge(`chat-gauge-${id}`, {
      percent: data,
      range: {
        color: '#30BF78',
        width: 12,
      },
      indicator: {
        pointer: {
          style: {
            stroke: '#D0D0D0',
          },
        },
        pin: {
          style: {
            stroke: '#D0D0D0',
          },
        },
      },
      statistic: {
        content: {
          formatter: ({ percent }) => `${name} ${data * 100}%`,
        },
        style: {
          fontSize: fontSize,
        },
      },
      gaugeStyle: {
        lineCap: 'round',
      },
    });
    gauge.render();
  }, [percent]);

  return (
    <Card title={name} bordered={false} style={{ width: '100%' }}>
      <div id={`chat-gauge-${id}`}></div>
    </Card>
  );
}
