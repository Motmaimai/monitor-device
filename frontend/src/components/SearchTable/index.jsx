import { useEffect } from 'react';
import { Form, Button, Input, Select, Space } from 'antd';
import { ClearOutlined, SearchOutlined, FilterOutlined } from '@ant-design/icons';
import { useSearchParams } from 'react-router-dom';
import useLanguage from '@/locale/useLanguage';
import './style.css';
const managed = ['part', 'factory', 'tool-version', 'software-check'];
export default function SearchTable({ config, formElements }) {
  const [params, setParams] = useSearchParams();
  const t = useLanguage();
  const [form] = Form.useForm();
  const compact = managed.includes(config.entity);
  useEffect(() => {
    form.resetFields();
    form.setFieldsValue(
      Object.fromEntries(
        [...params.entries()].map(([key, value]) => [
          key,
          !compact && ['true', 'false'].includes(value) ? value === 'true' : value,
        ])
      )
    );
  }, [params, form, compact]);
  const submit = (values) => {
    const next = { page: '1', items: params.get('items') || '20' };
    for (const [key, value] of Object.entries(values))
      if (value !== undefined && value !== null && value !== '') next[key] = String(value);
    setParams(next);
  };
  return (
    <Form form={form} onFinish={submit} className="catalog-search" layout="inline">
      <span className="catalog-search-label">
        <FilterOutlined /> {t('filters')}
      </span>
      {compact ? (
        <>
          <Form.Item name="q" className="catalog-search-query">
            <Input
              allowClear
              prefix={<SearchOutlined />}
              aria-label={t('catalog_search')}
              placeholder={t(
                config.entity === 'software-check'
                  ? 'catalog_software_hint'
                  : config.entity === 'tool-version'
                  ? 'catalog_tool_hint'
                  : 'catalog_name_hint'
              )}
            />
          </Form.Item>
          {config.entity === 'tool-version' && (
            <Form.Item name="windows">
              <Select
                allowClear
                placeholder="Windows"
                aria-label="Windows"
                options={['windows7', 'windows10'].map((value) => ({
                  value,
                  label: value === 'windows7' ? 'Windows 7' : 'Windows 10',
                }))}
              />
            </Form.Item>
          )}
          {config.entity === 'software-check' && (
            <>
              <Form.Item name="isCheck">
                <Select
                  allowClear
                  placeholder={t('catalog_check_status')}
                  aria-label={t('catalog_check_status')}
                  options={[
                    { value: 'true', label: t('catalog_enabled') },
                    { value: 'false', label: t('catalog_disabled') },
                  ]}
                />
              </Form.Item>
              <Form.Item name="levelViolation">
                <Select
                  allowClear
                  placeholder={t('level_violation')}
                  aria-label={t('level_violation')}
                  options={[
                    'none',
                    'low_rick',
                    'medium_rick',
                    'high_rick',
                    'critical',
                    'undefined_rick',
                  ].map((value) => ({ value, label: t(value) }))}
                />
              </Form.Item>
            </>
          )}
        </>
      ) : (
        formElements
      )}
      <Space className="catalog-search-actions">
        <Button
          icon={<ClearOutlined />}
          onClick={() => {
            form.resetFields();
            setParams({ page: '1', items: params.get('items') || '20' });
          }}
        >
          {t('clear')}
        </Button>
        <Button type="primary" htmlType="submit" icon={<SearchOutlined />}>
          {t('search')}
        </Button>
      </Space>
    </Form>
  );
}
