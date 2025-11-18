import { useState, useEffect } from 'react';
import { Form, Divider, Input, Button, Space, Card } from 'antd';
import useLanguage from '@/locale/useLanguage';

import Loading from '@/components/Loading';

export default function RightItem({ config, RightElement }) {
  const translate = useLanguage();
  let { entity, UPDATE_ENTITY } = config;

  return (
    <>
      <Loading isLoading={false}>
        <RightElement />
      </Loading>
    </>
  );
}
