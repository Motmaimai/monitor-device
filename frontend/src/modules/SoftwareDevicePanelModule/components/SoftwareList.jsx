import React, { useEffect, useState } from 'react';
import { Button, Card, Col, Form, Image, Input, List, Row, Space, Tag } from 'antd';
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
import iconSoftware from '@/utils/iconSoftware';
import defaultIcon from '@/style/images/softwareIcons/default.png';
import { ProTable } from '@ant-design/pro-components';
import AutoCompleteAsync from '@/components/AutoCompleteAsync';
import { useSelector } from 'react-redux';
import { selectAuth } from '@/redux/auth/selectors';
import { Excel } from 'antd-table-saveas-excel';

export default function SoftwareList() {
  const { current: authCurrent } = useSelector(selectAuth);
  const translate = useLanguage();
  const [dataSource, setDataSource] = useState();
  const [totalSortWare, setTotalSortWare] = useState(0);
  const [totalDevice, setTotalDevice] = useState(0);
  const [options, setOptions] = useState({});
  const [loading, setLoading] = useState(true);
  const [form] = Form.useForm();
  const [disableFactory, setDisableFactory] = useState(false);
  const [disablePart, setDisablePart] = useState(false);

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

  const cleanExcelText = (value) => {
    if (value === null || value === undefined) return '';

    return (
      value
        .toString()
        // eslint-disable-next-line no-control-regex
        .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
        .replace(/\r\n/g, '\n')
        .replace(/\r/g, '\n')
    );
  };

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
      default:
        return '';
    }
  };

  const transferData = (data) => {
    const MAX_DEVICES_PER_ROW = 50;

    return data.flatMap((x) => {
      // 🔥 sanitize toàn bộ row trước
      const safeX = Object.fromEntries(
        Object.entries(x).map(([key, value]) => [
          key,
          typeof value === 'string' ? cleanExcelText(value) : value,
        ])
      );

      if (!Array.isArray(x.devices) || x.devices.length === 0) {
        return [
          {
            ...safeX,
            devices: '',
            count: 0,
          },
        ];
      }

      const chunks = [];
      for (let i = 0; i < x.devices.length; i += MAX_DEVICES_PER_ROW) {
        chunks.push(x.devices.slice(i, i + MAX_DEVICES_PER_ROW));
      }

      return chunks.map((chunk, index) => {
        const devicesText = cleanExcelText(chunk.map((d) => `${d.hostname} - ${d.ip4}`).join('\n'));

        return {
          ...safeX,
          ...(index > 0
            ? {
                name: '',
                version: '',
              }
            : {}),
          devices: devicesText,
          count: chunk.length, // count theo block
        };
      });
    });
  };

  const handelExportExcel = () => {
    let col = columns.filter((element) => element.key !== 'hide' && element.key !== 'action');

    const excel = new Excel();
    const data = transferData(dataSource);

    excel
      .addSheet('software')
      .addColumns(col)
      .addDataSource(data, {
        str2Percent: true,
      })
      .saveAs('software.xlsx');
  };

  const handelExportExcelByPart = async () => {
    let col = columns.filter((element) => element.key !== 'hide' && element.key !== 'action');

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
                const dataExcel = res.result.map((x, i) => {
                  return {
                    ...x,
                    key: i,
                  };
                });
                if (dataExcel.length > 0) {
                  const data = transferData(dataExcel);
                  const excel = new Excel();
                  excel
                    .addSheet('software')
                    .addColumns(col)
                    .addDataSource(data, {
                      str2Percent: true,
                    })
                    .saveAs(`software_${factory.name}_${part.name}.xlsx`);
                }
              });
          }
        }
      }
    }
  };

  const onSubmit = (fieldsValue) => {
    if (fieldsValue?.factory || fieldsValue?.part) {
      setOptions(fieldsValue);
    }
  };

  const handleChange = (e) => {
    if (e.target.value) {
      setOptions({ ...options, name: e.target.value });
    }
  };

  const handleSelected = (value, key) => {
    if (key == 'part') {
      setOptions({ ...options, part: value });
    } else if (key == 'factory') {
      setOptions({ ...options, factory: value });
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
              {element + '\n'}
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
    {
      title: translate('software_check'),
      dataIndex: 'softwareCheck',
      key: 'hide',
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
      title: translate('software_check'),
      dataIndex: 'softwareCheck',
      hidden: true,
      render: (record) => {
        return <>{mapTitleLevel(record?.levelViolation)}</>;
      },
    },
  ];

  useEffect(() => {
    if (options?.factory || options?.part) {
      setLoading(true);
      request.get({ entity: 'device/software-device', options: options }).then((res) => {
        const data = res.result.map((x, i) => {
          return {
            ...x,
            key: i,
          };
        });
        if (options.name) {
          let filter = data.filter((x) => x.name.includes(options.name));
          setDataSource(filter);
        } else {
          setDataSource(data);
        }
        setLoading(false);
      });
    }
  }, [options]);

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
      setOptions(option);
    } else {
      getData();
    }
  }, [authCurrent]);

  useEffect(() => {
    if (dataSource) {
      console.log('dataSource : ', dataSource);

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
                      setOptions({});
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
                    <Link to={`/device/read/${item.deviceId}`}>
                      {item?.hostname} - {item?.ip4} : {item?.factory} - {item?.part}
                    </Link>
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
