import React, { useEffect, useRef, useState } from 'react';

import { Descriptions } from 'antd';

import useLanguage from '@/locale/useLanguage';

export default function BluetoothItem({ siData }) {
  const translate = useLanguage();
  const [graphicsinfo, setgraphicsinfo] = useState(null);

  useEffect(() => {
    const data2 = siData.bluetoothDevices;
    const mappedData = data2.map((graphic, index) => {
      const keys = Object.keys(graphic);

      const renderedKeyValues = keys.map((key) => (
        <p key={key}>
          <strong>{key.toUpperCase()}:</strong>{' '}
          {graphic[key] === true ? 'True' : graphic[key] === false ? 'False' : graphic[key]}
        </p>
      ));

      return {
        label: <b>{graphic.manufacturer === '' ? graphic.name : graphic.manufacturer}</b>,
        children: <div>{renderedKeyValues}</div>,
        key: index + 1,
      };
    });

    setgraphicsinfo(mappedData);
  }, []);

  return (
    <>
      <Descriptions
        size='small'
        className="custom-descriptions"
        column={2}
        title="Detected Bluetooth Devices Info"
        bordered
        items={graphicsinfo}
        labelStyle={{ width: '25%' }}
      />
    </>
  );
}
