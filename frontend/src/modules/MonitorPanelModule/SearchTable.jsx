import { useEffect } from 'react';
import { Form, Button } from 'antd';
import useLanguage from '@/locale/useLanguage';
import { useSearchParams } from 'react-router-dom';

import { ClearOutlined, SearchOutlined } from '@ant-design/icons';
import { useSelector } from 'react-redux';
import { selectAuth } from '@/redux/auth/selectors';

// Params owned by the table (paging, sorting, quick search) rather than this form.
const TABLE_PARAMS = ['items', 'sortBy', 'sortOrder', 'q'];

export default function SearchTable({ formElements }) {
  const [searchParams, setSearchParams] = useSearchParams();
  const { current: authCurrent } = useSelector(selectAuth);

  const translate = useLanguage();
  const [form] = Form.useForm();

  // Keep the table's paging size / sort / quick search when the filters change; go back to page 1.
  const tableParams = () =>
    Object.fromEntries(TABLE_PARAMS.filter((k) => searchParams.has(k)).map((k) => [k, searchParams.get(k)]));

  const handelSearch = (value) => {
    Object.keys(value).forEach((key) => {
      if (value[key] === undefined || value[key] === null || value[key] === '') {
        delete value[key];
      }
    });
    setSearchParams({ ...tableParams(), ...value });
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
    <div className="md-filters">
      <Form form={form} layout="vertical" onFinish={handelSearch}>
        {formElements}
        <div className="md-filters__actions">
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
        </div>
      </Form>
    </div>
  );
}
