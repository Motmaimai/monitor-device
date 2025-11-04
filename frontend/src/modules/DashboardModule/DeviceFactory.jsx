import React, { useEffect, useState } from 'react';
import useLanguage from '@/locale/useLanguage';
import { Card, Col, Divider, Image, Row } from 'antd';
import { request } from '@/request';
import deviceIcon from '@/style/images/icons/icons8-device-50.png';
import factoryIcon from '@/style/images/icons/icons8-factory-40.png';

export default function DeviceFactory() {
  const translate = useLanguage();
  const [factory, setFactory] = useState([]);

  const getPart = () => {
    request.get({ entity: 'factory/listAll' }).then((res) => {
      if (res.success) {
        let html = [];
        res.result.forEach((element) => {
          html.push(<FactoryInfo factory={element} />);
        });
        setFactory(html);
      }
    });
  };

  useEffect(() => {
    getPart();
  }, []);

  return (
    <>
      <Row gutter={[10, 10]}>
        <Divider orientation="left">
          <Image style={{ width: '50px' }} src={factoryIcon} preview={false} />{' '}
          {translate('factory')}
        </Divider>
        {factory}
      </Row>
    </>
  );
}

const FactoryInfo = ({ factory }) => {
  const [devices, setDevices] = useState([]);
  const getDevice = () => {
    request
      .get({ entity: `device/filter?filter=info.factory&equal=${factory._id}` })
      .then((res) => {
        if (res.success) {
          setDevices(res.result);
        }
      });
  };

  useEffect(() => {
    getDevice();
  }, [factory]);

  return (
    <Col span={6}>
      <Card title={factory.name}>
        <div className="info-device">
          <Image
            style={{ width: '50px' }}
            preview={false}
            className="icon-device"
            src={deviceIcon}
          />
          <div className="content">
            <p>Device : {devices.length}</p>
          </div>
        </div>
      </Card>
    </Col>
  );
};
