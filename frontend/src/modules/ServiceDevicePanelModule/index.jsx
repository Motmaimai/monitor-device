import { useLayoutEffect } from 'react';

import { useDispatch } from 'react-redux';
import { monitor } from '@/redux/monitor/actions';

import ServiceList from './components/ServiceList';
import useLanguage from '@/locale/useLanguage';
import { PageHeader } from '@/components/Monitor';

export default function SoftwareDevicePanelModule() {
  const dispatch = useDispatch();
  const translate = useLanguage();

  useLayoutEffect(() => {
    dispatch(monitor.resetState());
  }, [dispatch]);

  return (
    <>
      <PageHeader title={translate('service-device')} subtitle={translate('service_inventory_hint')} />
      <ServiceList />
    </>
  );
}
