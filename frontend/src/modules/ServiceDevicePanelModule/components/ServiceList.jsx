import React, { useEffect, useState } from 'react';
import { Button, Card, Col, Form, Input, List, Row, Space, Tag } from 'antd';
import { useSearchParams } from 'react-router-dom';
import { request } from '@/request';
import useLanguage from '@/locale/useLanguage';
import { generate as uniqueId } from 'shortid';
import {
  ClearOutlined,
  DownloadOutlined,
  FileExcelOutlined,
  MenuFoldOutlined,
  SearchOutlined,
  SettingOutlined,
} from '@ant-design/icons';
import { Link } from 'react-router-dom';
import { ProTable } from '@ant-design/pro-components';
import AutoCompleteAsync from '@/components/AutoCompleteAsync';
import { useSelector } from 'react-redux';
import { selectAuth } from '@/redux/auth/selectors';
import { exportViolationReport } from '@/utils/helpers'; // Hoặc hàm export phù hợp với service

export default function ServiceList() {
  const [searchParams, setSearchParams] = useSearchParams();
  const { current: authCurrent } = useSelector(selectAuth);
  const translate = useLanguage();
  const [dataSource, setDataSource] = useState();
  const [totalServices, setTotalServices] = useState(0);
  const [totalDevice, setTotalDevice] = useState(0);
  const [loading, setLoading] = useState(true);
  const [form] = Form.useForm();
  const [disableFactory, setDisableFactory] = useState(false);
  const [disablePart, setDisablePart] = useState(false);

  const mapStatusColor = (status) => {
    switch (status?.toLowerCase()) {
      case 'running':
        return 'green';
      case 'stopped':
        return 'volcano';
      case 'paused':
        return 'orange';
      default:
        return 'default';
    }
  };

  const handelExportExcel = () => {
    exportViolationReport(dataSource);
  };

  const handelExportExcelByPart = async () => {
    const factories = await request.listAll({ entity: 'factory' });
    if (factories.success) {
      for (const factory of factories.result || []) {
        const parts = await request.listAll({ entity: 'part' });
        if (parts.success) {
          for (const part of parts.result || []) {
            const options = {
              factory: factory._id,
              part: part._id,
            };
            await request
              .get({ entity: 'device/service-device', options: options })
              .then((res) => {
                const dataExcel = res.result;
                if (dataExcel && dataExcel.length > 0) {
                  exportViolationReport(dataExcel, factory.name + '-' + part.name);
                }
              });
          }
        }
      }
    }
  };

  const onSubmit = (fieldsValue) => {
    Object.keys(fieldsValue).forEach((key) => {
      if (fieldsValue[key] == null || fieldsValue[key] == undefined) {
        delete fieldsValue[key];
      }
    });

    if (fieldsValue?.factory || fieldsValue?.part || fieldsValue?.name) {
      setSearchParams(fieldsValue);
    } else {
      setSearchParams({});
    }
  };

  const handleChange = (e) => {
    const params = {
      ...Object.fromEntries(searchParams.entries()),
    };
    if (e.target.value) {
      setSearchParams({ ...params, name: e.target.value });
    } else {
      delete params.name;
      setSearchParams(params);
    }
  };

  const handleSelected = (value, key) => {
    const params = {
      ...Object.fromEntries(searchParams.entries()),
    };
    if (key == 'part') {
      if (value) params.part = value;
      else delete params.part;
    } else if (key == 'factory') {
      if (value) params.factory = value;
      else delete params.factory;
    }
    setSearchParams(params);
  };

  const columns = [
    {
      title: translate('service_name') || 'Service Name',
      sorter: (a, b) => {
        const nameA = a.name || '';
        const nameB = b.name || '';
        return nameA.localeCompare(nameB);
      },
      dataIndex: 'name',
    },
    {
      title: translate('raw_name') || 'Raw Name',
      dataIndex: 'rawName',
      key: 'rawName',
    },
    {
      title: translate('count') || 'Count',
      dataIndex: 'count',
      key: 'count',
      width: 100,
    },
    {
      title: translate('devices') || 'Devices',
      dataIndex: 'devices',
      hidden: true,
    },
  ];

  useEffect(() => {
    const params = Object.fromEntries(searchParams.entries());

    Object.keys(params).forEach((key) => {
      [null, undefined, '', 'null'].includes(params[key]) &&
        delete params[key];
    });

    form.setFieldsValue(params);
    setLoading(true);
    request.get({ entity: 'device/service-device', options: params }).then((res) => {
      const data = (res.result || []).map((x, i) => {
        return {
          ...x,
          key: i,
        };
      });
      if (params.name) {
        let filter = data.filter((x) => x.name?.includes(params.name) || x.rawName?.includes(params.name));
        setDataSource(filter);
      } else {
        setDataSource(data);
      }
      setLoading(false);
    });
  }, [searchParams]);

  const buttonActions = () => {
    let actions = [
      <Button key={uniqueId()} icon={<DownloadOutlined />}>
        {translate('number_of_installations_on_device') || 'Total Devices'} - {totalDevice}
      </Button>,
      <Button key={uniqueId()} icon={<SettingOutlined />}>
        {translate('total_services') || 'Total Services'} - {totalServices}
      </Button>,
      <Button key={uniqueId()} onClick={handelExportExcel} icon={<FileExcelOutlined />}>
        {translate('export_excel') || 'Export Excel'}
      </Button>,
    ];
    if (authCurrent.role === 'admin') {
      actions.push(
        <Button
          key={uniqueId()}
          onClick={async () => {
            await handelExportExcelByPart();
          }}
          icon={<MenuFoldOutlined />}
        >
          {translate('export_excel_by_part') || 'Export by Part'}
        </Button>
      );
    }
    return actions;
  };

  useEffect(() => {
    if (authCurrent?.option && authCurrent.option.length > 0) {
      let option = {};
      authCurrent.option.forEach((element) => {
        form.setFieldValue(element.key, element.value);
        if (element.key === 'part') {
          setDisablePart(true);
          option.part = element.value;
        }
        if (element.key === 'factory') {
          setDisableFactory(true);
          option.factory = element.value;
        }
      });
      setSearchParams((prev) => ({ ...Object.fromEntries(prev.entries()), ...option }));
    }
  }, [authCurrent]);

  useEffect(() => {
    if (dataSource) {
      const totalCount = dataSource.reduce((sum, item) => sum + (item.count || 0), 0);
      setTotalDevice(totalCount);
      setTotalServices(dataSource.length);
    }
  }, [dataSource]);

  return (
    <>
      <Card title={translate('search') || 'Search'}>
        <Row gutter={[5, 5]}>
          <Form style={{ width: '100%' }} form={form} layout="inline" onFinish={onSubmit}>
            <Col className="gutter-row" span={8}>
              <Form.Item label={translate('service_name') || 'Service Name'} name="name">
                <Input placeholder={translate('service_name') || 'Service Name'} onChange={handleChange} allowClear />
              </Form.Item>
            </Col>
            <Col className="gutter-row" span={6}>
              <Form.Item label={translate('factory') || 'Factory'} name="factory">
                <AutoCompleteAsync
                  disabled={disableFactory}
                  entity={'factory'}
                  displayLabels={['name']}
                  searchFields={'name'}
                  onChange={(value) => {
                    handleSelected(value, 'factory');
                  }}
                />
              </Form.Item>
            </Col>
            <Col className="gutter-row" span={6}>
              <Form.Item label={translate('part') || 'Part'} name="part">
                <AutoCompleteAsync
                  disabled={disablePart}
                  entity={'part'}
                  displayLabels={['name']}
                  searchFields={'name'}
                  onChange={(value) => {
                    handleSelected(value, 'part');
                  }}
                />
              </Form.Item>
            </Col>
            <Col className="gutter-row" span={4}>
              <div style={{ textAlign: 'right' }}>
                <Space size="small">
                  <Button
                    onClick={() => {
                      form.resetFields();
                      setSearchParams({});
                    }}
                    icon={<ClearOutlined />}
                  >
                    {translate('clear') || 'Clear'}
                  </Button>
                  <Button type="primary" htmlType="submit" icon={<SearchOutlined />}>
                    {translate('search') || 'Search'}
                  </Button>
                </Space>
              </div>
            </Col>
          </Form>
        </Row>
      </Card>
      <br />
      <ProTable
        loading={loading}
        columns={columns}
        search={false}
        dataSource={dataSource}
        pagination={{
          defaultPageSize: 20,
          showSizeChanger: true,
          pageSizeOptions: ['20', '50', '100'],
        }}
        toolBarRender={() => buttonActions()}
        expandable={{
          expandedRowRender: (record) => (
              <List
                size="small"
                header={<strong>{translate('device_list') || 'Device List'} ({record.devices?.length || 0})</strong>}
                dataSource={record.devices}
                renderItem={(item) => (
                  <List.Item>
                    <Space direction="horizontal" size="middle">
                      <Link to={`/device/monitor/${item.deviceId}`}>
                        <strong>{item?.hostname}</strong> ({item?.ip4})
                      </Link>
                      <span>- {item?.factory} / {item?.part}</span>
                      <span>- User: {item?.username || 'N/A'}</span>
                      {item?.status && (
                        <Tag color={mapStatusColor(item.status)}>{item.status}</Tag>
                      )}
                      {item?.path && <span style={{ color: '#888', fontSize: '12px' }}>Path: {item.path}</span>}
                    </Space>
                  </List.Item>
                )}
              />
          ),
          rowExpandable: (record) => record.devices && record.devices.length > 0,
        }}
      />
    </>
  );
}