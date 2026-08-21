import React, { useEffect, useState } from 'react';
import { Button, Card, Col, Form, Image, Input, List, Row, Space, Tag } from 'antd';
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
  WindowsOutlined,
} from '@ant-design/icons';
import { Link } from 'react-router-dom';
import defaultIcon from '@/style/images/softwareIcons/default.png';
import { ProTable } from '@ant-design/pro-components';
import AutoCompleteAsync from '@/components/AutoCompleteAsync';
import { useSelector } from 'react-redux';
import { selectAuth } from '@/redux/auth/selectors';
import { exportViolationReport } from '@/utils/helpers';

import itteamtrackingtool from '@/style/icons/111111.png';
import microsoftWord from '@/style/icons/117563.png';
import microsoftExcel from '@/style/icons/117561.png';
import microsoftPowerPoint from '@/style/icons/117567.png';
import microsoftOutlook from '@/style/icons/117562.png';
import microsoftOneNote from '@/style/icons/117560.png';
import microsoftAccess from '@/style/icons/117569.png';
import microsoftTeams from '@/style/icons/117564.png';

const iconSoftware = [
  { appName: 'itteamtrackingtool', icon: itteamtrackingtool },
  { appName: 'Microsoft Word', icon: microsoftWord },
  { appName: 'Microsoft Excel', icon: microsoftExcel },
  { appName: 'Microsoft PowerPoint', icon: microsoftPowerPoint },
  { appName: 'Microsoft Outlook', icon: microsoftOutlook },
  { appName: 'Microsoft OneNote', icon: microsoftOneNote },
  { appName: 'Microsoft Access', icon: microsoftAccess },
  { appName: 'Microsoft Teams', icon: microsoftTeams },
];

