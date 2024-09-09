import React, { useEffect, useState, useId } from 'react';
import { Bar } from '@antv/g2plot';
import { Card } from 'antd';

export default function ChartBarPlot(
    {
        name = 'Line',
        data =  dataMock,
        xField = 'sales',
        yField = 'type',
    }
) {
    const id  = useId();

    useEffect( () => {
        const barPlot = new Bar(`chat-bar-plot-${id}`, {
            data,
            xField: xField,
            yField: yField,
            seriesField: 'type',
            color: (data) => {
                console.log(data);
            //   return sales >= 100 ? '#5B8FF9' : '#FAAD14';
            },
            legend: false,
            meta: {
              type: {
                alias: '类别',
              },
              sales: {
                alias: '销售额',
              },
            },
          });
          
          barPlot.render();
    },[])  
    
    return (
        <Card title={name} bordered={false} style={{ width: '100%' }}>
            <div id={`chat-bar-plot-${id}`}></div>
        </Card>
    )
}

const dataMock = [
    {
      type: 'Service 01',
      sales: 145,
    },
    {
      type: 'Service 02',
      sales: 123,
    },
    {
      type: 'Service 03',
      sales: 111,
    },
    {
      type: 'Service 04',
      sales: 80,
    },
    {
      type: 'Service 05',
      sales: 48,
    },
    {
      type: 'Service 06',
      sales: 38,
    }
  ]