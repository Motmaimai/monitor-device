import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import {
  Card,
  Col,
  Progress,
  Row,
  Typography,
  Table,
  Input,
  Tag,
  Tooltip,
  Tabs,
  Statistic,
  Badge,
  Dropdown,
  Form,
  Select,
  Button,
  message,
  type TableProps
} from 'antd'
import {
  DashboardOutlined,
  ThunderboltOutlined,
  CloudDownloadOutlined,
  CloudUploadOutlined,
  HddOutlined,
  DesktopOutlined,
  SearchOutlined,
  WifiOutlined,
  ClockCircleOutlined,
  UserOutlined,
  CodeOutlined,
  DatabaseOutlined,
  SwapOutlined,
  FundOutlined,
  LineChartOutlined,
  IdcardOutlined,
  SyncOutlined,
  CheckCircleOutlined,
  AppstoreOutlined,
  GlobalOutlined,
  CloseCircleOutlined
} from '@ant-design/icons'
import type { DynamicStats, AppSettings, ProcessInfo, AgentOverview, AgentOption } from '@shared/ipc'
import { sysapi, agent } from '../../lib/api'
import { useLiveStats } from '../../lib/live'
import MiniChart from '../Charts/MiniChart'

interface TaskManagerProps {
  settings: AppSettings | null
}

const HISTORY_CAP = 60

const EMPTY_STATS: DynamicStats = {
  cpuLoad: 0,
  cpuSpeed: 0,
  cpuTemp: null,
  cpuModel: '',
  cpuCores: [],
  mem: {
    total: 0,
    used: 0,
    free: 0,
    active: 0,
    available: 0,
    buffcache: 0,
    slab: 0,
    swaptotal: 0,
    swapused: 0,
    swapfree: 0
  },
  disks: { read: 0, write: 0, rIO: 0, wIO: 0, tIO: 0 },
  net: { rx: 0, tx: 0, rxTotal: 0, txTotal: 0, iface: '' },
  fsSize: [],
  uptime: 0,
  sensors: { source: 'none', cpuTemp: null, gpuTemp: null, cpuPower: null, gpuLoad: null, temps: [], fans: [] },
  timestamp: 0
}

function formatBytes(bytes: number | null | undefined, decimals = 2): string {
  if (bytes === null || bytes === undefined) return '--'
  if (bytes === 0) return '0 B'
  const k = 1024
  const sizes = ['B', 'KB', 'MB', 'GB', 'TB']
  const i = Math.floor(Math.log(Math.abs(bytes)) / Math.log(k))
  return `${(bytes / Math.pow(k, i)).toFixed(decimals)} ${sizes[i]}`
}

function formatSpeed(bytesPerSec: number | null | undefined): string {
  if (bytesPerSec === null || bytesPerSec === undefined || isNaN(bytesPerSec)) return '0 B/s'
  if (bytesPerSec === 0) return '0 B/s'
  return `${formatBytes(bytesPerSec, 1)}/s`
}

function formatUptime(seconds: number): string {
  const d = Math.floor(seconds / 86400)
  const h = Math.floor((seconds % 86400) / 3600)
  const m = Math.floor((seconds % 3600) / 60)
  if (d > 0) return `${d}d ${h}h ${m}m`
  if (h > 0) return `${h}h ${m}m`
  return `${m}m`
}

interface StatCardProps {
  icon: ReactNode
  title: string
  color?: string
  extra?: ReactNode
  children: ReactNode
}

function StatCard({ icon, title, children, color = '#7cc4ff', extra }: StatCardProps): React.JSX.Element {
  return (
    <Card className="dashboard-card" variant="borderless">
      <div className="card-header">
        <div className="card-icon" style={{ background: `${color}22`, color }}>
          {icon}
        </div>
        <Typography.Text className="card-title">{title}</Typography.Text>
        {extra && <div className="card-extra">{extra}</div>}
      </div>
      <div className="card-body">{children}</div>
    </Card>
  )
}

interface GaugeProps {
  percent: number
  label: string
  color: string
  subLabel?: string
  size?: number
}

function CircularGauge({ percent, label, color, subLabel, size = 120 }: GaugeProps): React.JSX.Element {
  return (
    <div className="gauge-container">
      <Progress
        type="circle"
        percent={Math.min(percent, 100)}
        size={size}
        strokeWidth={8}
        strokeColor={{ '0%': color, '100%': `${color}88` }}
        trailColor="rgba(255,255,255,0.06)"
        format={() => (
          <div className="gauge-inner">
            <span className="gauge-value">{percent}%</span>
            <span className="gauge-label">{label}</span>
          </div>
        )}
      />
      {subLabel && <Typography.Text className="gauge-sub">{subLabel}</Typography.Text>}
    </div>
  )
}

interface MiniStatProps {
  label: string
  value: string
  color: string
  icon: ReactNode
}

function MiniStat({ label, value, color, icon }: MiniStatProps): React.JSX.Element {
  return (
    <div className="mini-stat">
      <div className="mini-stat-icon" style={{ color }}>
        {icon}
      </div>
      <div className="mini-stat-content">
        <Typography.Text className="mini-stat-value" style={{ color }}>
          {value}
        </Typography.Text>
        <Typography.Text className="mini-stat-label">{label}</Typography.Text>
      </div>
    </div>
  )
}

