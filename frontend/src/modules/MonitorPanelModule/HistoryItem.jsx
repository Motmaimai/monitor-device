import { useEffect, useLayoutEffect } from 'react';
import { Button } from 'antd';
import { ArrowLeftOutlined } from '@ant-design/icons';
import { PageHeader } from '@/components/Monitor';

import { useSelector, useDispatch } from 'react-redux';
import useLanguage from '@/locale/useLanguage';
import { monitor } from '@/redux/monitor/actions';
import { useNavigate, useParams } from 'react-router-dom';
import NotFound from '@/components/NotFound';
import Loading from '@/components/Loading';
import { selectReadItem } from '@/redux/monitor/selectors';

export default function HistoryItem({ config, HistoryView }) {
  const translate = useLanguage();
  const { entity, ENTITY_NAME } = config;
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const { id } = useParams();

  const goBack = () => {
    navigate(-1); // quay lại 1 trang
  };

  useLayoutEffect(() => {
    dispatch(monitor.read({ entity: config.entity, id }));
  }, [id]);

  const { result: currentResult, isSuccess, isLoading = true } = useSelector(selectReadItem);

  useEffect(() => {
    dispatch(monitor.resetState());
  }, []);

  return (
    <>
      <PageHeader
        title={`${ENTITY_NAME}`}
        subtitle={currentResult?.osInfo?.hostname}
        actions={
          <Button onClick={goBack} icon={<ArrowLeftOutlined />}>
            {translate('back')}
          </Button>
        }
      />
      <Loading isLoading={isLoading}>
        {isSuccess ? (
          <HistoryView config={config} selectedItem={currentResult} />
        ) : (
          <NotFound entity={entity} />
        )}
      </Loading>
    </>
  );
}
