import React, { useEffect, useState } from 'react';
import { Button, Card, Col, Form, Image, Input, List, Row, Space } from 'antd';
import { request } from '@/request';
import useLanguage from '@/locale/useLanguage';
import { generate as uniqueId } from 'shortid';
import {
  ClearOutlined,
  DownloadOutlined,
  FileExcelOutlined,
  SearchOutlined,
  WindowsOutlined,
} from '@ant-design/icons';
import { Link } from 'react-router-dom';
import iconSoftware from '@/utils/iconSoftware';
import defaultIcon from '@/style/images/softwareIcons/default.png';
import { ProTable } from '@ant-design/pro-components';
import { Excel } from 'antd-table-saveas-excel';
import AutoCompleteAsync from '@/components/AutoCompleteAsync';

export default function SoftwareList() {
  const translate = useLanguage();
  const [dataSource, setDataSource] = useState();
  const [totalSortWare, setTotalSortWare] = useState(0);
  const [totalDevice, setTotalDevice] = useState(0);
  const [options, setOptions] = useState({});
  const [loading, setLoading] = useState(true);
  const [form] = Form.useForm();

  useEffect(() => {
    getData();
  }, []);

  const getData = () => {
    request.get({ entity: 'device/software-device' }).then((res) => {
      const data = res.result.map((x, i) => {
        return {
          ...x,
          key: i,
        };
      });
      setDataSource(data);
      setLoading(false);
    });
  };

  const handelExportExcel = () => {
    let col = columns.filter(function (element) {
      return element.key != 'hide' && element.key != 'action';
    });
    const excel = new Excel();
    const data = dataSource.map((x) => {
      let ip = '';
      x.devices.forEach((element) => {
        ip += element.hostname + '\n';
      });
      return {
        ...x,
        devices: ip,
      };
    });
    excel
      .addSheet(`${'software'}`)
      .addColumns(col)
      .addDataSource(data, {
        str2Percent: true,
      })
      .saveAs(`software.xlsx`);
  };
  const onSubmit = (fieldsValue) => {
    if (fieldsValue?.factory || fieldsValue?.part) {
      setOptions(fieldsValue);
    } else {
      getData();
    }
    if (fieldsValue.name) {
      let data = dataSource.filter((x) => x.name.includes(fieldsValue.name));
      setDataSource(data);
    }
  };

  const handleChange = (e) => {
    if (e.target.value) {
      let data = dataSource.filter((x) => x.name.includes(e.target.value));
      setDataSource(data);
    } else {
      getData();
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
      dataIndex: 'name',
    },
    {
      title: translate('publisher'),
      dataIndex: 'publisher',
    },
    {
      title: translate('samples'),
      dataIndex: 'samples',
      key: 'samples',
      render: (record) => {
        let html = [];
        record.forEach((element) => {
          html.push(
            <p key={`${uniqueId()}`} style={{ margin: '0px' }}>
              {element}
            </p>
          );
        });
        return <>{html}</>;
      },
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
  ];

  useEffect(() => {
    if (options?.factory || options?.part) {
      request.get({ entity: 'device/software-device', options: options }).then((res) => {
        const data = res.result.map((x, i) => {
          return {
            ...x,
            key: i,
          };
        });
        setDataSource(data);
        setLoading(false);
      });
    }
  }, [options]);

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
                  entity={'factory'}
                  displayLabels={['name']}
                  searchFields={'name'}
                />
              </Form.Item>
            </Col>
            <Col className="gutter-row" span={6}>
              <Form.Item label={translate('part')} name="part">
                <AutoCompleteAsync entity={'part'} displayLabels={['name']} searchFields={'name'} />
              </Form.Item>
            </Col>
            <Col className="gutter-row" span={4}>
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
        toolBarRender={() => [
          // eslint-disable-next-line react/jsx-key
          <Button icon={<DownloadOutlined />}>
            {translate('number_of_installations_on_device')} - {totalDevice}
          </Button>,
          // eslint-disable-next-line react/jsx-key
          <Button icon={<WindowsOutlined />}>
            {translate('sort_ware')} - {totalSortWare}
          </Button>,
          // eslint-disable-next-line react/jsx-key
          <Button onClick={handelExportExcel}>
            <FileExcelOutlined />
            {translate('export_excel')}
          </Button>,
        ]}
        expandable={{
          expandedRowRender: (record) => (
            <>
              <List
                size="small"
                dataSource={record.devices}
                renderItem={(item) => (
                  <List.Item>
                    <Link to={`/device/read/${item.deviceId}`}>{item.hostname}</Link>
                  </List.Item>
                )}
              />
            </>
          ),
          rowExpandable: (record) => record.name !== 'Not Expandable',
        }}
      />
    </>
  );
}
