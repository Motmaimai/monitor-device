import React, { useState, useEffect } from 'react'
import { Descriptions, Spin } from 'antd';
import request from '../../utils/request';

const CPU = () => {
    const obj = {
        cpu: '*',
        cpuCache: '*'
    }
    const [loading, setLoading] = useState(false);
    const [cpuinfo, setcpuinfo] = useState(null);
    const [cpucache, setcpucache] = useState(null);

    function formatBytes(bytes) {
        if (bytes < 1024) {
            return `${bytes} bytes`;
        } else if (bytes < 1024 * 1024) {
            const kb = (bytes / 1024).toFixed(2);
            return `${kb} KB`;
        } else {
            const mb = (bytes / (1024 * 1024)).toFixed(2);
            return `${mb} MB`;
        }
    }

    useEffect(() => {
        setLoading(true)
        request.post({entity: 'system', jsonData: obj }).then((result) => {
            const data = result.result;
            setData(data);
            setLoading(false)
        })
    }, []); 

    const setData = (siData) => {
        setcpuinfo(
            Object.keys(siData.cpu).filter(key => key !== 'cache').map((key, index) => ({
                label: <b>{key.toUpperCase()}</b>,
                children: siData.cpu[key] === false ? 'No' : JSON.stringify(key).includes('speed') ? siData.cpu[key] + 'GHz' : siData.cpu[key],
                key: index + 1,
            }))
        )

        setcpucache(
            Object.keys(siData.cpuCache).filter(key => key !== 'cache').map((key, index) => ({
                label: <b>{key.toUpperCase()}</b>,
                children: siData.cpuCache[key] === false ? 'No' : JSON.stringify(key).includes('speed') ? siData.cpuCache[key] + 'GHz' : formatBytes(siData.cpuCache[key]),
                key: index + 1,
            }))
        )
    }

    return (
        <>
            <Spin spinning={loading}>
                <Descriptions size="small" className='custom-descriptions' column={2} title="CPU Info" bordered items={cpuinfo} />
                <Descriptions size="small" className='custom-descriptions' column={2} title="Cache lvls Info" bordered items={cpucache} />
            </Spin>
        </>
    )
}

export default CPU
