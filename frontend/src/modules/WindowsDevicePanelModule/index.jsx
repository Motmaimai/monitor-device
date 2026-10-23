import { useLayoutEffect } from 'react';

import { useDispatch } from 'react-redux';
import { monitor } from '@/redux/monitor/actions';

import WindowsList from './components/WindowsList';
import useLanguage from '@/locale/useLanguage';
import { PageHeader } from '@/components/Monitor';

export default function WindowsDevicePanelModule() {
  const dispatch = useDispatch();
  const translate = useLanguage();

  useLayoutEffect(() => {
    dispatch(monitor.resetState());
  }, [dispatch]);

  return (
    <>
      <PageHeader title={translate('windows-device')} subtitle={translate('windows_inventory_hint')} />
      <WindowsList />
    </>
  );
}
