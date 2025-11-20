import React, { useState, useEffect } from 'react'
import { Descriptions, Spin } from 'antd';
import request from '../../utils/request';

const SystemInfo = () => {
    const obj = {
        system: '*',
        bios: '*',
        baseboard: '*',
        chassis: '*',
    }

    const [loading, setLoading] = useState(false);
    const [systeminfo, setsysteminfo] = useState(null);
    const [systembios, setsystembios] = useState(null);
    const [systembaseb, setsystembaseb] = useState(null);
    const [systemchassis, setsystemchassis] = useState(null);

    useEffect(() => {
        setLoading(true)
        request.post({entity: 'system', jsonData: obj }).then((result) => {
            const data = result.result;
            setData(data);
            setLoading(false)
        })
    }, []); 

    const setData = (siData) => {
        setsysteminfo(
            Object.keys(siData.system).map((key, index) => ({
                label: <b>{key.toUpperCase()}</b>,
                children: siData.system[key] === false ? 'No' : siData.system[key],
                key: index + 1,
            }))
        )

        setsystembios(
            Object.keys(siData.bios).map((key, index) => ({
                label: <b>{key.toUpperCase()}</b>,
                children: siData.bios[key] === false ? 'No' : siData.bios[key],
                key: index + 1,
            }))
        )

        setsystembaseb(
            Object.keys(siData.baseboard).map((key, index) => ({
                label: <b>{key.toUpperCase()}</b>,
                children: siData.baseboard[key] === false ? 'No' : siData.baseboard[key],
                key: index + 1,
            }))
        )

        setsystemchassis(
            Object.keys(siData.chassis).map((key, index) => ({
                label: <b>{key.toUpperCase()}</b>,
                children: siData.chassis[key] === false ? 'No' : siData.chassis[key],
                key: index + 1,
            }))
        )
    }

    return (
        <>
            <Spin spinning={loading}>
                <Descriptions size="small" className='custom-descriptions' column={1} title="System Info" bordered items={systeminfo} />
                <Descriptions size="small" className='custom-descriptions' column={1} title="Bios Info" bordered items={systembios} />
                <Descriptions size="small" className='custom-descriptions' column={1} title="BaseBoard Info" bordered items={systembaseb} />
                <Descriptions size="small" className='custom-descriptions' column={1} title="Chassis Info" bordered items={systemchassis} />
            </Spin>
        </>
    )
}

export default SystemInfo
