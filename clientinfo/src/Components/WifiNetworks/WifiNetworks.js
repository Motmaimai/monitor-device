import React, { useState, useEffect } from 'react'
import { Descriptions, Spin } from 'antd';
const si = window.require('systeminformation');

const WifiNetworks = () => {
    const obj = {
        wifiNetworks: '*',
    }
    const [loading, setLoading] = useState(false);
    const [drivesinfo, setdrivesinfo] = useState(null);

    useEffect(() => {
        setLoading(true)
        si.get(obj)
        .then(data => {
            setData(data);
            setLoading(false)
        });
    }, []); 

    const setData = (siData) => {
        const ssids = siData.wifiNetworks.map(network => network);
        const ssidElements = ssids.map((ssid, index) => ({

            label: <b>{ssid.ssid === "" ? "HIDDEN SSID" : ssid.ssid}</b>,
            children: <p><b>Quality: </b>{ssid.quality}%  -  <b>Channel: </b>{ssid.channel}</p>,
            key: index + 1,
        }
            // <>
            //     <>
            //         <p key={index}>{ssid.ssid === '' ? 'Hidden SSID' : ssid.ssid} <span><b>Quality: </b>{ssid.quality}%  <b>Channel: </b>{ssid.channel}</span></p></>
            // </>
        ));

        // const mappedData = [
        //     {
        //         label: <b>Available Wifi Networks</b>,
        //         children: (
        //             <div>
        //                 {ssidElements}
        //             </div>
        //         ),
        //         key: 1,
        //     },
        // ];
        setdrivesinfo(ssidElements);
    }

    return (
        <>
            <Spin spinning={loading}>
                <Descriptions size="small" className='custom-descriptions' column={2} title="Wifi Networks in Range" bordered items={drivesinfo} />
            </Spin>
        </>
    )
}

export default WifiNetworks
