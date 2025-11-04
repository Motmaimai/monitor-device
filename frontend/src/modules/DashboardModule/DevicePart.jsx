import React, { useEffect, useState } from 'react';
import useLanguage from '@/locale/useLanguage';
import { Card, Col, Divider, Image, Row } from 'antd';
import { request } from '@/request';
import deviceIcon from '@/style/images/icons/icons8-device-50.png';
import partIcon from '@/style/images/icons/icons8-department-40.png';

export default function DevicePart() {
  const translate = useLanguage();
  const [part, setPart] = useState([]);

  const getPart = () => {
    request.get({ entity: 'part/listAll' }).then((res) => {
      if (res.success) {
        let html = [];
        res.result.forEach((element) => {
          html.push(<PartInfo part={element} />);
        });
        setPart(html);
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
          <Image style={{ width: '50px' }} preview={false} src={partIcon} /> {translate('part')}
        </Divider>
        {part}
      </Row>
    </>
  );
}

const PartInfo = ({ part }) => {
  const [devices, setDevices] = useState([]);
  const getDevice = () => {
    request.get({ entity: `device/filter?filter=info.part&equal=${part._id}` }).then((res) => {
      if (res.success) {
        setDevices(res.result);
      }
    });
  };

  useEffect(() => {
    getDevice();
  }, [part]);

  return (
    <Col span={6}>
      <Card title={part.name}>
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
