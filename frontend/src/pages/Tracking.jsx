import { Button, Card, Col, Form, Input, Layout, Row, Select, Table, Typography } from 'antd';
import {
  MonitorOutlined,
  DownloadOutlined,
  ReloadOutlined,
  SearchOutlined,
  LaptopOutlined,
  GlobalOutlined,
} from '@ant-design/icons';
import { useEffect, useState } from 'react';
import axios from 'axios';
import { BASE_URL } from '@/config/serverApiConfig';
import { formatDatetime, formatGB } from '@/utils/helpers';
import useLanguage from '@/locale/useLanguage';
import { request } from '@/request';
import { useSelector } from 'react-redux';
import { selectAuth } from '@/redux/auth/selectors';

const { Content } = Layout;
const { Title, Paragraph } = Typography;

export default function TrackingPage() {
  const { current } = useSelector(selectAuth);
  const [form] = Form.useForm();
  const translate = useLanguage();
  const [tool, setTool] = useState(null);
  const [dataSource, setDataSource] = useState([]);
  const [factory, setFactory] = useState([]);
  const [part, setPart] = useState([]);
  const [options, setOptions] = useState();
  const [pagination, setPagination] = useState();

  const getDevice = (options = {}) => {
    request.get({ entity: 'device/list', options: options }).then((result) => {
      setDataSource(result.result);
      setPagination(result.pagination);
    });
  };

  const handleDownloadWin64 = () => {
    // TODO: Thay đường dẫn này bằng link thực tế file cài đặt của bạn
    window.location.href = BASE_URL + tool?.file;
  };

  const getPart = () => {
    request.get({ entity: 'part/listAll' }).then((result) => {
      setPart(result.result);
    });
  };

  const getFactory = () => {
    request.get({ entity: 'factory/listAll' }).then((result) => {
      setFactory(result.result);
    });
  };

  const getLastVersion = () => {
    axios.get(BASE_URL + 'api-public/tool-version/last-version').then(({ data }) => {
      setTool(data.result);
    });
  };

  const handlerSearch = (value) => {
    for (const key in value) {
      if (value[key] === undefined || value[key] === null) {
        delete value[key];
        delete options[key];
      }
    }

    setOptions({ ...options, ...value });
  };

  const handelDataTableLoad = (pagination) => {
    const option = { ...options, page: pagination.current || 1, items: pagination.pageSize || 10 };
    setOptions(option);
  };

  useEffect(() => {
    getDevice(options);
  }, [options]);

  useEffect(() => {
    if (current.option) {
      let option = {};
      current.option.forEach((element) => {
        form.setFieldValue(element.key, element.value);
        if (element.key === 'part') option.part = element.value;
        if (element.key === 'factory') option.factory = element.value;
      });
      setOptions(option);
    }
  }, [current]);

  useEffect(() => {
    getPart();
    getFactory();
    getLastVersion();
  }, []);

  const columns = [
    {
      title: translate('information'),
      children: [
        {
          title: translate('username'),
          dataIndex: ['info', 'username'],
        },
        {
          title: translate('factory'),
          dataIndex: ['info', 'factory', 'name'],
        },
        {
          title: translate('part'),
          dataIndex: ['info', 'part', 'name'],
        },
        {
          title: translate('version'),
          dataIndex: ['info', 'version'],
        },
      ],
    },
    {
      title: translate('hardware'),
      children: [
        {
          title: translate('type'),
          dataIndex: ['chassis', 'type'],
        },
        {
          title: translate('hostname'),
          dataIndex: ['osInfo', 'hostname'],
        },
        {
          title: translate('ip4'),
          dataIndex: 'networkInterfaces',
          render: (data) => {
            // eslint-disable-next-line no-unused-vars
            if (data && data.length > 0) {
              const network = data.find((x) => {
                return x.default;
              });
              return network?.ip4;
            } else {
              return null;
            }
          },
        },
        {
          title: translate('mac'),
          dataIndex: 'networkInterfaces',
          render: (data) => {
            // eslint-disable-next-line no-unused-vars
            if (data && data.length > 0) {
              const network = data.find((x) => {
                return x.default;
              });
              return network?.mac?.toUpperCase();
            } else {
              return null;
            }
          },
        },
        {
          title: translate('cpu'),
          dataIndex: ['cpu', 'brand'],
        },
        {
          title: translate('interface'),
          dataIndex: 'networkInterfaceDefault',
        },
      ],
    },
    {
      title: translate('windows'),
      align: 'center',
      dataIndex: ['osInfo', 'distro'],
    },
    {
      title: translate('created'),
      dataIndex: 'created',
      render: (text) => {
        return formatDatetime(text);
      },
    },
    {
      title: translate('updated'),
      dataIndex: 'updated',
      render: (text) => {
        return formatDatetime(text);
      },
    },
  ];

  return (
    <Layout style={{ background: '#0d1117', minHeight: '100vh' }}>
      {/* ---------------- HERO INTRO SECTION ---------------- */}
      {/* <section
        style={{
          padding: '80px 0',
          background: '#0d1117',
        }}
      >
        <Content style={{ maxWidth: 1200, margin: '0 auto', padding: '0 20px' }}>
          <Row gutter={40} align="middle">
            <Col xs={24} md={12}>
              <Title
                level={2}
                style={{
                  color: 'white',
                  fontWeight: 700,
                  marginBottom: 20,
                }}
              >
                Giải pháp giám sát thiết bị toàn diện dành cho doanh nghiệp
              </Title>

              <Paragraph style={{ color: '#c9d1d9', fontSize: 16 }}>
                Ứng dụng giúp bạn kiểm soát toàn bộ thiết bị trong hệ thống: theo dõi Online/Offline
                real-time, cảnh báo phần mềm vi phạm, cảnh báo thay đổi phần cứng, xuất báo cáo
                nhanh chóng.
              </Paragraph>

              <Button
                type="primary"
                size="large"
                icon={<DownloadOutlined />}
                style={{
                  background: '#F97316',
                  borderRadius: 8,
                  marginTop: 15,
                }}
                onClick={handleDownloadWin64}
              >
                Tải xuống ứng dụng Windows 64bit
              </Button>
            </Col>

            <Col xs={24} md={12}>
              <MonitorOutlined
                style={{
                  fontSize: 160,
                  color: '#F97316',
                  display: 'block',
                  margin: '0 auto',
                }}
              />
            </Col>
          </Row>
        </Content>
      </section> */}

      {/* ---------------- DEVICE TABLE SECTION ---------------- */}
      <section
        style={{
          background: '#161b22',
          padding: '60px 0',
        }}
      >
        <Content style={{ maxWidth: 1300, margin: '0 auto', padding: '0 20px' }}>
          <Title level={3} style={{ color: '#fff', marginBottom: 30 }}>
            Danh sách thiết bị đã được cài đặt
          </Title>
          <Card
            style={{
              marginBottom: 25,
              borderRadius: 12,
              border: '1px solid #e5e7eb',
              boxShadow: '0 4px 18px rgba(0,0,0,0.05)',
            }}
          >
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                marginBottom: 22,
              }}
            >
              <SearchOutlined style={{ fontSize: 22, marginRight: 10 }} />
              <Title level={4} style={{ margin: 0 }}>
                Search Filter
              </Title>
            </div>

            {/* Input Fields */}
            <Form name="basic" onFinish={handlerSearch} form={form}>
              <Row gutter={[20, 20]}>
                <Col xs={24} md={6}>
                  <Form.Item name="ip4">
                    <Input
                      allowClear
                      prefix={<GlobalOutlined style={{ color: '#9ca3af' }} />}
                      placeholder="IP Address"
                      size="large"
                      style={{ borderRadius: 8 }}
                    />
                  </Form.Item>
                </Col>

                <Col xs={24} md={6}>
                  <Form.Item name="mac">
                    <Input
                      allowClear
                      prefix={<LaptopOutlined style={{ color: '#9ca3af' }} />}
                      placeholder="Mac Address"
                      size="large"
                      style={{ borderRadius: 8 }}
                    />
                  </Form.Item>
                </Col>

                <Col xs={24} md={6}>
                  <Form.Item name="factory">
                    <Select
                      disabled
                      allowClear
                      size="large"
                      style={{ width: '100%' }}
                      placeholder="Factory"
                      options={factory.map((x) => {
                        return { label: x.name, value: x._id };
                      })}
                    />
                  </Form.Item>
                </Col>

                <Col xs={24} md={6}>
                  <Form.Item name="part">
                    <Select
                      disabled
                      allowClear
                      size="large"
                      style={{ width: '100%' }}
                      placeholder="Part"
                      options={part.map((x) => {
                        return { label: x.name, value: x._id };
                      })}
                    />
                  </Form.Item>
                </Col>
              </Row>

              {/* Switch row */}
              <Row gutter={20} style={{ marginTop: 25 }}>
                <Col xs={24} md={6}></Col>

                <Col xs={24} md={8}></Col>

                <Col xs={24} md={10} style={{ textAlign: 'right' }}>
                  <Button
                    size="large"
                    icon={<ReloadOutlined />}
                    style={{
                      marginRight: 10,
                      borderRadius: 8,
                    }}
                    onClick={() => {
                      form.resetFields(['ip4', 'mac']);
                    }}
                  >
                    Clear
                  </Button>

                  <Button
                    htmlType="submit"
                    type="primary"
                    size="large"
                    icon={<SearchOutlined />}
                    style={{
                      borderRadius: 8,
                    }}
                  >
                    Search
                  </Button>
                </Col>
              </Row>
            </Form>
          </Card>
          <Card
            style={{
              background: '#1f2937',
              border: '1px solid #30363d',
              borderRadius: 10,
            }}
          >
            <Table
              size="small"
              columns={columns}
              dataSource={dataSource}
              scroll={{ x: 1800 }}
              pagination={{
                pageSize: pagination?.pageSize,
                total: pagination?.count,
                page: pagination?.current,
              }}
              style={{ color: '#fff' }}
              onChange={handelDataTableLoad}
            />
          </Card>
        </Content>
      </section>
    </Layout>
  );
}
