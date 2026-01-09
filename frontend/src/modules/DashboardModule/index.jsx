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
import DeviceStatus from './DeviceStatus';
import DeviceHighUsage from './DeviceHighUsage';
import TopInstalledSoftware from './TopInstalledSoftware';

export default function DashboardModule() {
  const translate = useLanguage();
  const navigate = useNavigate();
  const [reportData, setReportData] = useState({});
  const [reportStatus, setReportStatus] = useState({});
  const [reportAlert, setReportAlert] = useState([]);
  const [reportTopInstallSoftware, setReportTopInstallSoftware] = useState([]);
  const getReportData = async () => {
    await request.get({ entity: 'device/summary-report' }).then((result) => {
      if (result.success) {
        setReportData(result.result);
      }
    });
  };

  const getReportStatus = async () => {
    await request.get({ entity: 'device/summary-status' }).then((result) => {
      if (result.success) {
        setReportStatus(result.result);
      }
    });
  };

  const getReportAlert = async () => {
    await request.get({ entity: 'device/summary-alert' }).then((result) => {
      if (result.success) {
        setReportAlert(result.result);
      }
    });
  };

  const getTopInstallSoftWare = async () => {
    await request.get({ entity: 'device/summary-top-install-softWare' }).then((result) => {
      if (result.success) {
        setReportTopInstallSoftware(result.result);
      }
    });
  };

  useEffect(() => {
    getTopInstallSoftWare();
    getReportAlert();
    getReportData();
    getReportStatus();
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
            <DeviceStatus data={reportStatus} />
            <Row gutter={16}>
              <Col span={12}>
                <TopInstalledSoftware data={reportTopInstallSoftware} />
              </Col>
              <Col span={12}>
                <DeviceHighUsage data={reportAlert} />
              </Col>
            </Row>
            <DeviceFactory data={reportData} />
          </Col>
        </Row>
      </Card>
    </>
  );
}