export default function SoftwareList() {
  const [searchParams, setSearchParams] = useSearchParams();
  const { current: authCurrent } = useSelector(selectAuth);
  const translate = useLanguage();
  const [dataSource, setDataSource] = useState();
  const [totalSortWare, setTotalSortWare] = useState(0);
  const [totalDevice, setTotalDevice] = useState(0);
  const [loading, setLoading] = useState(true);
  const [form] = Form.useForm();
  const [disableFactory, setDisableFactory] = useState(false);
  const [disablePart, setDisablePart] = useState(false);

  const mapColorLevel = (value) => {
    switch (value) {
      case 'none':
        return '';
      case 'low_rick':
        return 'green';
      case 'medium_rick':
        return 'volcano';
      case 'high_rick':
        return 'red';
      case 'critical':
        return 'orange';
      case 'undefined_rick':
        return '#808080';
      default:
        return '';
    }
  };
  const mapTitleLevel = (value) => {
    switch (value) {
      case 'none':
        return '';
      case 'low_rick':
        return translate('low_rick');
      case 'medium_rick':
        return translate('medium_rick');
      case 'high_rick':
        return translate('high_rick');
      case 'critical':
        return translate('critical');
      case 'undefined_rick':
        return translate('undefined_rick');
      default:
        return '';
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
              .get({ entity: 'device/software-device', options: options })
              .then((res) => {
                const dataExcel = res.result;
                if (dataExcel.length > 0) {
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

    if (fieldsValue?.factory || fieldsValue?.part) {
      setSearchParams(fieldsValue);
    }
  };

  const handleChange = (e) => {
    const params = {
      ...Object.fromEntries(searchParams.entries()),
      levelViolation: searchParams.getAll('levelViolation'),
    };
    if (e.target.value) {
      setSearchParams({ ...params, name: e.target.value });
    }
  };

  const handleSelected = (value, key) => {
    const params = {
      ...Object.fromEntries(searchParams.entries()),
      levelViolation: searchParams.getAll('levelViolation'),
    };
    if (key == 'part') {
      setSearchParams({ ...params, part: value });
    } else if (key == 'factory') {
      setSearchParams({ ...params, factory: value });
    }
  };

  const columns = [
    {
      title: translate('icon'),
      dataIndex: 'icon',
      key: 'hide',
      width: 50,
      render: (_, record) => {
        const icon = iconSoftware.find((x) =>
          record.name.includes(x.appName.toLocaleLowerCase())
        )?.icon;
        if (icon) {
          return <Image preview={false} width={50} src={icon} />;
        } else {
          return <Image preview={false} width={50} src={defaultIcon} />;
        }
      },
    },
    {
      title: translate('name'),
      sorter: (a, b) => {
        const nameA = a.name || '';
        const nameB = b.name || '';
        return nameA.localeCompare(nameB);
      },
      dataIndex: 'name',
    },
    {
      title: translate('publisher'),
      dataIndex: 'publisher',
    },
    {
      title: translate('raw_name'),
      dataIndex: 'rawName',
      key: 'rawName',
    },
    {
      title: translate('version'),
      dataIndex: 'version',
      key: 'version',
    },
    {
      title: translate('count'),
      dataIndex: 'count',
      key: 'count',
    },
    {
      title: translate('devices'),
      dataIndex: 'devices',
      hidden: true,
    },
    {
      title: translate('level_of_violation'),
      dataIndex: 'softwareCheck',
      key: 'hide',
      filters: [
        { text: translate('low_rick'), value: 'low_rick' },
        { text: translate('medium_rick'), value: 'medium_rick' },
        { text: translate('high_rick'), value: 'high_rick' },
        { text: translate('critical'), value: 'critical' },
        { text: translate('undefined_rick'), value: 'undefined_rick' },
      ],
      filteredValue: searchParams.getAll('levelViolation').length
        ? searchParams.getAll('levelViolation')
        : null,
      onFilter: (value, record) => {
        return record.softwareCheck?.levelViolation === value;
      },
      render: (record) => {
        return (
          <>
            <Tag key={record.softwareCheckId} color={mapColorLevel(record.levelViolation)}>
              {mapTitleLevel(record.levelViolation)}
            </Tag>
          </>
        );
      },
    },
    {
      title: translate('level_of_violation'),
      dataIndex: 'softwareCheck',
      hidden: true,
      render: (record) => {
        return <>{mapTitleLevel(record?.levelViolation)}</>;
      },
    },
    {
      title: translate('note'),
      dataIndex: 'note',
      hidden: true,
      render: () => {
        return '';
      },
    },
  ];

  useEffect(() => {
    const params = Object.fromEntries(searchParams.entries());

    Object.keys(params).forEach((key) => {
      [null, undefined, '', 'null'].includes(params[key]) &&
        delete params[key];
    });

    console.log('params : ', params);

    form.setFieldsValue(params);
    setLoading(true);
    request.get({ entity: 'device/software-device', options: params }).then((res) => {
      const data = res.result.map((x, i) => {
        return {
          ...x,
          key: i,
        };
      });
      if (params.name) {
        let filter = data.filter((x) => x.name.includes(params.name));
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
        {translate('number_of_installations_on_device')} - {totalDevice}
      </Button>,
      <Button key={uniqueId()} icon={<WindowsOutlined />}>
        {translate('sort_ware')} - {totalSortWare}
      </Button>,
      <Button key={uniqueId()} onClick={handelExportExcel} icon={<FileExcelOutlined />}>
        {translate('export_excel')}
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
          {translate('export_excel_by_part')}
        </Button>
      );
    }
    return actions;
  };

  useEffect(() => {
    if (authCurrent.option.length > 0) {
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
      setSearchParams(option);
    }
  }, [authCurrent]);

  useEffect(() => {
    if (dataSource) {
      const totalCount = dataSource.reduce((sum, item) => sum + (item.count || 0), 0);
      setTotalDevice(totalCount);
      setTotalSortWare(dataSource.length);
    }
  }, [dataSource]);
  return (
    <>
      <Card title={translate('search')}>
        <Row gutter={[5, 5]}>
          <Form style={{ width: '100%' }} form={form} layout="inline" onFinish={onSubmit}>
            <Col className="gutter-row" span={8}>
              <Form.Item label={translate('app_name')} name="name">
                <Input placeholder={translate('app_name')} onChange={handleChange} />
              </Form.Item>
            </Col>
            <Col className="gutter-row" span={6}>
              <Form.Item label={translate('factory')} name="factory">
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
              <Form.Item label={translate('part')} name="part">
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
            <>
              <List
                size="small"
                dataSource={record.devices}
                renderItem={(item) => (
                  <List.Item>
                    <Link to={`/device/monitor/${item.deviceId}`}>
                      {item?.hostname} - {item?.ip4} : {item?.factory} - {item?.part} -
                      {item?.username}
                    </Link>
                  </List.Item>
                )}
              />
            </>
          ),
          rowExpandable: (record) => record.name !== 'Not Expandable',
        }}
        onChange={(pagination, filters) => {
          const filterAr = filters.hide;
          if(filterAr !== null){
            const params = Object.fromEntries(searchParams.entries());
            setSearchParams({
              ...params,
              levelViolation: filterAr,
            });
          }
          
        }}
      />
    </>
  );
}
