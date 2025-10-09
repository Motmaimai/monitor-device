import React, { useEffect, useRef, useState } from 'react';

import { Descriptions } from 'antd';

import useLanguage from '@/locale/useLanguage';

export default function WifiNetworksItem({ siData }) {
  const translate = useLanguage();
  const [drivesinfo, setdrivesinfo] = useState(null);

  useEffect(() => {
    const ssids = siData.wifiNetworks.map((network) => network);
    const ssidElements = ssids.map((ssid, index) => ({
      label: <b>{ssid.ssid === '' ? 'HIDDEN SSID' : ssid.ssid}</b>,
      children: (
        <p>
          <b>Quality: </b>
          {ssid.quality}% - <b>Channel: </b>
          {ssid.channel}
        </p>
      ),
      key: index + 1,
    }));
    // <>
    //     <>
    //         <p key={index}>{ssid.ssid === '' ? 'Hidden SSID' : ssid.ssid} <span><b>Quality: </b>{ssid.quality}%  <b>Channel: </b>{ssid.channel}</span></p></>
    // </>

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
  }, []);

  return (
    <>
      <Descriptions
        size='small'
        className="custom-descriptions"
        column={2}
        title="Wifi Networks in Range"
        bordered
        items={drivesinfo}
        labelStyle={{ width: '25%' }}
      />
    </>
  );
}
