import React, { useEffect, useRef, useState } from 'react';

import { Col, Descriptions, Row } from 'antd';

import useLanguage from '@/locale/useLanguage';
import InfoCard from '../InfoCard';
import InfoList from '../InfoList';

export default function WifiNetworksItem({ siData }) {
  const translate = useLanguage();
  const [drivesInfo, setDrivesInfo] = useState(null);

  useEffect(() => {
    const ssids = siData.wifiNetworks.map((network) => network);
    const ssidElements = ssids.map((ssid, index) => ({
      label: <b>{ssid.ssid === '' ? 'HIDDEN SSID' : ssid.ssid}</b>,
      value: (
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
    setDrivesInfo(ssidElements);
  }, []);

  return (
    <>
      <Row gutter={[16, 16]}>
        <Col span={24}>
          <InfoCard title={translate('detected_usb_devices')}>
            <InfoList items={drivesInfo || []} />
          </InfoCard>
        </Col>
      </Row>
    </>
  );
}
