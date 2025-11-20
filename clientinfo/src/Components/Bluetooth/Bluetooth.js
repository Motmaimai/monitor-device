import React, { useState, useEffect } from 'react'
import { Descriptions, Spin } from 'antd';
import request from '../../utils/request';

const Bluetooth = () => {
  const obj = {
    bluetoothDevices: '*'
  }
  const [loading, setLoading] = useState(false);
  const [graphicsinfo, setgraphicsinfo] = useState(null);

  useEffect(() => {
    setLoading(true)
    request.post({entity: 'system', jsonData: obj }).then((result) => {
      const data = result.result;
      setData(data);
      setLoading(false)
    })
  }, []); 

  const setData = (siData) => {
    const data2 = siData.bluetoothDevices
    const mappedData = data2.map((graphic, index) => {
      const keys = Object.keys(graphic);

      const renderedKeyValues = keys.map((key) => (
        <p key={key}>
          <strong>{key.toUpperCase()}:</strong> {graphic[key] === true ? 'True' : graphic[key] === false ? 'False' : graphic[key]}
        </p>
      ));

      return {
        label: <b>{graphic.manufacturer === "" ? graphic.name : graphic.manufacturer}</b>,
        children: (
          <div>
            {renderedKeyValues}
          </div>
        ),
        key: index + 1,
      };
    });

    setgraphicsinfo(mappedData);
  }

  return (
    <>
      <Spin spinning={loading}>
        <Descriptions size="small" className='custom-descriptions' column={2} title="Detected Bluetooth Devices Info" bordered items={graphicsinfo} />
      </Spin>
    </>
  )
}

export default Bluetooth
