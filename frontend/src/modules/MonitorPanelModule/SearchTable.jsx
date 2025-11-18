import { useState, useEffect } from 'react';
import { Form, Divider, Input, Button, Space, Card } from 'antd';
import useLanguage from '@/locale/useLanguage';

import { generate as uniqueId } from 'shortid';
import Loading from '@/components/Loading';

import { ClearOutlined, SearchOutlined } from '@ant-design/icons';
import { useDispatch } from 'react-redux';
import { useMonitorContext } from '@/context/monitor';

export default function SearchTable({ config, SearchForm, onSubmit }) {
  const { state, monitorContextAction } = useMonitorContext();
  const { optionSearch } = monitorContextAction;
  const { searchOption } = state;

  const translate = useLanguage();
  let { entity, UPDATE_ENTITY } = config;
  const [form] = Form.useForm();
  const [loading, setLoading] = useState(false);

  const dispatch = useDispatch();

  const handelSearch = (value) => {
    console.log(value);

    Object.keys(value).forEach((key) => {
      if (value[key] === undefined || value[key] === null || value[key] === false) {
        delete value[key];
      }
    });
    optionSearch.set(value);
  };

  useEffect(() => {
    if (searchOption.data) {
      if (searchOption.data.part) {
        form.setFieldValue('part', searchOption.data.part);
      } else {
        form.setFieldValue('part', null);
      }
      if (searchOption.data.factory) {
        form.setFieldValue('factory', searchOption.data.factory);
      }
    }
  }, [searchOption]);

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
