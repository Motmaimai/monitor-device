import { useLayoutEffect } from 'react';
import { useDispatch } from 'react-redux';
import { monitor } from '@/redux/monitor/actions';

import WindowsList from './components/WindowsList';

export default function WindowsDevicePanelModule() {
  const dispatch = useDispatch();
  useLayoutEffect(() => {
    dispatch(monitor.resetState());
  }, [dispatch]);
  return <WindowsList />;
}
