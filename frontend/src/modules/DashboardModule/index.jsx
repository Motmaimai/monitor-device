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
import TopInstalledWindow from './TopInstalledWindow';
import TopInstalledOffice from './TopInstalledOffice';
import ViolationDonutChart from './components/ViolationDonutChart';
import ViolationBarChart from './components/ViolationBarChart';
import DeviceInfringing from './DeviceInfringing';

export default function DashboardModule() {
  const translate = useLanguage();
  const navigate = useNavigate();
  const [reportData, setReportData] = useState({});
  const [reportStatus, setReportStatus] = useState({});
  const [reportAlert, setReportAlert] = useState([]);
  const [reportTopInstallSoftware, setReportTopInstallSoftware] = useState([]);
  const [reportTopInstallWindow, setReportTopInstallWindow] = useState([]);
  const [reportTopInstallOffice, setReportTopInstallOffice] = useState([]);
  const [reportSoftwareViolation, setReportSoftwareViolation] = useState([]);
  const [reportDeviceInfringing, setReportDeviceInfringing] = useState([]);
  const [chartViolation, setChartViolation] = useState([]);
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

  const getTopInstallWindow = async () => {
    await request.get({ entity: 'device/summary-top-install-window' }).then((result) => {
      if (result.success) {
        setReportTopInstallWindow(result.result);
      }
    });
  };

  const getTopInstallOffice = async () => {
    await request.get({ entity: 'device/summary-top-install-office' }).then((result) => {
      if (result.success) {
        setReportTopInstallOffice(result.result);
      }
    });
  };

  const getReportSoftwareViolation = async () => {
    await request.get({ entity: 'device/summary-software-violation' }).then((result) => {
      if (result.success) {
        setReportSoftwareViolation(result.result);
      }
    });
  };

  const getReportDeviceInfringing = async () => {
    await request.get({ entity: 'device/summary-device-infringing' }).then((result) => {
      console.log(result);

      if (result.success) {
        setReportDeviceInfringing(result.result);
      }
    });
  };

  useEffect(() => {
    getReportAlert();
    getReportData();
    getReportStatus();
    getTopInstallSoftWare();
    getTopInstallWindow();
    getTopInstallOffice();
    // getReportSoftwareViolation();
    getReportDeviceInfringing();
  }, []);

  // useEffect(() => {
  //   if (reportSoftwareViolation) {
  //     let low_rick = 0;
  //     let medium_rick = 0;
  //     let high_rick = 0;
  //     let critical = 0;
  //     reportSoftwareViolation.forEach((element) => {
  //       if (element.levelViolation === 'low_rick') {
  //         low_rick += element.deviceCount;
  //       }
  //       if (element.levelViolation === 'medium_rick') {
  //         medium_rick += element.deviceCount;
  //       }
  //       if (element.levelViolation === 'high_rick') {
  //         high_rick += element.deviceCount;
  //       }
  //       if (element.levelViolation === 'critical') {
  //         critical += element.deviceCount;
  //       }
  //     });
  //     setChartViolation([
  //       { key: 'low_rick', type: 'Low Risk', value: low_rick },
  //       { key: 'medium_rick', type: 'Medium Risk', value: medium_rick },
  //       { key: 'high_rick', type: 'High Risk', value: high_rick },
  //       { key: 'critical', type: 'Critical', value: critical },
  //     ]);
  //   }
  // }, [reportSoftwareViolation]);

  return (
    <>
      <Card title={translate('system_check_info_device')}>
        <Row gutter={[16, 16]} style={{ marginTop: '20px' }}>
          <Col span={24}>
            <DeviceStatus data={reportStatus} />
            <Row gutter={[16, 16]}>
              {/* <Col span={12}>
                <ViolationDonutChart data={chartViolation} />
              </Col>
              <Col span={12}>
                <ViolationBarChart data={reportSoftwareViolation} />
              </Col> */}
              <Col span={12}>
                <DeviceHighUsage data={reportAlert} />
              </Col>
              <Col span={12}>
                <DeviceInfringing data={reportDeviceInfringing} />
              </Col>
              <Col span={8}>
                <TopInstalledSoftware data={reportTopInstallSoftware} />
              </Col>
              <Col span={8}>
                <TopInstalledWindow data={reportTopInstallWindow} />
              </Col>
              <Col span={8}>
                <TopInstalledOffice data={reportTopInstallOffice} />
              </Col>
            </Row>
          </Col>
        </Row>
      </Card>
      <Card title={translate('device_part')} style={{ marginTop: '20px' }}>
        <Row gutter={[16, 16]}>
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
