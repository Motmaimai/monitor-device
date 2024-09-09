import React, { useEffect, useState, useId } from 'react';
import { Line } from '@antv/g2plot';
import { Card } from 'antd';

export default function ChartMultipleLine({
    name = 'Multiple Line',
    data = dataMock,
    xField = 'time',
    yField = 'disk',
}){
  const id  = useId();

  useEffect( () => {
      const line = new Line(`chat-multiple-line-${id}`, {
          data,
          xField: xField,
          yField: yField,
          seriesField: 'title',
      });
      
      line.render();
  },[])  
  return (
    <Card title={name} bordered={false} style={{ width: '100%' }}>
        <div id={`chat-multiple-line-${id}`}></div>
    </Card>
  )
}

const dataMock = [
  {
    "title": "Disk C",
    "time": "01/12/2023",
    "disk": 63.93689627294421
  },
  {
    "title": "Disk C",
    "time": "02/12/2023",
    "disk": 65.06585239044342
  },
  {
    "title": "Disk C",
    "time": "03/12/2023",
    "disk": 66.42719381417056
  },
  {
    "title": "Disk C",
    "time": "04/12/2023",
    "disk": 63.060669399125935
  },
  {
    "title": "Disk C",
    "time": "05/12/2023",
    "disk": 64.04639809297761
  },
  {
    "title": "Disk C",
    "time": "06/12/2023",
    "disk": 64.45117682728456
  },
  {
    "title": "Disk C",
    "time": "07/12/2023",
    "disk": 63.35488066344804
  },
  {
    "time": "01/12/2023",
    "disk": 100,
    "title": "Disk D"
  },
  {
    "time": "02/12/2023",
    "disk": 100,
    "title": "Disk D"
  },
  {
    "time": "03/12/2023",
    "disk": 100,
    "title": "Disk D"
  },
  {
    "time": "04/12/2023",
    "disk": 100,
    "title": "Disk D"
  },
  {
    "time": "05/12/2023",
    "disk": 100,
    "title": "Disk D"
  },
  {
    "time": "06/12/2023",
    "disk": 100,
    "title": "Disk D"
  },
  {
    "time": "07/12/2023",
    "disk": 100,
    "title": "Disk D"
  }
];