type StatusTone = 'ok' | 'warn' | 'error' | 'busy'

const TONE_STYLE: Record<StatusTone, { color: string; bg: string; border: string }> = {
  ok: { color: '#7cc4ff', bg: 'rgba(124, 196, 255, 0.1)', border: 'rgba(124, 196, 255, 0.2)' },
  warn: { color: '#ffd666', bg: 'rgba(255, 214, 102, 0.1)', border: 'rgba(255, 214, 102, 0.25)' },
  error: { color: '#ff7875', bg: 'rgba(255, 120, 117, 0.1)', border: 'rgba(255, 120, 117, 0.25)' },
  busy: { color: '#ffd666', bg: 'rgba(255, 214, 102, 0.1)', border: 'rgba(255, 214, 102, 0.25)' }
}

const STATUS_POLL_MS = 15_000

const ago = (iso: string | null | undefined): string => {
  if (!iso) return ''
  const min = Math.round((Date.now() - new Date(iso).getTime()) / 60000)
  return min < 1 ? 'vừa xong' : min < 60 ? `${min} phút trước` : `${Math.round(min / 60)} giờ trước`
}

/**
 * Turns the service manager state and the agent's own /status answer into one line for the user.
 * The two are kept apart on purpose: "service stopped" and "service running but not answering"
 * need different fixes, and the window being open says nothing about monitoring being active.
 */
function describeAgent(overview: AgentOverview | null): { tone: StatusTone; text: string; detail?: string } {
  if (!overview) return { tone: 'busy', text: 'Đang kiểm tra dịch vụ…' }
  const { service, api } = overview

  if (service === 'not_installed') {
    return {
      tone: 'error',
      text: 'Dịch vụ giám sát chưa được cài đặt',
      detail: 'Chạy lại trình cài đặt IT Agent (cần quyền quản trị) hoặc liên hệ bộ phận IT.'
    }
  }
  if (service === 'stopped' || service === 'paused') {
    return {
      tone: 'error',
      text: 'Dịch vụ giám sát đang dừng',
      detail: 'Dịch vụ ITAgentBackgroundService không chạy. Khởi động lại máy hoặc liên hệ bộ phận IT.'
    }
  }
  if (service === 'start_pending' || service === 'stop_pending') {
    return { tone: 'busy', text: service === 'start_pending' ? 'Dịch vụ đang khởi động…' : 'Dịch vụ đang dừng…' }
  }
  if (!api.ok) {
    if (service === 'running') {
      return { tone: 'warn', text: 'Dịch vụ đang chạy nhưng chưa phản hồi', detail: api.error.message }
    }
    return { tone: 'error', text: 'Không kết nối được agent (cổng 54321)', detail: api.error.message }
  }

  const status = api.data
  if (!status.device.registered) {
    return { tone: 'warn', text: 'Agent hoạt động · thiết bị chưa đăng ký', detail: status.backend.lastError ?? undefined }
  }
  if (status.backend.lastError && (!status.backend.lastSuccessAt || status.backend.lastErrorAt! > status.backend.lastSuccessAt)) {
    return { tone: 'warn', text: 'Agent hoạt động · máy chủ không phản hồi', detail: status.backend.lastError }
  }
  const beat = status.backend.lastHeartbeatAt
  return { tone: 'ok', text: beat ? `Đang giám sát · heartbeat ${ago(beat)}` : 'Đang giám sát' }
}

