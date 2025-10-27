import React, { useEffect, useState } from 'react';
import { Card, Col, Image, Row, Tooltip } from 'antd';
import useLanguage from '@/locale/useLanguage';

import icon_audio from '@/style/images/menuIcons/audio.png';
import icon_battery from '@/style/images/menuIcons/battery.png';
import icon_bluetooth from '@/style/images/menuIcons/bluetooth.png';
import icon_computer_networks from '@/style/images/menuIcons/computer-networks.png';
import icon_cpu from '@/style/images/menuIcons/cpu.png';
import icon_display from '@/style/images/menuIcons/display.png';
import icon_gpu from '@/style/images/menuIcons/gpu.png';
import icon_hdd from '@/style/images/menuIcons/hdd.png';
import icon_printer from '@/style/images/menuIcons/printer.png';
import icon_ram from '@/style/images/menuIcons/ram.png';
import icon_system_info from '@/style/images/menuIcons/system-info.png';
import icon_usb from '@/style/images/menuIcons/usb.png';
import icon_wifi from '@/style/images/menuIcons/wifi.png';
import icon_windows from '@/style/images/menuIcons/windows.png';
import icon_device from '@/style/images/menuIcons/device.png';

import { OrderedListOutlined } from '@ant-design/icons';
import './style.css';
import { useNavigate } from 'react-router-dom';
import { useDispatch, useSelector } from 'react-redux';
import { monitor } from '@/redux/monitor/actions';
import { selectListAllItem } from '@/redux/monitor/selectors';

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
          <div className="device-info">
            <Card
              cover={<img className="icon-card" alt="audio" src={icon_device} />}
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
                {translate('number_device_registered')} : {result?.items.length}{' '}
                {translate('device')}
              </div>
            </Card>
          </div>
          <div className="system-info">
            <Card>
              <Tooltip key="info" placement="top" title={translate('audio')}>
                <Image className="item" src={icon_audio} />
              </Tooltip>
              <Tooltip key="info" placement="top" title={translate('battery')}>
                <Image className="item" src={icon_battery} />
              </Tooltip>
              <Tooltip key="info" placement="top" title={translate('bluetooth')}>
                <Image className="item" src={icon_bluetooth} />
              </Tooltip>
              <Tooltip key="info" placement="top" title={translate('computer_networks')}>
                <Image className="item" src={icon_computer_networks} />
              </Tooltip>
              <Tooltip key="info" placement="top" title={translate('cpu')}>
                <Image className="item" src={icon_cpu} />
              </Tooltip>
              <Tooltip key="info" placement="top" title={translate('display')}>
                <Image className="item" src={icon_display} />
              </Tooltip>
              <Tooltip key="info" placement="top" title={translate('gpu')}>
                <Image className="item" src={icon_gpu} />
              </Tooltip>
              <Tooltip key="info" placement="top" title={translate('hdd')}>
                <Image className="item" src={icon_hdd} />
              </Tooltip>
              <Tooltip key="info" placement="top" title={translate('ram')}>
                <Image className="item" src={icon_ram} />
              </Tooltip>
              <Tooltip key="info" placement="top" title={translate('system_info')}>
                <Image className="item" src={icon_system_info} />
              </Tooltip>
              <Tooltip key="info" placement="top" title={translate('printer')}>
                <Image className="item" src={icon_printer} />
              </Tooltip>
              <Tooltip key="info" placement="top" title={translate('usb')}>
                <Image className="item" src={icon_usb} />
              </Tooltip>
              <Tooltip key="info" placement="top" title={translate('wifi')}>
                <Image className="item" src={icon_wifi} />
              </Tooltip>
              <Tooltip key="info" placement="top" title={translate('windows')}>
                <Image className="item" src={icon_windows} />
              </Tooltip>
            </Card>
          </div>
        </Row>
      </Card>
    </>
  );
}
