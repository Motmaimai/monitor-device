import { useState, useEffect } from 'react';
import { Form, Divider, Input, Button, Space, Card } from 'antd';
import useLanguage from '@/locale/useLanguage';

import { generate as uniqueId } from 'shortid';
import Loading from '@/components/Loading';

import { useDispatch } from 'react-redux';
import { monitor } from '@/redux/monitor/actions';

export default function RightItem({ config, RightElement }) {
  const translate = useLanguage();
  let { entity, UPDATE_ENTITY } = config;

  const dispatch = useDispatch();

  const onSubmit = (fieldsValue) => {
    dispatch(monitor.list({ entity, options }));
  };

  return (
    <>
      <Loading isLoading={false}>
        <RightElement />
      </Loading>
    </>
  );
}
