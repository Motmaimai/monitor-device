import React, { useEffect, useState, useId } from 'react';
import { Card } from 'antd';
import { Liquid } from '@antv/g2plot';

export default function ChartLiquid(
    {
        name = 'Liquid',
        data = []
    }
) {
    const id = useId();
    useEffect(() => {
        const liquidPlot = new Liquid(`chart-liquid-${id}`, {
            percent: 0.25,
            shape: 'rect',
            outline: {
              border: 2,
              distance: 4,
            },
            wave: {
              length: 128,
            },
        });
          
        liquidPlot.render();
    },[])


    return (
        <Card title={name} bordered={false} style={{ width: '100%' }}>
            <div id={`chart-liquid-${id}`}></div>
        </Card>
    )
}