import React, { useState, useEffect } from 'react'
import { Descriptions, Spin } from 'antd';
import request from '../../utils/request';

const OS = () => {
    const obj = {
        osInfo: '*',
        uuid: '*',
        versions: '*',
    }
    const [loading, setLoading] = useState(false);
    const [osinfo, setosinfo] = useState(null);
    const [osuuid, setosuuid] = useState(null);
    const [osshell, setosshell] = useState(null);

    useEffect(() => {
        setLoading(true)
        request.post({entity: 'system', jsonData: obj }).then((result) => {
            const data = result.result;
            setData(data);
            setLoading(false)
        })
    }, []); 

    const setData = (siData) => {
        setosinfo(
            Object.keys(siData.osInfo).map((key, index) => ({
                label: <b>{key.toUpperCase()}</b>,
                children: siData.osInfo[key] === false ? 'No' : siData.osInfo[key] === true ? 'Yes' : siData.osInfo[key],
                key: index + 1,
            }))
        )


        setosuuid(
            Object.keys(siData.uuid).map((key, index) => ({
                label: <b>{key.toUpperCase()}</b>,
                children: siData.uuid[key] === false ? 'No' : siData.uuid[key] === true ? 'Yes' : siData.uuid[key],
                key: index + 1,
            }))
        )


        const filteredData = Object.keys(siData.versions)
            .filter(key => siData.versions[key] !== '')
            .map((key, index) => ({
                label: <b>{key.toUpperCase()}</b>,
                children: siData.versions[key],
                key: index + 1,
            }));

        setosshell(filteredData);
    }

    return (
        <>
            <Spin spinning={loading}>
                <Descriptions size="small" className='custom-descriptions' column={2} title="OS Info" bordered items={osinfo} />
                <Descriptions size="small" className='custom-descriptions' column={2} title="OS UUID" bordered items={osuuid} />
                <Descriptions size="small" className='custom-descriptions' column={2} title="OS INSTALLED SYSTEM APPS VERSIONS" bordered items={osshell} />
            </Spin>
        </>
    )
}

export default OS
