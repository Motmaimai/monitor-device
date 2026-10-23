import { useEffect, useState } from 'react';
import { Layout, Row, Col, Typography, Button, Card, Space, Tag, Divider } from 'antd';
import {
  DownloadOutlined,
  WindowsOutlined,
  InfoCircleOutlined,
  CheckCircleOutlined,
} from '@ant-design/icons';
import axios from 'axios';
import { BASE_URL } from '@/config/serverApiConfig';
import logoIcon from '@/style/images/logo.png';
import { Link } from 'react-router-dom';

// Hướng dẫn cài đặt được phục vụ như một file tĩnh (public/docs/setup.pdf),
// không import vào bundle — nhờ vậy build không phụ thuộc vào việc file có mặt
// hay không (file *.pdf đang bị .gitignore bỏ qua nên không nằm trong repo).
const SETUP_GUIDE_URL = `${import.meta.env.BASE_URL}docs/setup.pdf`;

const { Header, Content, Footer } = Layout;
const { Title, Paragraph, Text } = Typography;

const HomePage = () => {
  const [toolW10, setToolW10] = useState(null);
  const [toolW7, setToolW7] = useState(null);

  const getLastVersion = () => {
    axios
      .get(BASE_URL + 'api-public/tool-version/last-version?windows=windows10')
      .then(({ data }) => {
        setToolW10(data.result);
      });
    axios
      .get(BASE_URL + 'api-public/tool-version/last-version?windows=windows7')
      .then(({ data }) => {
        setToolW7(data.result);
      });
  };

  useEffect(() => {
    getLastVersion();
  }, []);

  const handleDownloadWin10 = () => {
    // TODO: Thay đường dẫn này bằng link thực tế file cài đặt của bạn
    window.location.href = BASE_URL + toolW10?.file;
  };
  const handleDownloadWin7 = () => {
    // TODO: Thay đường dẫn này bằng link thực tế file cài đặt của bạn
    window.location.href = BASE_URL + toolW7?.file;
  };
  const handleDownloadGuide = () => {
    // Mở hướng dẫn cài đặt (đặt file tại frontend/public/docs/setup.pdf).
    window.open(SETUP_GUIDE_URL, '_blank');
  };

  return (
    <Layout style={{ minHeight: '100vh', background: '#0f172a' }}>
      {/* HEADER */}
      <Header
        style={{
          background: 'transparent',
          borderBottom: '1px solid rgba(148, 163, 184, 0.3)',
          paddingInline: 32,
        }}
      >
        <Row align="middle" justify="space-between">
          <Col>
            <Space size="small" style={{ display: 'flex' }}>
              <img src={logoIcon} alt="Logo" style={{ width: 32, height: 32 }} />
              <Text strong style={{ fontSize: 18 }}>
                IT TEAM TRACKING TOOL
              </Text>
            </Space>
          </Col>
          <Col>
            <Space>
              <Tag color="processing" style={{ borderRadius: 999 }}>
                Windows 10 / 11
              </Tag>
              <Button type="text">
                <Link to={'/login'}>Đăng nhập</Link>
              </Button>
              <Button type="primary" icon={<DownloadOutlined />} onClick={handleDownloadWin7}>
                Tải ngay Windows 7
              </Button>
              <Button type="primary" icon={<DownloadOutlined />} onClick={handleDownloadWin10}>
                Tải ngay Windows 10
              </Button>
            </Space>
          </Col>
        </Row>
      </Header>

      {/* CONTENT */}
      <Content style={{ padding: '40px 24px 80px 24px' }}>
        <Row gutter={[32, 32]} align="middle" justify="center">
          {/* HERO LEFT */}
          <Col xs={24} md={12}>
            <Space direction="vertical" size="large" style={{ width: '100%' }}>
              <Space direction="vertical" size={12}>
                <Tag color="blue" style={{ borderRadius: 999 }}>
                  Phiên bản mới • {toolW10?.version}
                </Tag>
                <Title level={1} style={{ marginBottom: 0 }}>
                  Ứng dụng quản lý & theo dõi thiết bị cho IT Team
                </Title>
                <Paragraph style={{ fontSize: 16 }}>
                  Thu thập thông tin phần cứng, phần mềm, kiểm soát thay đổi trên toàn bộ hệ thống
                  máy tính trong công ty. Tối ưu cho đội ngũ IT nội bộ, cài đặt nhanh chóng, giao
                  diện trực quan.
                </Paragraph>
              </Space>

              <Space direction="vertical" size={16}>
                <Space wrap>
                  <Button
                    type="primary"
                    size="large"
                    icon={<WindowsOutlined />}
                    onClick={handleDownloadWin7}
                  >
                    Windows 7 64/32-bit
                  </Button>
                  <Button
                    type="primary"
                    size="large"
                    icon={<WindowsOutlined />}
                    onClick={handleDownloadWin10}
                  >
                    Windows 10/11 64/32-bit
                  </Button>
                  <Button
                    size="large"
                    type="default"
                    icon={<InfoCircleOutlined />}
                    onClick={handleDownloadGuide}
                  >
                    Hướng dẫn cài đặt
                  </Button>
                </Space>
                <Text style={{ fontSize: 12 }}>
                  * Nếu bạn không chắc dùng 32-bit hay 64-bit, hãy tải bản 64-bit trước. Dung lượng
                  ~50–150MB, cài đặt trong vài phút.
                </Text>
              </Space>

              <Row gutter={[16, 16]}>
                <Col xs={24} md={12}>
                  <Space align="start">
                    <CheckCircleOutlined style={{ color: '#22c55e', marginTop: 4 }} />
                    <div>
                      <Text strong>Giám sát thay đổi</Text>
                      <Paragraph style={{ marginBottom: 0, fontSize: 13 }}>
                        Tự động phát hiện thay đổi phần cứng, phần mềm theo từng thiết bị.
                      </Paragraph>
                    </div>
                  </Space>
                </Col>
                <Col xs={24} md={12}>
                  <Space align="start">
                    <CheckCircleOutlined style={{ color: '#22c55e', marginTop: 4 }} />
                    <div>
                      <Text strong>Đồng bộ thời gian thực</Text>
                      <Paragraph style={{ marginBottom: 0, fontSize: 13 }}>
                        Truy vấn nhanh từ dashboard trung tâm, hỗ trợ lọc theo factory/part.
                      </Paragraph>
                    </div>
                  </Space>
                </Col>
              </Row>
            </Space>
          </Col>

          {/* HERO RIGHT – MOCKUP CARD */}
          <Col xs={24} md={12}>
            <Card
              style={{
                background: 'radial-gradient(circle at top, #1d4ed8 0, #020617 60%)',
                borderRadius: 24,
                border: '1px solid rgba(148, 163, 184, 0.5)',
                boxShadow: '0 24px 80px rgba(15, 23, 42, 0.9)',
              }}
              bodyStyle={{ padding: 24 }}
            >
              <Space direction="vertical" style={{ width: '100%' }} size="middle">
                <Row justify="space-between" align="middle">
                  <Col>
                    <Text style={{ color: '#cbd5f5' }}>Dashboard Demo</Text>
                    <Title
                      level={4}
                      style={{ color: '#f9fafb', margin: '4px 0 0 0', fontSize: 20 }}
                    >
                      Tổng quan hệ thống
                    </Title>
                  </Col>
                  <Col>
                    <Tag color="success" style={{ borderRadius: 999 }}>
                      Online 128 devices
                    </Tag>
                  </Col>
                </Row>

                <Divider style={{ borderColor: 'rgba(148,163,184,0.4)' }} />

                <Row gutter={[16, 16]}>
                  <Col span={8}>
                    <Card
                      size="small"
                      style={{
                        background: 'rgba(15, 23, 42, 0.7)',
                        borderRadius: 16,
                        border: '1px solid rgba(148,163,184,0.5)',
                      }}
                    >
                      <Text style={{ color: '#9ca3af', fontSize: 12 }}>Thiết bị hoạt động</Text>
                      <Title level={3} style={{ color: '#e5e7eb', margin: '4px 0' }}>
                        112
                      </Title>
                      <Text style={{ color: '#22c55e', fontSize: 12 }}>+5 hôm nay</Text>
                    </Card>
                  </Col>
                  <Col span={8}>
                    <Card
                      size="small"
                      style={{
                        background: 'rgba(15, 23, 42, 0.7)',
                        borderRadius: 16,
                        border: '1px solid rgba(148,163,184,0.5)',
                      }}
                    >
                      <Text style={{ color: '#9ca3af', fontSize: 12 }}>Cảnh báo mới</Text>
                      <Title level={3} style={{ color: '#e5e7eb', margin: '4px 0' }}>
                        9
                      </Title>
                      <Text style={{ color: '#f97316', fontSize: 12 }}>Cần kiểm tra</Text>
                    </Card>
                  </Col>
                  <Col span={8}>
                    <Card
                      size="small"
                      style={{
                        background: 'rgba(15, 23, 42, 0.7)',
                        borderRadius: 16,
                        border: '1px solid rgba(148,163,184,0.5)',
                      }}
                    >
                      <Text style={{ color: '#9ca3af', fontSize: 12 }}>Thay đổi software</Text>
                      <Title level={3} style={{ color: '#e5e7eb', margin: '4px 0' }}>
                        37
                      </Title>
                      <Text style={{ color: '#38bdf8', fontSize: 12 }}>10 ngày gần nhất</Text>
                    </Card>
                  </Col>
                </Row>

                <Divider style={{ borderColor: 'rgba(148,163,184,0.4)' }} />

                <Paragraph style={{ color: '#9ca3af', fontSize: 12, marginBottom: 0 }}>
                  *Ảnh chỉ là minh hoạ giao diện dashboard khi kết nối dữ liệu thực tế từ các máy
                  client trong hệ thống của bạn.
                </Paragraph>
              </Space>
            </Card>
          </Col>
        </Row>

        {/* SYSTEM REQUIREMENTS + INSTALL STEPS */}
        <Row gutter={[32, 32]} style={{ marginTop: 64, maxWidth: 1100, marginInline: 'auto' }}>
          <Col xs={24} md={12}>
            <Card
              title="Yêu cầu hệ thống"
              style={{
                borderRadius: 20,
                background: '#020617',
                border: '1px solid rgba(148,163,184,0.4)',
              }}
              headStyle={{ background: '#020617', color: '#e5e7eb', borderBottom: 'none' }}
            >
              <Space direction="vertical" size={8}>
                <Text style={{ color: '#e5e7eb' }}>
                  <b>Hệ điều hành:</b> Windows 10 / 11 (khuyến nghị 64-bit)
                </Text>
                <Text style={{ color: '#e5e7eb' }}>
                  <b>CPU:</b> Intel/AMD 2 nhân trở lên
                </Text>
                <Text style={{ color: '#e5e7eb' }}>
                  <b>RAM:</b> tối thiểu 4GB (khuyến nghị 8GB)
                </Text>
                <Text style={{ color: '#e5e7eb' }}>
                  <b>Ổ cứng trống:</b> ≥ 500MB
                </Text>
                <Text style={{ color: '#e5e7eb' }}>
                  <b>Kết nối mạng:</b> yêu cầu Internet/LAN để đồng bộ với server
                </Text>
              </Space>
            </Card>
          </Col>

          <Col xs={24} md={12}>
            <Card
              title="Các bước cài đặt"
              style={{
                borderRadius: 20,
                background: '#020617',
                border: '1px solid rgba(148,163,184,0.4)',
              }}
              headStyle={{ background: '#020617', color: '#e5e7eb', borderBottom: 'none' }}
            >
              <ol style={{ paddingLeft: 18, color: '#e5e7eb' }}>
                <li style={{ marginBottom: 8 }}>
                  Nhấn nút <b>“Tải cho Windows 10/11 64-bit”</b> hoặc chọn bản phù hợp.
                </li>
                <li style={{ marginBottom: 8 }}>
                  Mở file <code>.exe</code> vừa tải về, chọn <b>Run / Chạy</b>.
                </li>
                <li style={{ marginBottom: 8 }}>
                  Làm theo hướng dẫn trên màn hình để hoàn tất cài đặt.
                </li>
                <li style={{ marginBottom: 8 }}>
                  Sau khi cài xong, mở ứng dụng và cấu hình server / token (nếu có).
                </li>
                <li>
                  Kiểm tra trên dashboard trung tâm xem thiết bị đã được đồng bộ dữ liệu chưa.
                </li>
              </ol>
              <Button
                type="link"
                style={{ paddingLeft: 0, color: '#38bdf8' }}
                onClick={handleDownloadGuide}
              >
                Xem hướng dẫn chi tiết (PDF)
              </Button>
            </Card>
          </Col>
        </Row>
      </Content>

      {/* FOOTER */}
      <Footer
        style={{
          textAlign: 'center',
          background: '#020617',
          borderTop: '1px solid rgba(148,163,184,0.3)',
          color: '#e5e7eb',
        }}
      >
        <Space direction="vertical" size={4}>
          <Text
            style={{
              color: '#e5e7eb',
            }}
          >
            © {new Date().getFullYear()} IT Team Tracking Tool. All rights reserved.
          </Text>
          <Text style={{ fontSize: 12, color: '#e5e7eb' }}>
            Cần hỗ trợ cài đặt? Liên hệ IT nội bộ hoặc gửi email tới{' '}
            <a href="mailto:support@yourcompany.com">support@itteam.com</a>
          </Text>
        </Space>
      </Footer>
    </Layout>
  );
};

export default HomePage;
