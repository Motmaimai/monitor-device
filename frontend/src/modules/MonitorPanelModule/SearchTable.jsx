import { useState, useEffect } from 'react';
import { Form, Divider, Input, Button, Space, Card } from 'antd';
import useLanguage from '@/locale/useLanguage';

import { generate as uniqueId } from 'shortid';
import Loading from '@/components/Loading';

import { ClearOutlined, SearchOutlined } from '@ant-design/icons';
import { useDispatch } from 'react-redux';
import { monitor } from '@/redux/monitor/actions';

export default function SearchTable({ config, SearchForm, onSubmit }) {
  const translate = useLanguage();
  let { entity, UPDATE_ENTITY } = config;
  const [form] = Form.useForm();
  const [loading, setLoading] = useState(false);

  const dispatch = useDispatch();

  return (
    <>
      <Loading isLoading={loading}>
        <Card title={translate('search_form')} bordered={true}>
          <Form form={form} layout="vertical" onFinish={onSubmit}>
            <SearchForm />
            <div style={{ textAlign: 'right' }}>
              <Space size="small">
                <Button
                  onClick={() => {
                    form.resetFields();
                    onSubmit();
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
