import React, { useEffect, useRef, useState } from 'react';

import { Descriptions } from 'antd';

import useLanguage from '@/locale/useLanguage';

export default function BatteryItem({ siData }) {
  const translate = useLanguage();
  const [battinfo, setbattinfo] = useState(null);

  useEffect(() => {
    setbattinfo(
      Object.keys(siData.battery)
        .filter((key) => key !== 'cache')
        .map((key, index) => ({
          label: <b>{key.toUpperCase()}</b>,
          children:
            siData.battery[key] === false
              ? 'No'
              : siData.battery[key] === true
              ? 'Yes'
              : siData.battery[key],
          key: index + 1,
        }))
    );
  }, []);

  return (
    <>
      <Descriptions
        size='small'
        className="custom-descriptions"
        column={2}
        title="Battery Info"
        bordered
        items={battinfo}
        labelStyle={{ width: '25%' }}
      />
      <br />
      <br />
      <br />
      <br />
      <br />
      <br />
      <br />
      <br />
      <br />
    </>
  );
}
