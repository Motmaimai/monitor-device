import React, { useEffect, useState } from 'react';
import { Card, Col, Image, Row, Tooltip } from 'antd';
import useLanguage from '@/locale/useLanguage';

import icon_device from '@/style/images/menuIcons/device.png';

import { OrderedListOutlined } from '@ant-design/icons';
import './style.css';
import { Link, useNavigate } from 'react-router-dom';
import DeviceFactory from './DeviceFactory';
import { request } from '@/request';
import FactoryDeviceTable from './FactoryDeviceTable';

export default function DashboardModule() {
  const translate = useLanguage();
  const navigate = useNavigate();
  const [reportData, setReportData] = useState({});

  const getReportData = async () => {
    await request.get({ entity: 'device/summary-report' }).then((result) => {
      if (result.success) {
        setReportData(result.result);
      }
    });
  };

  useEffect(() => {
    getReportData();
  }, []);

  return (
    <>
      <Card title={translate('system_check_info_device')} bordered={false}>
        <Row gutter={16} style={{ marginTop: '20px' }}>
          <Col span={4}>
            <Card
              cover={<Image preview={false} className="icon-card" src={icon_device} />}
              actions={[
                <Tooltip key="info" placement="top" title={translate('go_to_list_device')}>
                  <OrderedListOutlined
                    onClick={() => {
                      navigate(`device`);
                    }}
                    key="list"
                  />
                </Tooltip>,
              ]}
            >
              <div>
                <Link to={'/device'}>{translate('device_list')}</Link>
              </div>
            </Card>
            <FactoryDeviceTable data={reportData} />
          </Col>
          <Col span={20}>
            <DeviceFactory data={reportData} />
          </Col>
        </Row>
      </Card>
    </>
  );
}
