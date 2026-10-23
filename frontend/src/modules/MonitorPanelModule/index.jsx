import { useLayoutEffect } from 'react';

import DataTable from './DataTable';

import Delete from './DeleteItem';

import { useDispatch, useSelector } from 'react-redux';
import { monitor } from '@/redux/monitor/actions';

import { useMonitorContext } from '@/context/monitor';
import ChangeInfoModal from '@/components/MonitorModal/ChangeInfoModal';
import RightItem from './RightItem';
import { selectAuth } from '@/redux/auth/selectors';
import SearchTable from './SearchTable';
import { useAppContext } from '@/context/appContext';
import ViolationModal from '@/components/MonitorModal/ViolationModal';

export default function MonitorPanel({ config, extra, headerAction, searchForm, rightElement }) {
  const { state: stateApp } = useAppContext();
  const { isDeviceMenuClose } = stateApp;
  const { current } = useSelector(selectAuth);
  const dispatch = useDispatch();
  const { state } = useMonitorContext();
  const { deleteModal } = state;

  useLayoutEffect(() => {
    dispatch(monitor.resetState());
  }, [dispatch]);

  // Trackers have no factory/part navigation.
  const showSidePanel = current.role !== 'tracker' && !isDeviceMenuClose && rightElement;

  return (
    <>
      <div className={`md-inventory${showSidePanel ? ' md-inventory--with-side' : ''}`}>
        {showSidePanel && (
          <aside className="md-inventory__side">
            <RightItem config={config} rightElement={rightElement} />
          </aside>
        )}
        <div className="md-inventory__main">
          <DataTable
            config={config}
            extra={extra}
            headerAction={headerAction}
            canToggleSidePanel={current.role !== 'tracker' && Boolean(rightElement)}
            searchForm={<SearchTable config={config} formElements={searchForm} />}
          />
        </div>
      </div>

      <ChangeInfoModal />
      <ViolationModal />
      <Delete config={config} isOpen={deleteModal.isOpen} />
    </>
  );
}
