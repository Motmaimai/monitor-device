import { useEffect, useState } from 'react';
import { Button, Col, Form, List, Row, Space, Tag } from 'antd';
import { request } from '@/request';
import useLanguage from '@/locale/useLanguage';
import {
  ClearOutlined,
  DownloadOutlined,
  FileExcelOutlined,
  SearchOutlined,
  WindowsOutlined,
} from '@ant-design/icons';
import { Link } from 'react-router-dom';
import { ProTable } from '@ant-design/pro-components';
import { Excel } from 'antd-table-saveas-excel';
import AutoCompleteAsync from '@/components/AutoCompleteAsync';
import { useSelector } from 'react-redux';
import { selectAuth } from '@/redux/auth/selectors';

export default function WindowsList() {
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
    request.get({ entity: 'device/windows-device' }).then((res) => {
      const data = (res?.result || []).map((x, i) => {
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
        ip +=
          `${element.hostname} - ${element.ip4} : ${element.last5Key} - ${element.factory} - ${element.part}` +
          '\n';
      });
      return {
        ...x,
        devices: ip,
      };
    });
    excel
      .addSheet(`${'windows'}`)
      .addColumns(col)
      .addDataSource(data, {
        str2Percent: true,
      })
      .saveAs(`windows.xlsx`);
  };
  const onSubmit = (fieldsValue) => {
    if (fieldsValue?.factory || fieldsValue?.part) {
      setOptions(fieldsValue);
    }
  };

  const handleSelected = (value, key) => {
    if (key == 'part') {
      setOptions({ ...options, part: value });
    } else if (key == 'factory') {
      setOptions({ ...options, factory: value });
    } else {
      getData();
    }
  };

  const columns = [
    {
      title: translate('windowName'),
      dataIndex: 'windowName',
    },
    {
      title: translate('version'),
      dataIndex: 'version',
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
      setLoading(true);
      request.get({ entity: 'device/windows-device', options: options }).then((res) => {
        const data = (res?.result || []).map((x, i) => {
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

  useEffect(() => {
    if (dataSource) {
      const totalCount = dataSource.reduce((sum, item) => sum + (item.count || 0), 0);
      setTotalDevice(totalCount);
      setTotalSortWare(dataSource.length);
    }
  }, [dataSource]);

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

  return (
    <>
      <div className="md-panel md-section">
        <div className="md-filters">
        <Row gutter={[5, 5]}>
          <Form style={{ width: '100%' }} form={form} layout="inline" onFinish={onSubmit}>
            <Col className="gutter-row" xs={24} md={12} xl={10}>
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
            <Col className="gutter-row" xs={24} md={12} xl={10}>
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
            <Col className="gutter-row" xs={24} md={12} xl={4}>
              <div style={{ textAlign: 'right' }}>
                <Space size="small">
                  <Button
                    onClick={() => {
                      form.resetFields();
                      setOptions({});
                      getData();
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
        </div>
      </div>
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
            {translate('office')} - {totalSortWare}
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
                    <div style={{ display: 'flex', width: '100%', justifyContent: 'space-between' }}>
                      <Link to={`/device/monitor/${item.deviceId}`}>
                        {item.hostname} - {item.ip4} : {item.last5Key} - {item.factory} - {item.part}
                      </Link>
                      
                      {/* Logic hiển thị chuẩn đoán */}
                      {item.diagnostic?.isSuspicious ? (
                        <Tag color="volcano" title={item.diagnostic.reason}>
                          Suspicious
                        </Tag>
                      ) : (
                        <Tag color="green">Genuine</Tag>
                      )}
                    </div>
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
