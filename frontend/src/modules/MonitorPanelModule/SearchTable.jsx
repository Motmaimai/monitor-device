import { useState, useEffect } from 'react';
import { Form, Button, Space, Card } from 'antd';
import useLanguage from '@/locale/useLanguage';
import { useSearchParams } from 'react-router-dom';
import { generate as uniqueId } from 'shortid';
import Loading from '@/components/Loading';

import { ClearOutlined, SearchOutlined } from '@ant-design/icons';
import { useSelector } from 'react-redux';
import { selectAuth } from '@/redux/auth/selectors';

export default function SearchTable({ config, SearchForm, onSubmit }) {
  const [searchParams, setSearchParams] = useSearchParams();
  const { current: authCurrent } = useSelector(selectAuth);

  const translate = useLanguage();
  let { entity, UPDATE_ENTITY } = config;
  const [form] = Form.useForm();
  const [loading, setLoading] = useState(false);

  const handelSearch = (value) => {
    Object.keys(value).forEach((key) => {
      if (value[key] === undefined || value[key] === null) {
        delete value[key];
      }
    });
    setSearchParams(value);
  };

  useEffect(() => {
    const params = Object.fromEntries(searchParams.entries());
    if (params) {
      Object.entries(params).forEach(([key, value]) => {
        if (value === 'true') value = true;
        else if (value === 'false') value = false;
        form.setFieldValue(key, value);
      });
    }
  }, [searchParams]);

  useEffect(() => {
    if (authCurrent.option) {
      let option = {};
      authCurrent.option.forEach((element) => {
        form.setFieldValue(element.key, element.value);
        if (element.key === 'part') option.part = element.value;
        if (element.key === 'factory') option.factory = element.value;
      });
      if (Object.keys(option).length > 0) setSearchParams(option);
    }
  }, [authCurrent]);

  return (
    <>
      <Loading isLoading={loading}>
        <Card title={translate('search_form')} bordered={true}>
          <Form form={form} layout="vertical" onFinish={handelSearch}>
            <SearchForm />
            <div style={{ textAlign: 'right' }}>
              <Space size="small">
                <Button
                  onClick={() => {
                    form.resetFields();
                    setSearchParams({});
                  }}
                  icon={<ClearOutlined />}
                >
                  {translate('clear')}
                </Button>
                <Button type="primary" htmlType="submit" icon={<SearchOutlined />}>
                  {translate('search')}
                </Button>
              </Space>
            </div>
          </Form>
        </Card>
      </Loading>
    </>
  );
}
