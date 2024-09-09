import NotFound from '@/components/NotFound';

import { MonitorLayout } from '@/layout';
import UpdateItem from '@/modules/MonitorPanelModule/UpdateItem';
import DeviceForm from '@/modules/DeviceModule/Forms/DeviceForm';
import PageLoader from '@/components/PageLoader';

import { monitor } from '@/redux/monitor/actions';
import useLanguage from '@/locale/useLanguage';
import { selectReadItem } from '@/redux/monitor/selectors';
import { useLayoutEffect } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { useParams, useNavigate } from 'react-router-dom';

export default function UpdateDeviceModule({ config }) {
  const dispatch = useDispatch();

  const { id } = useParams();
  const navigate = useNavigate();

  useLayoutEffect(() => {
    dispatch(monitor.read({ entity: config.entity, id }));
  }, [id]);

  const { result: currentResult, isSuccess, isLoading = true } = useSelector(selectReadItem);

  useLayoutEffect(() => {
    if (currentResult) {
      dispatch(monitor.currentAction({ actionType: 'update', data: currentResult }));
    }
  }, [currentResult]);

  if (isLoading) {
    return (
      <MonitorLayout>
        <PageLoader />
      </MonitorLayout>
    );
  } else
    return (
      <MonitorLayout>
        {isSuccess ? (
          <UpdateItem config={config} UpdateForm={DeviceForm} />
        ) : (
          <NotFound entity={config.entity} />
        )}
      </MonitorLayout>
    );
}
