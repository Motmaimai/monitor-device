import React, { useEffect, useRef, useState } from 'react';

import { Descriptions } from 'antd';

import useLanguage from '@/locale/useLanguage';

export default function USBItem({ siData }) {
  const translate = useLanguage();
  const [graphicsinfo, setgraphicsinfo] = useState(null);

  useEffect(() => {
    const data2 = siData.usb;
    const mappedData = data2.map((graphic, index) => {
      const keys = Object.keys(graphic);

      const renderedKeyValues = keys.map((key) => (
        <p key={key}>
          <strong>{key.toUpperCase()}:</strong>{' '}
          {graphic[key] === true ? 'True' : graphic[key] === false ? 'False' : graphic[key]}
        </p>
      ));

      return {
        label: <b>{graphic.vendor === '' ? graphic.name : graphic.name}</b>,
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
        title="Detected USB Devices"
        bordered
        items={graphicsinfo}
        labelStyle={{ width: '25%' }}
      />
    </>
  );
}
