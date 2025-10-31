import React, { useEffect, useState } from 'react';
import { Card, Col, Image, Row, Tooltip } from 'antd';
import useLanguage from '@/locale/useLanguage';

import icon_device from '@/style/images/menuIcons/device.png';

import { OrderedListOutlined } from '@ant-design/icons';
import './style.css';
import { Link, useNavigate } from 'react-router-dom';
import { useDispatch, useSelector } from 'react-redux';
import { monitor } from '@/redux/monitor/actions';
import { selectListAllItem } from '@/redux/monitor/selectors';
import DevicePart from './DevicePart';
import DeviceFactory from './DeviceFactory';

export default function DashboardModule() {
  const translate = useLanguage();
  const navigate = useNavigate();
  const dispatch = useDispatch();
  const { result } = useSelector(selectListAllItem);

  useEffect(() => {
    dispatch(monitor.listAll({ entity: 'device' }));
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
                <Link to={'/device'}>
                  {translate('number_device_registered')} : {result?.items.length}{' '}
                  {translate('device')}
                </Link>
              </div>
            </Card>
          </Col>
          <Col span={20}>
            <DeviceFactory />
            <DevicePart />
          </Col>
        </Row>
      </Card>
    </>
  );
}
