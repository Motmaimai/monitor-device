import { useLayoutEffect } from 'react';

import DataTable from './DataTable';

import Delete from './DeleteItem';

import { useDispatch, useSelector } from 'react-redux';
import { monitor } from '@/redux/monitor/actions';

import { useMonitorContext } from '@/context/monitor';
import ChangeInfoModal from '@/components/MonitorModal/ChangeInfoModal';
import { Col, Row } from 'antd';
import RightItem from './RightItem';
import { selectAuth } from '@/redux/auth/selectors';
import SortWareCheckModal from '@/components/MonitorModal/SortWareCheckModal';
import SearchTable from './SearchTable';

export default function MonitorPanel({ config, extra, headerAction, searchForm, rightElement }) {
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
          <Col span={4}>
            <RightItem config={config} rightElement={rightElement} />
          </Col>
        )}

        <Col span={current.role === 'tracker' ? 24 : 20}>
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
