import { useLayoutEffect } from 'react';

import { useDispatch } from 'react-redux';
import { monitor } from '@/redux/monitor/actions';

import { Card, Col, Divider, Row } from 'antd';
import SoftwareList from './components/SoftwareList';
import useLanguage from '@/locale/useLanguage';

export default function SoftwareDevicePanelModule({ config }) {
  const dispatch = useDispatch();
  const translate = useLanguage();

  const dispatcher = () => {
    dispatch(monitor.resetState());
  };

  useLayoutEffect(() => {
    const controller = new AbortController();
    dispatcher();
    return () => {
      controller.abort();
    };
  }, []);

  return (
    <>
      <Card>
        <Row gutter={5}>
          <Col span={24}>
            <Divider orientation="left">{translate('software-device')}</Divider>
            <p>List of applications installed on managed devices.</p>
          </Col>
          <Col span={24}>
            <SoftwareList />
          </Col>
        </Row>
      </Card>
    </>
  );
}
