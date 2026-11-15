import { useLayoutEffect } from 'react';
import { useDispatch } from 'react-redux';
import { monitor } from '@/redux/monitor/actions';

import ServiceList from './components/ServiceList';

export default function ServiceDevicePanelModule() {
  const dispatch = useDispatch();
  useLayoutEffect(() => {
    dispatch(monitor.resetState());
  }, [dispatch]);
  return <ServiceList />;
}
