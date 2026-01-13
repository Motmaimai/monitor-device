import React, { useEffect, useState } from 'react';
import useLanguage from '@/locale/useLanguage';
import { Card, Col, Divider, Image, Row } from 'antd';
import deviceIcon from '@/style/images/icons/icons8-device-50.png';
import factoryIcon from '@/style/images/icons/icons8-factory-40.png';
import { generate as uniqueId } from 'shortid';

export default function DeviceFactory({ data }) {
  const [factory, setFactory] = useState([]);

  useEffect(() => {
    if (Array.isArray(data)) {
      let html = [];
      data.forEach((element) => {
        html.push(<FactoryInfo factory={element} key={`${uniqueId()}`} />);
      });
      setFactory(html);
    }
  }, [data]);

  return <>{factory}</>;
}

const FactoryInfo = ({ factory }) => {
  const translate = useLanguage();
  const [part, setPart] = useState([]);

  useEffect(() => {
    if (Array.isArray(factory.child)) {
      let html = [];
      factory.child.forEach((element) => {
        html.push(
          <Col span={2} key={`${uniqueId()}`}>
            <Card title={element.part}>
              <div className="info-device" key={`${uniqueId()}`}>
                <Image
                  style={{ width: '50px' }}
                  preview={false}
                  className="icon-device"
                  src={deviceIcon}
                />
                <div className="content" key={`${uniqueId()}`}>
                  <p key={`${uniqueId()}`}>
                    {translate('device')} : {element.count}
                  </p>
                </div>
              </div>
            </Card>
          </Col>
        );
      });
      setPart(html);
    }
  }, [factory]);

  return (
    <>
      <Divider orientation="left">
        <Image style={{ width: '50px' }} preview={false} src={factoryIcon} />
        {factory.factory}
      </Divider>
      <Row gutter={[5, 5]}>{part}</Row>
    </>
  );
};
