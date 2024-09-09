import React, { useEffect, useState, useId } from 'react';
import { Line } from '@antv/g2plot';
import { Card } from 'antd';
import { Progress } from '@antv/g2plot';

export default function ChartProcess(
    {
        name = 'Line',
        data = []
    }
) {
    const id = useId();
    useEffect(() => {
        const progress = new Progress(`chart-process-${id}`, {
            height: 100,
            width: 300,
            autoFit: false,
            percent: 0.7,
            color: ['#5B8FF9', '#E8EDF3'],
        });
          
        progress.render();
    },[])


    return (
        <Card title={name} bordered={false} style={{ width: '100%' }}>
            <div id={`chart-process-${id}`}></div>
        </Card>
    )
}