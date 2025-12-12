import React, { useState, useEffect } from 'react'
import { Descriptions, Spin } from 'antd';
import request from '../../utils/request';

const NetworkInterfaces = () => {
    const obj = {
        networkInterfaces: '*',
        networkInterfaceDefault: '*',
        networkGatewayDefault: '*',
    }
    const [loading, setLoading] = useState(false);
    const [interfaceinfo, setinterfaceinfo] = useState(null);
    const [definterface, setdefinterface] = useState(null);

    function formatBytes(bytes) {
        if (bytes < 1024) {
            return `${bytes} bytes`;
        } else if (bytes < 1024 * 1024) {
            const kb = (bytes / 1024).toFixed(2);
            return `${kb} KB`;
        } else if (bytes < 1024 * 1024 * 1024) {
            const mb = (bytes / (1024 * 1024)).toFixed(2);
            return `${mb} MB`;
        } else {
            const gb = (bytes / (1024 * 1024 * 1024)).toFixed(2);
            return `${gb} GB`;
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
        const data2 = siData.networkInterfaces;
        const mappedData = data2.map((drive, index) => {
            const keys = Object.keys(drive);

            const renderedKeyValues = keys.map((key) => (
                <p key={key}>
                    <strong>{key.toUpperCase()}:</strong> {drive[key] === true ? 'TRUE' : drive[key] === false ? 'FALSE' : JSON.stringify(key).includes('bytes') ? formatBytes(drive[key]) : JSON.stringify(key).includes('speed') ? drive[key] + ' Mbps' : drive[key]}
                </p>
            ));

            return {
                label: <b>{drive.ifaceName.toUpperCase()}</b>,
                children: (
                    <div>
                        {renderedKeyValues}
                    </div>
                ),
                key: index + 1,
            };
        });
        setinterfaceinfo(mappedData);

        setdefinterface([
            {
                label: 'Default Interface',
                children: siData.networkInterfaceDefault,
                key: 1
            },
            {
                label: 'Gateway',
                children: siData.networkGatewayDefault,
                key: 2
            }
        ]);
    }

    return (
        <>
            <Spin spinning={loading}>
                <Descriptions size="small" className='custom-descriptions' column={2} title="Interfaces Info" bordered items={interfaceinfo} />
                <Descriptions size="small" className='custom-descriptions' column={2} title="Default Interface" bordered items={definterface} />
            </Spin>
        </>
    )
}

export default NetworkInterfaces
