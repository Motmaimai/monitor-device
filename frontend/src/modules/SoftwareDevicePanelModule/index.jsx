import { useLayoutEffect } from 'react';
import { useDispatch } from 'react-redux';
import { monitor } from '@/redux/monitor/actions';

import SoftwareList from './components/SoftwareList';

export default function SoftwareDevicePanelModule() {
  const dispatch = useDispatch();
  useLayoutEffect(() => {
    dispatch(monitor.resetState());
  }, [dispatch]);
  return <SoftwareList />;
}
