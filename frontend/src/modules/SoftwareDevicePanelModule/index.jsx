import { useLayoutEffect } from 'react';

import { useDispatch } from 'react-redux';
import { monitor } from '@/redux/monitor/actions';

import SoftwareList from './components/SoftwareList';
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
      <PageHeader title={translate('software-device')} subtitle={translate('software_inventory_hint')} />
      <SoftwareList />
    </>
  );
}
