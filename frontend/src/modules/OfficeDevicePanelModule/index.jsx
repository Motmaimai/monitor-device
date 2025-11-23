import { useLayoutEffect } from 'react';

import { useDispatch } from 'react-redux';
import { monitor } from '@/redux/monitor/actions';

import { Card, Col, Divider, Row } from 'antd';
import OfficeList from './components/OfficeList';
import useLanguage from '@/locale/useLanguage';

export default function WindowsDevicePanelModule({ config }) {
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
            <Divider orientation="left">{translate('office-device')}</Divider>
            <p>List of office installed on managed devices.</p>
          </Col>
          <Col span={24}>
            <OfficeList />
          </Col>
        </Row>
      </Card>
    </>
  );
}
