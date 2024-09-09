import { useState, useEffect, useLayoutEffect } from 'react';
import { Divider } from 'antd';

import { Button } from 'antd';
import { PageHeader } from '@ant-design/pro-layout';
import { CloseCircleOutlined } from '@ant-design/icons';

import { useSelector, useDispatch } from 'react-redux';
import useLanguage from '@/locale/useLanguage';
import { monitor } from '@/redux/monitor/actions';
import { generate as uniqueId } from 'shortid';
import { useNavigate, useParams } from 'react-router-dom';
import NotFound from '@/components/NotFound';
import Loading from '@/components/Loading';
import { selectReadItem } from '@/redux/monitor/selectors';

export default function MonitorItem({ config, MonitorView }) {
  const translate = useLanguage();
  const { entity, ENTITY_NAME } = config;
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const { id } = useParams();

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
        onBack={() => {
          navigate(`/${entity.toLowerCase()}`);
        }}
        title={`${ENTITY_NAME}`}
        // subTitle="This is cuurent erp page"
        extra={[
          <Button
            key={`${uniqueId()}`}
            onClick={() => {
              navigate(`/${entity.toLowerCase()}`);
            }}
            icon={<CloseCircleOutlined />}
          >
            {translate('Close')}
          </Button>,
        ]}
        style={{
          padding: '20px 0px',
        }}
      ></PageHeader>
      <Divider dashed />
      <Loading isLoading={isLoading}>
        {isSuccess ? (
          <MonitorView config={config} selectedItem={currentResult} />
        ) : (
          <NotFound entity={entity} />
        )}
      </Loading>
    </>
  );
}
