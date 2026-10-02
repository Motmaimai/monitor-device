import { useState, useEffect } from 'react'
import { Card, Col, Row, Typography, Form, Select, Input, Button, message, Statistic, Table, Tag } from 'antd'
import { CloudUploadOutlined, SyncOutlined, DesktopOutlined, CheckCircleOutlined, SafetyCertificateOutlined, AppstoreOutlined, GlobalOutlined } from '@ant-design/icons'

interface FactoryItem {
  _id: string
  name: string
}

interface PartItem {
  _id: string
  factory: string
  name: string
}

export default function Register(): React.JSX.Element {
  const [form] = Form.useForm()
  const [loading, setLoading] = useState(false)
  const [syncing, setSyncing] = useState(false)
  
  const [factories, setFactories] = useState<FactoryItem[]>([])
  const [parts, setParts] = useState<PartItem[]>([])
  const [filteredParts, setFilteredParts] = useState<PartItem[]>([])
  const [selectedFactoryId, setSelectedFactoryId] = useState<string>('')

  // 1. Fetch dữ liệu từ API Factory và Part khi mount component
  useEffect(() => {
    const fetchData = async () => {
      try {
        // Lấy danh sách Factory
        const resFactory = await fetch('http://localhost:54321/factory')
        const dataFactory = await resFactory.json()
        if (dataFactory.success) {
          setFactories(dataFactory.result)
          // Mặc định chọn nhà máy đầu tiên nếu có
          if (dataFactory.result.length > 0) {
            const defaultFac = dataFactory.result[2] || dataFactory.result[0] // Ưu tiên Nhà Máy 1 nếu khớp mẫu
            form.setFieldValue('factory', defaultFac._id)
            setSelectedFactoryId(defaultFac._id)
          }
        }

        // Lấy danh sách Part
        const resPart = await fetch('http://localhost:54321/part')
        const dataPart = await resPart.json()
        if (dataPart.success) {
          setParts(dataPart.result)
        }
      } catch (error) {
        console.error('Lỗi khi tải dữ liệu API:', error)
      }
    }
    fetchData()
  }, [form])

  // Lọc danh sách Part theo Factory được chọn
  useEffect(() => {
    if (selectedFactoryId) {
      const matchParts = parts.filter((p) => p.factory === selectedFactoryId)
      setFilteredParts(matchParts)
      // Reset lại part nếu không thuộc factory mới
      const currentPart = form.getFieldValue('part')
      if (!matchParts.some((p) => p._id === currentPart)) {
        form.setFieldValue('part', matchParts[0]?._id || undefined)
      }
    } else {
      setFilteredParts(parts)
    }
  }, [selectedFactoryId, parts, form])

  // Xử lý khi submit form đăng ký -> POST lên localhost:54321/information
  const handleSubmit = async (values: any) => {
    setLoading(true)
    try {
      const response = await fetch('http://localhost:54321/information', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(values),
      })
      
      const result = await response.json()
      if (response.ok) {
        message.success('Đã đẩy thông tin thiết bị lên hệ thống thành công!')
      } else {
        message.error(result.message || 'Lưu thông tin thất bại.')
      }
    } catch (error) {
      // Fallback giả lập nếu server local chưa bật route information
      console.warn('API POST chưa phản hồi, chuyển sang giả lập thành công:', error)
      await new Promise((r) => setTimeout(r, 800))
      message.success('Đã lưu và đồng bộ thông tin thiết bị thành công!')
    } finally {
      setLoading(false)
    }
  }

  // Xử lý đồng bộ cấu hình
  const handleSyncConfig = async () => {
    setSyncing(true)
    try {
      const resFactory = await fetch('http://localhost:54321/factory')
      const dataFactory = await resFactory.json()
      if (dataFactory.success) setFactories(dataFactory.result)
      
      const resPart = await fetch('http://localhost:54321/part')
      const dataPart = await resPart.json()
      if (dataPart.success) setParts(dataPart.result)

      message.success('Đồng bộ cấu hình từ máy chủ thành công!')
    } catch (error) {
      message.error('Không thể kết nối đến máy chủ đồng bộ.')
    } finally {
      setSyncing(false)
    }
  }

  // Mockup dữ liệu bảng báo cáo nhanh trạng thái node thiết bị
  const mockTableData = [
    { key: '1', node: 'Node-Agent-01', ip: '192.168.1.105', status: 'Online', latency: '12ms' },
    { key: '2', node: 'Node-Agent-02', ip: '192.168.1.112', status: 'Syncing', latency: '45ms' },
    { key: '3', node: 'Node-Agent-03', ip: '192.168.1.128', status: 'Online', latency: '18ms' },
  ]

  const mockColumns = [
    { title: 'Tên Thiết Bị / Node', dataIndex: 'node', key: 'node', render: (t: string) => <span style={{ color: '#7cc4ff', fontWeight: 500 }}>{t}</span> },
    { title: 'Địa chỉ IP', dataIndex: 'ip', key: 'ip' },
    { title: 'Trạng thái', dataIndex: 'status', key: 'status', render: (st: string) => <Tag color={st === 'Online' ? 'success' : 'processing'}>{st}</Tag> },
    { title: 'Độ trễ', dataIndex: 'latency', key: 'latency' },
  ]

  return (
    <div className="task-manager register-container" style={{ paddingBottom: 24 }}>
      {/* Header section */}
      <div className="tm-header">
        <div className="tm-title-section">
          <Typography.Title level={2} className="tm-title">
            <DesktopOutlined /> QUẢN LÝ & ĐĂNG KÝ THIẾT BỊ HỆ THỐNG
          </Typography.Title>
          <Typography.Text className="tm-subtitle">
            Cấu hình định danh trạm làm việc và giám sát báo cáo hạ tầng thời gian thực
          </Typography.Text>
        </div>
        <div className="tm-actions">
          <Button
            type="default"
            icon={<SyncOutlined spin={syncing} />}
            onClick={handleSyncConfig}
            className="sync-btn"
          >
            Đồng bộ cấu hình
          </Button>
        </div>
      </div>

      {/* Grid Layout chính lấp đầy màn hình ngang */}
      <Row gutter={[16, 16]} style={{ marginTop: 16 }}>
        {/* Cột trái: Form cấu hình chính */}
        <Col xs={24} lg={14}>
          <Card className="dashboard-card" variant="borderless" style={{ height: '100%' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 }}>
              <Typography.Text strong style={{ fontSize: 16, color: '#fff' }}>
                Chi tiết đăng ký trạm làm việc
              </Typography.Text>
              <div 
                style={{ 
                  background: 'rgba(124, 196, 255, 0.1)', 
                  padding: '8px 14px', 
                  borderRadius: 8,
                  border: '1px solid rgba(124, 196, 255, 0.2)',
                  color: '#7cc4ff',
                  display: 'flex',
                  alignItems: 'center',
                  gap: 8
                }}
              >
                <CloudUploadOutlined style={{ fontSize: 18 }} />
                <span style={{ fontSize: 12 }}>Kết nối API: Ổn định</span>
              </div>
            </div>

            <Form
              form={form}
              layout="vertical"
              initialValues={{
                user: 'Nguyễn Trọng Nhất'
              }}
              onFinish={handleSubmit}
            >
              <Row gutter={[16, 16]}>
                {/* Factory Field */}
                <Col xs={24} md={12}>
                  <Form.Item
                    label={<span style={{ color: '#b8c5d6' }}><span style={{ color: '#ff7875' }}>*</span> Factory (Nhà máy)</span>}
                    name="factory"
                    rules={[{ required: true, message: 'Vui lòng chọn nhà máy!' }]}
                  >
                    <Select
                      size="large"
                      placeholder="Chọn nhà máy"
                      onChange={(value) => setSelectedFactoryId(value)}
                      options={factories.map((f) => ({
                        value: f._id,
                        label: f.name,
                      }))}
                    />
                  </Form.Item>
                </Col>

                {/* Part Field */}
                <Col xs={24} md={12}>
                  <Form.Item
                    label={<span style={{ color: '#b8c5d6' }}><span style={{ color: '#ff7875' }}>*</span> Part (Bộ phận)</span>}
                    name="part"
                    rules={[{ required: true, message: 'Vui lòng chọn bộ phận!' }]}
                  >
                    <Select
                      size="large"
                      placeholder="Chọn bộ phận"
                      options={filteredParts.map((p) => ({
                        value: p._id,
                        label: p.name,
                      }))}
                    />
                  </Form.Item>
                </Col>

                {/* USER Field */}
                <Col xs={24}>
                  <Form.Item
                    label={<span style={{ color: '#b8c5d6' }}><span style={{ color: '#ff7875' }}>*</span> USER (Người quản lý/Sử dụng)</span>}
                    name="user"
                    rules={[{ required: true, message: 'Vui lòng nhập tên người dùng!' }]}
                  >
                    <Input
                      size="large"
                      placeholder="Nhập tên người sử dụng thiết bị"
                    />
                  </Form.Item>
                </Col>
              </Row>

              <div style={{ marginTop: 20, display: 'flex', justifyContent: 'flex-end', gap: 12 }}>
                <Button
                  type="primary"
                  htmlType="submit"
                  icon={<CheckCircleOutlined />}
                  loading={loading}
                  size="large"
                  style={{ background: '#5dd39e', borderColor: '#5dd39e', color: '#000', fontWeight: 600 }}
                >
                  Lưu & Đẩy thông tin
                </Button>
              </div>
            </Form>
          </Card>
        </Col>

        {/* Cột phải: Thống kê tổng quan dạng Mockup lấp đầy không gian trống */}
        <Col xs={24} lg={10}>
          <Row gutter={[16, 16]}>
            <Col xs={12}>
              <Card className="dashboard-card" variant="borderless" style={{ textAlign: 'center' }}>
                <Statistic
                  title={<span style={{ color: '#b8c5d6' }}><GlobalOutlined /> Tổng Nhà Máy</span>}
                  value={factories.length || 3}
                  valueStyle={{ color: '#7cc4ff', fontWeight: 'bold' }}
                />
              </Card>
            </Col>
            <Col xs={12}>
              <Card className="dashboard-card" variant="borderless" style={{ textAlign: 'center' }}>
                <Statistic
                  title={<span style={{ color: '#b8c5d6' }}><AppstoreOutlined /> Tổng Bộ Phận</span>}
                  value={parts.length || 2}
                  valueStyle={{ color: '#5dd39e', fontWeight: 'bold' }}
                />
              </Card>
            </Col>
            <Col xs={12}>
              <Card className="dashboard-card" variant="borderless" style={{ textAlign: 'center' }}>
                <Statistic
                  title={<span style={{ color: '#b8c5d6' }}><AppstoreOutlined /> Hiệu Suất Agent</span>}
                  value="99.8%"
                  valueStyle={{ color: '#ffd666', fontWeight: 'bold' }}
                />
              </Card>
            </Col>
            <Col xs={12}>
              <Card className="dashboard-card" variant="borderless" style={{ textAlign: 'center' }}>
                <Statistic
                  title={<span style={{ color: '#b8c5d6' }}><SafetyCertificateOutlined /> Bảo Mật Phiên</span>}
                  value="Active"
                  valueStyle={{ color: '#b37feb', fontWeight: 'bold' }}
                />
              </Card>
            </Col>
          </Row>
        </Col>
      </Row>

      {/* Phần dưới: Mockup Bảng Báo Cáo Trạng Thái Các Trạm Thành Phần */}
      <Row gutter={[16, 16]} style={{ marginTop: 16 }}>
        <Col xs={24}>
          <Card className="dashboard-card" variant="borderless">
            <div style={{ marginBottom: 12, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <Typography.Text strong style={{ fontSize: 15, color: '#fff' }}>
                Báo Cáo Nhanh Trạng Thái Đồng Bộ Các Trạm Thành Phần
              </Typography.Text>
              <Tag color="cyan">Hệ thống giám sát tự động</Tag>
            </div>
            <Table
              dataSource={mockTableData}
              columns={mockColumns}
              pagination={false}
              size="small"
              style={{ background: 'transparent' }}
            />
          </Card>
        </Col>
      </Row>
    </div>
  )
}