// Form đăng ký thiết bị, nằm ngay đầu tab Overview (đã gộp, không còn tab riêng).
function RegisterPanel(): React.JSX.Element {
  const [form] = Form.useForm()
  const [loading, setLoading] = useState(false)
  const [syncing, setSyncing] = useState(false)
  const [recovering, setRecovering] = useState(false)
  const [optionsLoading, setOptionsLoading] = useState(true)
  const [overview, setOverview] = useState<AgentOverview | null>(null)

  const [factories, setFactories] = useState<AgentOption[]>([])
  const [parts, setParts] = useState<AgentOption[]>([])
  const prefilled = useRef(false)

  const refreshStatus = useCallback(async (): Promise<AgentOverview> => {
    const next = await agent.getOverview()
    setOverview(next)
    // Show what this device is already registered as, instead of an empty (or someone else's) name.
    if (!prefilled.current && next.api.ok) {
      prefilled.current = true
      const reg = next.api.data.registration
      if (!form.isFieldsTouched()) {
        form.setFieldsValue({
          username: reg.username ?? undefined,
          factory: reg.factory ?? undefined,
          part: reg.part ?? undefined
        })
      }
    }
    return next
  }, [form])

  // Tải song song danh sách Factory + Part (máy chủ → agent → app), dùng chung cho mount lẫn đồng bộ thủ công
  const loadOptions = async (): Promise<{ ok: boolean; message?: string }> => {
    const [resFactory, resPart] = await Promise.all([agent.listFactories(), agent.listParts()])
    if (!resFactory.ok) return { ok: false, message: resFactory.error.message }
    if (!resPart.ok) return { ok: false, message: resPart.error.message }

    setFactories(resFactory.data)
    setParts(resPart.data)

    // Factory và Part độc lập hoàn toàn: không tự chọn mặc định, không lọc chéo.
    // Chỉ dọn giá trị đã chọn nếu nó không còn tồn tại sau khi đồng bộ.
    if (!resFactory.data.some((f) => f._id === form.getFieldValue('factory'))) form.setFieldValue('factory', undefined)
    if (!resPart.data.some((p) => p._id === form.getFieldValue('part'))) form.setFieldValue('part', undefined)

    return { ok: true }
  }

  const fetchData = async (): Promise<void> => {
    setOptionsLoading(true)
    try {
      await refreshStatus()
      const result = await loadOptions()
      if (!result.ok) message.warning(`Không tải được danh sách nhà máy/bộ phận: ${result.message}`)
    } finally {
      setOptionsLoading(false)
    }
  }

  // Tải dữ liệu ngay khi panel mount; theo dõi trạng thái dịch vụ định kỳ và khi agent kết nối lại.
  useEffect(() => {
    fetchData()
    const timer = setInterval(() => void refreshStatus(), STATUS_POLL_MS)
    const off = agent.onChanged(() => void refreshStatus())
    return () => {
      clearInterval(timer)
      off()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Xử lý khi submit form đăng ký → agent gửi toàn bộ thông tin thiết bị lên máy chủ
  const handleSubmit = async (values: { username: string; factory?: string; part?: string }): Promise<void> => {
    if (loading) return
    setLoading(true)
    try {
      const result = await agent.register(values)
      if (result.ok) {
        message.success('Đã đẩy thông tin thiết bị lên hệ thống thành công!')
        await refreshStatus()
      } else if (result.error.code === 'UNREACHABLE' || result.error.code === 'TIMEOUT') {
        message.error(`Không kết nối được agent: ${result.error.message}`)
      } else {
        message.error(result.error.message || 'Lưu thông tin thất bại.')
      }
    } finally {
      setLoading(false)
    }
  }

  // Xử lý đồng bộ cấu hình
  const handleSyncConfig = async (): Promise<void> => {
    setSyncing(true)
    try {
      await refreshStatus()
      const result = await loadOptions()
      if (result.ok) message.success('Đồng bộ cấu hình từ máy chủ thành công!')
      else message.error(`Không đồng bộ được: ${result.message}`)
    } finally {
      setSyncing(false)
    }
  }

  // Khôi phục đăng ký theo địa chỉ MAC: agent hỏi máy chủ thông tin đã đăng ký của MAC này,
  // ghi vào config rồi trả về để điền sẵn form. Dùng khi cài lại máy để lấy lại thông tin cũ.
  const handleRecover = async (): Promise<void> => {
    setRecovering(true)
    try {
      const result = await agent.recover()
      if (!result.ok) {
        if (result.error.code === 'UNREACHABLE' || result.error.code === 'TIMEOUT')
          message.error(`Không kết nối được agent: ${result.error.message}`)
        else message.error(result.error.message || 'Khôi phục thông tin thất bại.')
        return
      }
      const data = result.data
      if (!data.found) {
        message.info(`Không tìm thấy thông tin đã đăng ký cho máy này (MAC ${data.mac}).`)
        return
      }
      // Đảm bảo danh sách nhà máy/bộ phận đã có để hiển thị đúng tên, rồi điền vào form.
      await loadOptions()
      prefilled.current = true
      form.setFieldsValue({
        username: data.username || undefined,
        factory: data.factory ?? undefined,
        part: data.part ?? undefined
      })
      await refreshStatus()
      if (data.saved === false)
        message.warning('Đã lấy thông tin từ máy chủ nhưng chưa ghi được vào cấu hình cục bộ.')
      else
        message.success('Đã khôi phục thông tin đăng ký theo MAC. Kiểm tra lại rồi bấm Lưu để xác nhận.')
    } finally {
      setRecovering(false)
    }
  }

  const status = describeAgent(overview)
  const tone = TONE_STYLE[status.tone]
  const agentUsable = overview?.api.ok === true

  return (
    <Card className="dashboard-card tm-register-card" variant="borderless">
      <div className="tm-reg-header">
        <div className="tm-reg-title">
          <div className="card-icon" style={{ background: '#5dd39e22', color: '#5dd39e' }}>
            <IdcardOutlined />
          </div>
          <div>
            <Typography.Text strong style={{ fontSize: 16, color: '#fff', display: 'block' }}>
              Đăng ký trạm làm việc
            </Typography.Text>
            <Typography.Text type="secondary" style={{ fontSize: 12 }}>
              Gắn thiết bị này với nhà máy, bộ phận và người sử dụng
            </Typography.Text>
          </div>
        </div>
        <div className="tm-reg-status">
          <Tag icon={<GlobalOutlined />} color="blue" style={{ margin: 0 }}>
            {optionsLoading ? '…' : factories.length} nhà máy
          </Tag>
          <Tag icon={<AppstoreOutlined />} color="green" style={{ margin: 0 }}>
            {optionsLoading ? '…' : parts.length} bộ phận
          </Tag>
          <div
            role="status"
            title={status.detail}
            style={{
              background: tone.bg,
              padding: '4px 12px',
              borderRadius: 8,
              border: `1px solid ${tone.border}`,
              color: tone.color,
              display: 'flex',
              alignItems: 'center',
              gap: 8,
              fontSize: 12
            }}
          >
            {status.tone === 'busy' ? (
              <SyncOutlined spin />
            ) : status.tone === 'ok' ? (
              <CloudUploadOutlined />
            ) : (
              <CloseCircleOutlined />
            )}
            <span>{status.text}</span>
          </div>
          <Button size="small" icon={<SyncOutlined spin={optionsLoading} />} loading={optionsLoading} onClick={fetchData}>
            Tải dữ liệu
          </Button>
          <Button
            size="small"
            icon={<CloudDownloadOutlined />}
            loading={recovering}
            onClick={handleRecover}
            disabled={!agentUsable}
            title="Lấy lại thông tin đã đăng ký trước đây theo địa chỉ MAC của máy (dùng khi cài lại máy)"
          >
            Khôi phục theo MAC
          </Button>
        </div>
      </div>

      {status.detail && status.tone !== 'ok' && (
        <Typography.Paragraph type="secondary" style={{ fontSize: 12, margin: '0 0 12px' }}>
          {status.detail}
        </Typography.Paragraph>
      )}

      <Form form={form} layout="vertical" onFinish={handleSubmit} className="tm-reg-form" disabled={loading}>
        <Row gutter={[16, 0]} align="bottom">
          <Col xs={24} md={12} xl={6}>
            <Form.Item label={<span style={{ color: '#b8c5d6' }}>Factory (Nhà máy)</span>} name="factory">
              <Select
                size="large"
                placeholder="Chọn nhà máy"
                loading={optionsLoading}
                allowClear
                showSearch
                optionFilterProp="label"
                notFoundContent={optionsLoading ? 'Đang tải...' : 'Không có dữ liệu nhà máy'}
                options={factories.map((f) => ({ value: f._id, label: f.name }))}
              />
            </Form.Item>
          </Col>
          <Col xs={24} md={12} xl={6}>
            <Form.Item label={<span style={{ color: '#b8c5d6' }}>Part (Bộ phận)</span>} name="part">
              <Select
                size="large"
                placeholder="Chọn bộ phận"
                loading={optionsLoading}
                allowClear
                showSearch
                optionFilterProp="label"
                notFoundContent={optionsLoading ? 'Đang tải...' : 'Không có dữ liệu bộ phận'}
                options={parts.map((p) => ({ value: p._id, label: p.name }))}
              />
            </Form.Item>
          </Col>
          <Col xs={24} xl={6}>
            <Form.Item
              label={<span style={{ color: '#b8c5d6' }}>USER (Người quản lý/Sử dụng)</span>}
              name="username"
              rules={[
                { required: true, whitespace: true, message: 'Vui lòng nhập tên người dùng!' },
                { max: 100, message: 'Tối đa 100 ký tự' }
              ]}
            >
              <Input size="large" placeholder="Nhập tên người sử dụng thiết bị" />
            </Form.Item>
          </Col>
          <Col xs={24} xl={6}>
            <Form.Item>
              <div className="tm-reg-actions">
                <Button size="large" icon={<SyncOutlined spin={syncing} />} onClick={handleSyncConfig} loading={syncing}>
                  Đồng bộ
                </Button>
                <Button
                  type="primary"
                  htmlType="submit"
                  size="large"
                  icon={<CheckCircleOutlined />}
                  loading={loading}
                  disabled={!agentUsable}
                  title={agentUsable ? undefined : 'Agent chưa sẵn sàng'}
                  style={{ background: '#5dd39e', borderColor: '#5dd39e', color: '#000', fontWeight: 600, flex: 1 }}
                >
                  {loading ? 'Đang thu thập & gửi…' : 'Lưu & Đẩy thông tin'}
                </Button>
              </div>
            </Form.Item>
          </Col>
        </Row>
      </Form>
    </Card>
  )
}

export default function TaskManager({ settings }: TaskManagerProps): React.JSX.Element {
  const live = useLiveStats()
  const stats = live ?? EMPTY_STATS
  const refreshMs = settings?.refreshMs ?? 2000

  const [processes, setProcesses] = useState<ProcessInfo[]>([])
  const [processCount, setProcessCount] = useState(0)
  const [searchText, setSearchText] = useState('')
  const [activeTab, setActiveTab] = useState('overview')
  const [showSystemDrives, setShowSystemDrives] = useState(settings?.showSystemDrives ?? false)
  const [history, setHistory] = useState<{
    cpu: number[]
    mem: number[]
    rx: number[]
    tx: number[]
  }>({ cpu: [], mem: [], rx: [], tx: [] })

  // Grow the live history ring buffers from each pushed sample.
  useEffect(() => {
    if (!live) return
    setHistory((prev) => {
      const clip = (arr: number[], v: number): number[] => {
        const next = [...arr, v]
        return next.length > HISTORY_CAP ? next.slice(next.length - HISTORY_CAP) : next
      }
      const memPct = live.mem.total ? (live.mem.used / live.mem.total) * 100 : 0
      return {
        cpu: clip(prev.cpu, live.cpuLoad),
        mem: clip(prev.mem, Number(memPct.toFixed(1))),
        rx: clip(prev.rx, live.net.rx),
        tx: clip(prev.tx, live.net.tx)
      }
    })
  }, [live])

  // One snapshot on mount so the overview shows a real process count.
  useEffect(() => {
    let active = true
    sysapi
      .getProcesses()
      .then((snap) => {
        if (!active) return
        setProcesses(snap.list)
        if (snap.all > 0) setProcessCount(snap.all)
      })
      .catch(() => {})
    return () => {
      active = false
    }
  }, [])

  // Enumerating processes is expensive, so continuous polling only runs while the
  // Processes tab is actually visible. On the Overview tab nothing is polled.
  useEffect(() => {
    if (activeTab !== 'processes') return
    let active = true
    let busy = false
    const load = async (): Promise<void> => {
      // Skip while the window is hidden (nothing to show, and enumerating
      // processes is expensive) and while a previous enumeration is still in
      // flight, so slow calls cannot pile up.
      if (busy || document.hidden) return
      busy = true
      try {
        const snap = await sysapi.getProcesses()
        if (!active) return
        setProcesses(snap.list)
        if (snap.all > 0) setProcessCount(snap.all)
      } catch {
        /* ignore transient errors */
      } finally {
        busy = false
      }
    }
    load()
    const id = setInterval(load, Math.max(refreshMs, 3000))
    // Catch up promptly when the window is shown again rather than waiting a tick.
    const onVisible = (): void => {
      if (!document.hidden) void load()
    }
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      active = false
      clearInterval(id)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [refreshMs, activeTab])

  const refreshMenuItems = useMemo(
    () => [
      { key: '1000', label: '1 second' },
      { key: '2000', label: '2 seconds' },
      { key: '5000', label: '5 seconds' },
      { key: '10000', label: '10 seconds' }
    ],
    []
  )

  const memUsage = useMemo(() => {
    const { total, used } = stats.mem
    if (!total) return 0
    return Number(((used / total) * 100).toFixed(1))
  }, [stats.mem])

  const swapUsage = useMemo(() => {
    const { swaptotal, swapused } = stats.mem
    if (!swaptotal) return 0
    return Number(((swapused / swaptotal) * 100).toFixed(1))
  }, [stats.mem])

  const filteredProcesses = useMemo(() => {
    if (!searchText) return processes
    const lower = searchText.toLowerCase()
    return processes.filter(
      (p) =>
        p.name?.toLowerCase().includes(lower) ||
        p.command?.toLowerCase().includes(lower) ||
        p.user?.toLowerCase().includes(lower) ||
        String(p.pid).includes(lower)
    )
  }, [processes, searchText])

  const processColumns: TableProps<ProcessInfo>['columns'] = useMemo(
    () => [
      {
        title: 'PID',
        dataIndex: 'pid',
        key: 'pid',
        width: 70,
        sorter: (a, b) => a.pid - b.pid,
        render: (pid: number) => <Typography.Text code>{pid}</Typography.Text>
      },
      {
        title: 'Name',
        dataIndex: 'name',
        key: 'name',
        width: 180,
        ellipsis: true,
        sorter: (a, b) => (a.name || '').localeCompare(b.name || ''),
        render: (text: string, record) => (
          <Tooltip title={record.command || text}>
            <div className="process-name-cell">
              <CodeOutlined style={{ marginRight: 6, opacity: 0.5 }} />
              <span className="process-name">{text}</span>
            </div>
          </Tooltip>
        )
      },
      {
        title: 'User',
        dataIndex: 'user',
        key: 'user',
        width: 100,
        ellipsis: true,
        render: (user: string) => (
          <Typography.Text type="secondary">
            <UserOutlined style={{ marginRight: 4 }} />
            {user || 'system'}
          </Typography.Text>
        )
      },
      {
        title: 'CPU %',
        dataIndex: 'cpu',
        key: 'cpu',
        width: 120,
        sorter: (a, b) => (a.cpu || 0) - (b.cpu || 0),
        defaultSortOrder: 'descend',
        render: (val: number) => (
          <div className="cpu-cell">
            <Progress
              percent={Math.min(val || 0, 100)}
              size="small"
              showInfo={false}
              strokeColor={val > 50 ? '#ff7875' : val > 20 ? '#ffd666' : '#5dd39e'}
              trailColor="rgba(255,255,255,0.08)"
            />
            <span style={{ color: val > 50 ? '#ff7875' : val > 20 ? '#ffd666' : '#5dd39e' }}>
              {(val || 0).toFixed(1)}%
            </span>
          </div>
        )
      },
      {
        title: 'Memory %',
        dataIndex: 'mem',
        key: 'mem',
        width: 90,
        sorter: (a, b) => (a.mem || 0) - (b.mem || 0),
        render: (val: number) => (
          <Tag color={val > 10 ? 'orange' : val > 5 ? 'blue' : 'default'}>{(val || 0).toFixed(1)}%</Tag>
        )
      },
      {
        title: 'Memory (RSS)',
        dataIndex: 'memRss',
        key: 'memRss',
        width: 100,
        sorter: (a, b) => (a.memRss || 0) - (b.memRss || 0),
        render: (val: number) => formatBytes(val * 1024, 1)
      },
      {
        title: 'State',
        dataIndex: 'state',
        key: 'state',
        width: 90,
        filters: [
          { text: 'Running', value: 'running' },
          { text: 'Sleeping', value: 'sleeping' },
          { text: 'Idle', value: 'idle' }
        ],
        onFilter: (value, record) => record.state === value,
        render: (state: string) => {
          const colors: Record<string, string> = {
            running: 'green',
            sleeping: 'blue',
            idle: 'default',
            stopped: 'orange',
            zombie: 'red'
          }
          return <Tag color={colors[state] || 'default'}>{state || 'unknown'}</Tag>
        }
      },
      {
        title: 'Priority',
        dataIndex: 'priority',
        key: 'priority',
        width: 70,
        sorter: (a, b) => (a.priority || 0) - (b.priority || 0),
        render: (val: number) => <Typography.Text type="secondary">{val || 0}</Typography.Text>
      }
    ],
    []
  )

  const filteredDrives = useMemo(() => {
    if (showSystemDrives) return stats.fsSize
    return stats.fsSize.filter((fs) => {
      const mount = (fs.mount || '').toLowerCase()
      const systemPaths = ['/system/volumes/', '/private/', '/dev', '/vm']
      const isSystem =
        systemPaths.some((p) => mount.includes(p)) ||
        (mount !== '/' && mount.startsWith('/system'))
      return !isSystem
    })
  }, [stats.fsSize, showSystemDrives])

  const handleRefreshChange = useCallback(({ key }: { key: string }) => {
    sysapi.setSettings({ refreshMs: Number(key) })
  }, [])

  return (
    <div className="task-manager">
      <div className="tm-header">
        <div className="tm-title-section">
          <Typography.Title level={2} className="tm-title">
            <DashboardOutlined /> System Monitor
          </Typography.Title>
          <Typography.Text className="tm-subtitle">
            {stats.cpuModel || 'Detecting processor…'} • Real-time performance monitoring
          </Typography.Text>
        </div>
        <div className="tm-badges">
          <Badge status="processing" />
          <Tag color="processing" icon={<ThunderboltOutlined />}>
            Live
          </Tag>
          <Dropdown trigger={['click']} menu={{ items: refreshMenuItems, onClick: handleRefreshChange }}>
            <Tag color="cyan" style={{ cursor: 'pointer' }}>
              Refreshing every {refreshMs / 1000}s
            </Tag>
          </Dropdown>
        </div>
      </div>

      <Card className="dashboard-card summary-card" variant="borderless">
        <Row gutter={[16, 16]}>
          <Col xs={12} sm={6}>
            <Statistic
              title={
                <>
                  <ClockCircleOutlined /> Uptime
                </>
              }
              value={formatUptime(stats.uptime)}
              valueStyle={{ fontSize: '16px', color: '#7cc4ff' }}
            />
          </Col>
          <Col xs={12} sm={6}>
            <Statistic
              title={
                <>
                  <FundOutlined /> Processes
                </>
              }
              value={processCount}
              valueStyle={{ fontSize: '16px', color: '#5dd39e' }}
            />
          </Col>
          <Col xs={12} sm={6}>
            <Statistic
              title={
                <>
                  <SwapOutlined /> Total Network
                </>
              }
              value={`↓${formatBytes(stats.net.rxTotal, 1)} ↑${formatBytes(stats.net.txTotal, 1)}`}
              valueStyle={{ fontSize: '12px', color: '#b37feb' }}
            />
          </Col>
          <Col xs={12} sm={6}>
            <Statistic
              title={
                <>
                  <DatabaseOutlined /> Disk I/O
                </>
              }
              value={`R: ${formatBytes(stats.disks.rIO, 1)} W: ${formatBytes(stats.disks.wIO, 1)}`}
              valueStyle={{ fontSize: '12px', color: '#ffd666' }}
            />
          </Col>
        </Row>
      </Card>

      <Tabs
        activeKey={activeTab}
        onChange={setActiveTab}
        className="tm-tabs"
        style={{ marginTop: 16 }}
        items={[
          {
            key: 'overview',
            label: 'Overview',
            children: (
              <div className="tm-overview">
                <RegisterPanel />
                <Row gutter={[16, 16]} style={{ marginTop: 16 }}>
                  <Col xs={24} lg={12} xl={6}>
                    <StatCard
                      icon={<DesktopOutlined />}
                      title="CPU"
                      color="#7cc4ff"
                      extra={
                        stats.cpuTemp != null && (
                          <Tag color={stats.cpuTemp > 80 ? 'red' : stats.cpuTemp > 60 ? 'orange' : 'green'}>
                            {stats.cpuTemp}°C
                          </Tag>
                        )
                      }
                    >
                      <CircularGauge
                        percent={stats.cpuLoad}
                        label="Usage"
                        color="#7cc4ff"
                        subLabel={`${stats.cpuSpeed.toFixed(2)} GHz`}
                      />
                    </StatCard>
                  </Col>

                  <Col xs={24} lg={12} xl={6}>
                    <StatCard
                      icon={<DatabaseOutlined />}
                      title="Memory"
                      color="#5dd39e"
                      extra={<Tag color="blue">{formatBytes(stats.mem.available)} avail</Tag>}
                    >
                      <CircularGauge
                        percent={memUsage}
                        label="Used"
                        color="#5dd39e"
                        subLabel={`${formatBytes(stats.mem.used)} / ${formatBytes(stats.mem.total)}`}
                      />
                      {stats.mem.swaptotal > 0 && (
                        <div className="swap-info">
                          <Typography.Text className="swap-label">
                            Swap: {formatBytes(stats.mem.swapused)} / {formatBytes(stats.mem.swaptotal)} (
                            {swapUsage}%)
                          </Typography.Text>
                        </div>
                      )}
                    </StatCard>
                  </Col>

                  <Col xs={24} lg={12} xl={6}>
                    <StatCard icon={<HddOutlined />} title="Disk I/O" color="#ffd666">
                      <div className="io-stats">
                        <MiniStat
                          label="Read Speed"
                          value={formatSpeed(stats.disks.read)}
                          color="#7cc4ff"
                          icon={<CloudDownloadOutlined />}
                        />
                        <MiniStat
                          label="Write Speed"
                          value={formatSpeed(stats.disks.write)}
                          color="#ffd666"
                          icon={<CloudUploadOutlined />}
                        />
                      </div>
                    </StatCard>
                  </Col>

                  <Col xs={24} lg={12} xl={6}>
                    <StatCard
                      icon={<WifiOutlined />}
                      title="Network"
                      color="#b37feb"
                      extra={stats.net.iface && <Tag>{stats.net.iface}</Tag>}
                    >
                      <div className="io-stats">
                        <MiniStat
                          label="Download"
                          value={formatSpeed(stats.net.rx)}
                          color="#5dd39e"
                          icon={<CloudDownloadOutlined />}
                        />
                        <MiniStat
                          label="Upload"
                          value={formatSpeed(stats.net.tx)}
                          color="#ff7875"
                          icon={<CloudUploadOutlined />}
                        />
                      </div>
                    </StatCard>
                  </Col>
                </Row>

                <Row gutter={[16, 16]} style={{ marginTop: 16 }}>
                  <Col xs={24} lg={12}>
                    <Card className="dashboard-card" variant="borderless">
                      <div className="card-header">
                        <div className="card-icon" style={{ background: '#7cc4ff22', color: '#7cc4ff' }}>
                          <LineChartOutlined />
                        </div>
                        <Typography.Text className="card-title">CPU History</Typography.Text>
                        <div className="card-extra">
                          <Tag color="cyan">{stats.cpuLoad}%</Tag>
                        </div>
                      </div>
                      <div className="card-body">
                        <MiniChart data={history.cpu} color="#7cc4ff" max={100} height={90} />
                      </div>
                    </Card>
                  </Col>
                  <Col xs={24} lg={12}>
                    <Card className="dashboard-card" variant="borderless">
                      <div className="card-header">
                        <div className="card-icon" style={{ background: '#5dd39e22', color: '#5dd39e' }}>
                          <LineChartOutlined />
                        </div>
                        <Typography.Text className="card-title">Memory History</Typography.Text>
                        <div className="card-extra">
                          <Tag color="green">{memUsage}%</Tag>
                        </div>
                      </div>
                      <div className="card-body">
                        <MiniChart data={history.mem} color="#5dd39e" max={100} height={90} />
                      </div>
                    </Card>
                  </Col>
                </Row>

                <Row gutter={[16, 16]} style={{ marginTop: 16 }}>
                  <Col xs={24} lg={12}>
                    <Card className="dashboard-card" variant="borderless">
                      <div className="card-header">
                        <div className="card-icon" style={{ background: '#7cc4ff22', color: '#7cc4ff' }}>
                          <DesktopOutlined />
                        </div>
                        <Typography.Text className="card-title">
                          CPU Cores ({stats.cpuCores.length})
                        </Typography.Text>
                      </div>
                      <div className="card-body cores-grid">
                        {stats.cpuCores.map((load, idx) => (
                          <div key={idx} className="core-item">
                            <div className="core-header">
                              <Typography.Text className="core-label">Core {idx}</Typography.Text>
                              <Typography.Text
                                style={{
                                  color: load > 80 ? '#ff7875' : load > 50 ? '#ffd666' : '#5dd39e',
                                  fontWeight: 600
                                }}
                              >
                                {load}%
                              </Typography.Text>
                            </div>
                            <Progress
                              percent={load}
                              size="small"
                              showInfo={false}
                              strokeColor={load > 80 ? '#ff7875' : load > 50 ? '#ffd666' : '#5dd39e'}
                              trailColor="rgba(255,255,255,0.08)"
                            />
                          </div>
                        ))}
                      </div>
                    </Card>
                  </Col>
                  <Col xs={24} lg={12}>
                    <Card className="dashboard-card disk-usage-card" variant="borderless">
                      <div className="card-header">
                        <div className="card-icon" style={{ background: '#ffd66622', color: '#ffd666' }}>
                          <HddOutlined />
                        </div>
                        <Typography.Text className="card-title">Disk Usage</Typography.Text>
                        <div className="card-header-actions">
                          <Tag color="blue">
                            {filteredDrives.length} / {stats.fsSize.length} volumes
                          </Tag>
                          <Tooltip title={showSystemDrives ? 'Hide system volumes' : 'Show system volumes'}>
                            <Tag
                              color={showSystemDrives ? 'orange' : 'default'}
                              style={{ cursor: 'pointer' }}
                              onClick={() => setShowSystemDrives((v) => !v)}
                            >
                              {showSystemDrives ? 'All' : 'User'}
                            </Tag>
                          </Tooltip>
                        </div>
                      </div>
                      <div className="card-body disk-grid">
                        {filteredDrives.map((fs, idx) => {
                          const usagePercent = Number(fs.use?.toFixed(1) || 0)
                          const usageColor =
                            usagePercent > 90 ? '#ff7875' : usagePercent > 70 ? '#ffd666' : '#5dd39e'
                          const isMainDrive = fs.mount === '/' || fs.mount === 'C:' || fs.mount === 'C:\\'
                          return (
                            <div key={idx} className={`disk-grid-item ${isMainDrive ? 'main-drive' : ''}`}>
                              <div className="disk-grid-header">
                                <HddOutlined style={{ color: usageColor, fontSize: 16 }} />
                                <Tooltip title={fs.fs}>
                                  <Typography.Text strong ellipsis className="disk-mount-name">
                                    {fs.mount || fs.fs}
                                  </Typography.Text>
                                </Tooltip>
                                <Tag className="disk-type-tag">{fs.type || 'Unknown'}</Tag>
                              </div>
                              <div className="disk-grid-gauge">
                                <Progress
                                  type="dashboard"
                                  percent={usagePercent}
                                  size={80}
                                  strokeWidth={6}
                                  strokeColor={usageColor}
                                  trailColor="rgba(255,255,255,0.08)"
                                  format={(p) => (
                                    <span style={{ color: usageColor, fontSize: 14, fontWeight: 600 }}>
                                      {p}%
                                    </span>
                                  )}
                                />
                              </div>
                              <div className="disk-grid-stats">
                                <div className="disk-stat-row">
                                  <Typography.Text type="secondary">Used</Typography.Text>
                                  <Typography.Text style={{ color: usageColor }}>
                                    {formatBytes(fs.used)}
                                  </Typography.Text>
                                </div>
                                <div className="disk-stat-row">
                                  <Typography.Text type="secondary">Total</Typography.Text>
                                  <Typography.Text>{formatBytes(fs.size)}</Typography.Text>
                                </div>
                                <div className="disk-stat-row">
                                  <Typography.Text type="secondary">Free</Typography.Text>
                                  <Typography.Text style={{ color: '#5dd39e' }}>
                                    {formatBytes(fs.available)}
                                  </Typography.Text>
                                </div>
                              </div>
                            </div>
                          )
                        })}
                        {filteredDrives.length === 0 && (
                          <div className="disk-empty">
                            <Typography.Text type="secondary">No drives to display</Typography.Text>
                          </div>
                        )}
                      </div>
                    </Card>
                  </Col>
                </Row>
              </div>
            )
          },
          {
            key: 'processes',
            label: `Processes (${processCount})`,
            children: (
              <div className="tm-processes">
                <div className="process-toolbar">
                  <Input
                    placeholder="Search by name, command, user, or PID…"
                    prefix={<SearchOutlined />}
                    value={searchText}
                    onChange={(e) => setSearchText(e.target.value)}
                    className="process-search"
                    allowClear
                  />
                  <div className="process-info">
                    <Typography.Text className="process-count">
                      Showing {filteredProcesses.length} of {processes.length} processes
                    </Typography.Text>
                    <Tag color="blue">
                      <UserOutlined /> Total: {processCount}
                    </Tag>
                  </div>
                </div>
                <Table
                  rowKey="pid"
                  columns={processColumns}
                  dataSource={filteredProcesses}
                  pagination={{
                    pageSize: 20,
                    showSizeChanger: true,
                    pageSizeOptions: ['10', '20', '50', '100'],
                    showTotal: (total, range) => `${range[0]}-${range[1]} of ${total}`
                  }}
                  size="small"
                  className="process-table"
                  scroll={{ x: 800, y: 'calc(100vh - 400px)' }}
                />
              </div>
            )
          }
        ]}
      />
    </div>
  )
}