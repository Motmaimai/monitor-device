import { useState, useEffect } from 'react';
import { Form, Divider, Input, Button, Space, Card } from 'antd';
import useLanguage from '@/locale/useLanguage';

import Loading from '@/components/Loading';

export default function RightItem({ config, rightElement }) {
  const translate = useLanguage();
  let { entity, UPDATE_ENTITY } = config;
  useEffect(() => {
    console.log('rightElement', rightElement);
  }, [rightElement]);
  return (
    <>
      <Loading isLoading={false}>{rightElement}</Loading>
    </>
  );
}
