import { useLayoutEffect, useState } from 'react';

import DataTable from './DataTable';

import Delete from './DeleteItem';

import { useDispatch, useSelector } from 'react-redux';
import { monitor } from '@/redux/monitor/actions';

import { useMonitorContext } from '@/context/monitor';
import ChangeInfoModal from '@/components/MonitorModal/ChangeInfoModal';
import { Button, Card, Col, Row } from 'antd';
import RightItem from './RightItem';
import { selectAuth } from '@/redux/auth/selectors';
import SortWareCheckModal from '@/components/MonitorModal/SortWareCheckModal';
import SearchTable from './SearchTable';
import { ArrowsAltOutlined, ShrinkOutlined } from '@ant-design/icons';
import { useAppContext } from '@/context/appContext';

export default function MonitorPanel({ config, extra, headerAction, searchForm, rightElement }) {
  const { state: stateApp, appContextAction } = useAppContext();
  const { isDeviceMenuClose } = stateApp;
  const { deviceMenu } = appContextAction;
  const { current } = useSelector(selectAuth);
  const dispatch = useDispatch();
  const { state } = useMonitorContext();
  const { deleteModal } = state;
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
      <Row gutter={5}>
        {current.role === 'tracker' ? (
          ''
        ) : (
          <Col span={isDeviceMenuClose ? 0 : 4}>
            <RightItem config={config} rightElement={rightElement} />
          </Col>
        )}

        <Col span={current.role === 'tracker' ? 24 : isDeviceMenuClose ? 24 : 20}>
          {current.role === 'tracker' ? (
            ''
          ) : (
            <Card size="small">
              <Button onClick={() => deviceMenu.collapse()}>
                {isDeviceMenuClose ? <ShrinkOutlined /> : <ArrowsAltOutlined />}
              </Button>
            </Card>
          )}

          <DataTable
            config={config}
            extra={extra}
            headerAction={headerAction}
            searchForm={<SearchTable config={config} formElements={searchForm} />}
          />
        </Col>
      </Row>

      <ChangeInfoModal />
      <SortWareCheckModal />
      <Delete config={config} isOpen={deleteModal.isOpen} />
    </>
  );
}
