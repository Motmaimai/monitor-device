import React, { useState, useEffect } from 'react'
import { Descriptions, Spin } from 'antd';
import request from '../../utils/request';

const Battery = () => {
    const obj = {
        battery: '*'
    }
    const [loading, setLoading] = useState(false);
    const [battinfo, setbattinfo] = useState(null);

    useEffect(() => {
        setLoading(true)
        request.post({entity: 'system', jsonData: obj }).then((result) => {
            const data = result.result;
            setData(data);
            setLoading(false)
        })
    }, []); 

    const setData = (siData) => {
        setbattinfo(
            Object.keys(siData.battery).filter(key => key !== 'cache').map((key, index) => ({
                label: <b>{key.toUpperCase()}</b>,
                children: siData.battery[key] === false ? 'No' : siData.battery[key] === true ? 'Yes' : siData.battery[key],
                key: index + 1,
            }))
        )    
    }

    return (
        <>
            <Spin spinning={loading}>
                <Descriptions size="small" className='custom-descriptions' column={2} title="Battery Info" bordered items={battinfo} />
            </Spin>
        </>
    )
}

export default Battery
