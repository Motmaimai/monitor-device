import { useCallback, useEffect, useState } from 'react';
import {
  Alert,
  Button,
  Card,
  Checkbox,
  Col,
  Form,
  Input,
  InputNumber,
  Row,
  Select,
  Space,
  Spin,
  Switch,
  Table,
  Tabs,
  Tag,
  message,
} from 'antd';
import axios from 'axios';
import { API_BASE_URL } from '@/config/serverApiConfig';
import { useSettingsDraft } from '@/components/SettingsWorkspace/draft';

async function api(path, method = 'get', data) {
  const response = await axios({
    url: `${API_BASE_URL}alert-email/${path}`,
    method,
    data,
    withCredentials: true,
    headers: { token: window.localStorage.getItem('token') },
  });
  return response.data.result;
}
export default function EmailSettings() {
  const [form] = Form.useForm();
  const { setDirty } = useSettingsDraft();
  const [config, setConfig] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [deliveries, setDeliveries] = useState([]);
  const [preview, setPreview] = useState(null);
  const [recipient, setRecipient] = useState('');
  const fail = (e) => message.error(e.response?.data?.message || 'Không thể kết nối máy chủ');
  const load = useCallback(async () => {
    setError('');
    try {
      const result = await api('settings');
      setConfig(result);
      form.setFieldsValue(result);
      setDirty(false);
      const [history, sample] = await Promise.all([api('deliveries'), api('preview')]);
      setDeliveries(history);
      setPreview(sample);
    } catch (e) {
      setError(e.response?.data?.message || 'Không tải được cấu hình email');
    }
  }, [form, setDirty]);
  useEffect(() => {
    load();
    return () => setDirty(false);
  }, [load, setDirty]);
  const save = async (values) => {
    setBusy(true);
    try {
      await api('settings', 'patch', values);
      message.success('Đã lưu cấu hình email');
      await load();
    } catch (e) {
      fail(e);
    } finally {
      setBusy(false);
    }
  };
  if (error)
    return (
      <Alert
        type="error"
        showIcon
        message={error}
        action={<Button onClick={load}>Thử lại</Button>}
      />
    );
  if (!config) return <Spin />;
  const test = async () => {
    setBusy(true);
    try {
      await api('test', 'post', { recipient });
      message.success('SMTP đã nhận thư thử');
    } catch (e) {
      fail(e);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Space direction="vertical" size={20} style={{ width: '100%' }}>
      <div>
        <h2 style={{ marginTop: 0 }}>Thông báo qua email</h2>
        <p>
          Cảnh báo phần mềm trong blacklist SoftwareCheck, dùng cấu hình SMTP cùng quy ước với
          monitor-app.
        </p>
      </div>
      <Alert
        showIcon
        type="info"
        message="Chỉ gửi khi có phát hiện mới chưa được duyệt bản quyền"
        description="Khi bật lần đầu, hệ thống sẽ thông báo các vi phạm hiện có. Kiểm tra mỗi phút, không gửi lại chỉ vì thiết bị gửi snapshot. Vi phạm được gỡ rồi xuất hiện lại sẽ tạo cảnh báo mới."
      />
      <Form form={form} layout="vertical" onFinish={save} onValuesChange={() => setDirty(true)}>
        <Tabs
          items={[
            {
              key: 'smtp',
              label: 'Kết nối SMTP',
              children: (
                <Card size="small" title="Máy chủ gửi thư">
                  <Row gutter={20}>
                    <Col xs={24} md={16}>
                      <Form.Item name="smtp_host" label="SMTP host">
                        <Input placeholder="smtp.example.com" />
                      </Form.Item>
                    </Col>
                    <Col xs={24} md={8}>
                      <Form.Item name="smtp_port" label="Cổng">
                        <InputNumber min={1} max={65535} style={{ width: '100%' }} />
                      </Form.Item>
                    </Col>
                  </Row>
                  <Form.Item name="smtp_security" label="Bảo mật">
                    <Select
                      options={[
                        { value: 'starttls', label: 'STARTTLS (thường dùng cổng 587)' },
                        { value: 'tls', label: 'TLS (thường dùng cổng 465)' },
                        { value: 'auto', label: 'Tự động theo máy chủ' },
                      ]}
                    />
                  </Form.Item>
                  <Row gutter={20}>
                    <Col xs={24} md={12}>
                      <Form.Item name="smtp_user" label="Tài khoản / email người gửi">
                        <Input autoComplete="off" />
                      </Form.Item>
                    </Col>
                    <Col xs={24} md={12}>
                      <Form.Item
                        name="smtp_pass"
                        label="Mật khẩu SMTP / App password"
                        extra={
                          config.hasPassword
                            ? 'Đã lưu mật khẩu. Để trống để giữ nguyên.'
                            : 'Nhập mật khẩu ứng dụng của tài khoản SMTP.'
                        }
                      >
                        <Input.Password autoComplete="new-password" />
                      </Form.Item>
                    </Col>
                  </Row>
                  <Form.Item name="alert_email_brand" label="Tên hiển thị người gửi">
                    <Input maxLength={80} />
                  </Form.Item>
                  <Form.Item
                    name="alert_email_dashboard_url"
                    label="Địa chỉ hệ thống quản lý"
                    extra="Ví dụ https://tracking.company.com — dùng để mở thiết bị từ email."
                  >
                    <Input placeholder="https://tracking.company.com" />
                  </Form.Item>
                </Card>
              ),
            },
            {
              key: 'policy',
              label: 'Người nhận & chính sách',
              forceRender: true,
              children: (
                <Card size="small" title="Cảnh báo SoftwareCheck">
                  <Form.Item
                    name="alert_email_enabled"
                    label="Bật gửi tự động"
                    valuePropName="checked"
                  >
                    <Switch />
                  </Form.Item>
                  <Form.Item name={['alert_email_types', 'software']} valuePropName="checked">
                    <Checkbox>Thông báo phần mềm trong blacklist</Checkbox>
                  </Form.Item>
                  <Form.Item
                    name="recipient_emails"
                    label="Danh sách người nhận"
                    extra="Phân cách bằng dấu phẩy, chấm phẩy hoặc xuống dòng. Tối đa 100 email."
                  >
                    <Input.TextArea rows={4} placeholder="it@company.com; manager@company.com" />
                  </Form.Item>
                  <Form.Item name="alert_email_severities" label="Mức độ cần thông báo">
                    <Checkbox.Group
                      options={[
                        { value: 'CRITICAL', label: 'Critical / High' },
                        { value: 'WARNING', label: 'Medium / Low' },
                        { value: 'INFO', label: 'Khác / chưa phân loại' },
                      ]}
                    />
                  </Form.Item>
                </Card>
              ),
            },
            {
              key: 'preview',
              label: 'Mẫu email',
              children: preview && (
                <>
                  <p>Mẫu minh họa theo cấu hình đã lưu.</p>
                  <iframe
                    title="Mẫu email cảnh báo"
                    sandbox=""
                    srcDoc={`<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'">${preview.html}`}
                    style={{
                      width: '100%',
                      height: 650,
                      border: '1px solid #e2e8f0',
                      borderRadius: 8,
                    }}
                  />
                </>
              ),
            },
          ]}
        />
        <Space style={{ marginTop: 16 }}>
          <Button type="primary" htmlType="submit" loading={busy}>
            Lưu cấu hình
          </Button>
          <Button onClick={load} disabled={busy}>
            Hủy thay đổi
          </Button>
        </Space>
      </Form>
      <Card size="small" title="Kiểm tra kết nối">
        <p>
          Gửi email thật đến địa chỉ bên dưới, sử dụng cấu hình đã lưu. Có thể gửi thử khi cảnh báo
          tự động đang tắt.
        </p>
        <Space wrap>
          <Input
            aria-label="Email nhận thư thử"
            value={recipient}
            onChange={(e) => setRecipient(e.target.value)}
            placeholder="it@company.com"
            style={{ width: 280 }}
          />
          <Button onClick={test} loading={busy} disabled={!recipient}>
            Gửi thư thử
          </Button>
        </Space>
      </Card>
      <Card
        size="small"
        title="50 thông báo gần nhất"
        extra={<Button onClick={load}>Làm mới</Button>}
      >
        <Table
          rowKey="_id"
          dataSource={deliveries}
          size="small"
          scroll={{ x: 850 }}
          locale={{ emptyText: 'Chưa có thông báo' }}
          pagination={{ pageSize: 10 }}
          columns={[
            {
              title: 'Thời điểm',
              dataIndex: 'createdAt',
              render: (value) => new Date(value).toLocaleString('vi-VN'),
            },
            { title: 'Thiết bị', render: (_, row) => row.payload?.hostname || row.device },
            { title: 'Phát hiện', render: (_, row) => row.payload?.newCount },
            { title: 'Người nhận', dataIndex: 'recipients', render: (value) => value?.join(', ') },
            {
              title: 'Trạng thái',
              dataIndex: 'status',
              render: (value) => (
                <Tag
                  color={value === 'SENT' ? 'success' : value === 'FAILED' ? 'error' : 'default'}
                >
                  {value}
                </Tag>
              ),
            },
            { title: 'Số lần thử', dataIndex: 'attempts' },
            { title: 'Mã lỗi', dataIndex: 'errorCode' },
          ]}
        />
      </Card>
    </Space>
  );
}
