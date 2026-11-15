import { useLayoutEffect } from 'react';
import { useDispatch } from 'react-redux';
import { monitor } from '@/redux/monitor/actions';

import OfficeList from './components/OfficeList';

export default function OfficeDevicePanelModule() {
  const dispatch = useDispatch();
  useLayoutEffect(() => {
    dispatch(monitor.resetState());
  }, [dispatch]);
  return <OfficeList />;
}
