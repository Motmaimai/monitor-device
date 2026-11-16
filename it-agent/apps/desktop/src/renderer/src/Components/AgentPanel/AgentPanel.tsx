import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Card, Form, Select, Input, Button, Tag, Typography, Space, Tooltip, message } from 'antd'
import {
  ReloadOutlined,
  CloudUploadOutlined,
  CloudDownloadOutlined,
  SyncOutlined,
  CheckCircleFilled,
  CloseCircleFilled,
  ExclamationCircleFilled,
  IdcardOutlined,
  SafetyCertificateOutlined,
  CopyOutlined
} from '@ant-design/icons'
import type { StaticInfo, AgentOverview, AgentOption, UpdateStatus } from '@shared/ipc'
import { sysapi, agent, updater } from '../../lib/api'
import './agent-panel.css'

const { Text } = Typography

/* ------------------------------- data helpers ------------------------------ */

function defaultNic(si: StaticInfo | null): { ip4?: string; mac?: string } {
  const nics = si?.networkInterfaces ?? []
  const nic =
    nics.find((n) => n.default && n.ip4) || nics.find((n) => n.ip4 && !n.internal) || nics[0]
  return { ip4: nic?.ip4, mac: nic?.mac }
}

function windowsLabel(si: StaticInfo | null): string {
  const os = si?.osInfo
  if (!os) return '—'
  const parts = [os.distro, os.release && os.release !== os.distro ? os.release : '', os.arch]
    .map((p) => (p || '').toString().trim())
    .filter(Boolean)
  const build = os.build ? ` (build ${os.build})` : ''
  return (parts.join(' ') || '—') + build
}

interface Conn {
  ok: boolean
  color: string
  label: string
  detail?: string
}
function connectionOf(ov: AgentOverview | null): Conn {
  if (!ov) return { ok: false, color: 'default', label: 'Đang kiểm tra…' }
  if (ov.api.ok) {
    const connected = ov.eventsConnected
    return {
      ok: true,
      color: connected ? 'green' : 'gold',
      label: connected ? 'Đã kết nối' : 'Agent sẵn sàng',
      detail: ov.api.data.backend?.server || undefined
    }
  }
  if (ov.service === 'not_installed') return { ok: false, color: 'red', label: 'Chưa cài agent' }
  if (ov.service === 'stopped') return { ok: false, color: 'red', label: 'Agent đang dừng' }
  return { ok: false, color: 'red', label: 'Mất kết nối', detail: ov.api.error.message }
}

function fmtTime(iso?: string | null): string | null {
  if (!iso) return null
  const d = new Date(iso)
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleString('vi-VN')
}

type CheckLevel = 'ok' | 'warn' | 'fail'
interface CheckItem {
  label: string
  level: CheckLevel
  detail: string
}
interface CheckupResult {
  at: string
  items: CheckItem[]
}

const SERVICE_LABEL: Record<string, string> = {
  running: 'Đang chạy',
  stopped: 'Đang dừng',
  start_pending: 'Đang khởi động',
  stop_pending: 'Đang dừng lại',
  paused: 'Tạm dừng',
  not_installed: 'Chưa cài đặt',
  unsupported: 'Không hỗ trợ',
  unknown: 'Không xác định'
}

function updateCheck(st: UpdateStatus | null): CheckItem {
  const label = 'Cập nhật'
  if (!st) return { label, level: 'warn', detail: 'Không lấy được trạng thái' }
  switch (st.state) {
    case 'not-available':
      return { label, level: 'ok', detail: 'Đang dùng bản mới nhất' }
    case 'available':
    case 'downloading':
      return { label, level: 'warn', detail: `Có bản mới v${st.version ?? '?'} (đang tải)` }
    case 'downloaded':
      return { label, level: 'warn', detail: `Bản v${st.version ?? '?'} sẵn sàng cài đặt` }
    case 'error':
      return { label, level: 'fail', detail: st.error || 'Lỗi kiểm tra cập nhật' }
    default:
      return { label, level: 'warn', detail: st.state === 'checking' ? 'Đang kiểm tra…' : 'Chưa kiểm tra' }
  }
}

/** Builds the checkup list from data already loaded; no extra requests. */
function buildCheckup(ov: AgentOverview, upd: UpdateStatus | null): CheckupResult {
  const items: CheckItem[] = []
  items.push({
    label: 'Dịch vụ agent',
    level: ov.service === 'running' || ov.service === 'unsupported' ? 'ok' : 'fail',
    detail: SERVICE_LABEL[ov.service] ?? ov.service
  })
  if (ov.api.ok) {
    const d = ov.api.data
    items.push({ label: 'Agent API', level: 'ok', detail: `Phản hồi (v${d.agentVersion})` })
    items.push({
      label: 'Kênh sự kiện',
      level: ov.eventsConnected ? 'ok' : 'warn',
      detail: ov.eventsConnected ? 'Đã kết nối' : 'Chưa kết nối'
    })
    items.push({
      label: 'Đăng ký máy',
      level: d.device.registered ? 'ok' : 'warn',
      detail: d.device.registered ? 'Đã đăng ký' : 'Chưa đăng ký'
    })
    const b = d.backend
    const errNewer =
      !!b.lastErrorAt && (!b.lastSuccessAt || new Date(b.lastErrorAt) > new Date(b.lastSuccessAt))
    items.push({
      label: 'Máy chủ',
      level: !b.server ? 'fail' : errNewer ? 'fail' : b.lastSuccessAt ? 'ok' : 'warn',
      detail: errNewer
        ? b.lastError || 'Lỗi kết nối'
        : b.lastSuccessAt
          ? `OK lúc ${fmtTime(b.lastSuccessAt)}`
          : b.server
            ? 'Chưa liên lạc thành công'
            : 'Chưa cấu hình'
    })
  } else {
    items.push({ label: 'Agent API', level: 'fail', detail: ov.api.error.message })
  }
  items.push(updateCheck(upd))
  return { at: new Date().toISOString(), items }
}

const LEVEL_MARK: Record<CheckLevel, string> = { ok: 'OK', warn: 'CẢNH BÁO', fail: 'LỖI' }

/* ------------------------------ presentational ----------------------------- */

function Field({ label, value, mono }: { label: string; value?: string | null; mono?: boolean }): React.JSX.Element {
  return (
    <div className="ap-field">
      <span className="ap-field__label">{label}</span>
      <span className={`ap-field__value${mono ? ' ap-field__value--mono' : ''}`} title={value || undefined}>
        {value || '—'}
      </span>
    </div>
  )
}

function LevelIcon({ level }: { level: CheckLevel }): React.JSX.Element {
  if (level === 'ok') return <CheckCircleFilled className="ap-check__icon ap-check__icon--ok" />
  if (level === 'warn') return <ExclamationCircleFilled className="ap-check__icon ap-check__icon--warn" />
  return <CloseCircleFilled className="ap-check__icon ap-check__icon--fail" />
}

/* --------------------------------- panel ----------------------------------- */

export default function AgentPanel(): React.JSX.Element {
  const [form] = Form.useForm()
  const [staticInfo, setStaticInfo] = useState<StaticInfo | null>(null)
  const [overview, setOverview] = useState<AgentOverview | null>(null)
  const [factories, setFactories] = useState<AgentOption[]>([])
  const [parts, setParts] = useState<AgentOption[]>([])

  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [syncing, setSyncing] = useState(false)
  const [recovering, setRecovering] = useState(false)
  const [checking, setChecking] = useState(false)
  const [checkup, setCheckup] = useState<CheckupResult | null>(null)
  const [appVersion, setAppVersion] = useState<string | null>(null)

  const prefilled = useRef(false)
  const inFlight = useRef<Promise<void> | null>(null)

  const prefillFromOverview = useCallback(
    (ov: AgentOverview): void => {
      if (prefilled.current || !ov.api.ok || form.isFieldsTouched()) return
      prefilled.current = true
      const reg = ov.api.data.registration
      form.setFieldsValue({
        username: reg.username ?? undefined,
        factory: reg.factory ?? undefined,
        part: reg.part ?? undefined
      })
    },
    [form]
  )

  const loadOptions = useCallback(async (): Promise<{ ok: boolean; message?: string }> => {
    const [resFactory, resPart] = await Promise.all([agent.listFactories(), agent.listParts()])
    if (!resFactory.ok) return { ok: false, message: resFactory.error.message }
    if (!resPart.ok) return { ok: false, message: resPart.error.message }
    setFactories(resFactory.data)
    setParts(resPart.data)
    // Clear a selected value only if it no longer exists after a sync.
    if (!resFactory.data.some((f) => f._id === form.getFieldValue('factory'))) form.setFieldValue('factory', undefined)
    if (!resPart.data.some((p) => p._id === form.getFieldValue('part'))) form.setFieldValue('part', undefined)
    return { ok: true }
  }, [form])

  // One-shot load of everything the panel shows. Concurrent calls are de-duplicated,
  // so Refresh + an agent event cannot fan out into several inventory reads.
  const loadAll = useCallback(async (): Promise<void> => {
    if (inFlight.current) return inFlight.current
    const run = (async () => {
      const [si, ov] = await Promise.all([sysapi.getStatic(), agent.getOverview()])
      setStaticInfo(si)
      setOverview(ov)
      prefillFromOverview(ov)
      const opts = await loadOptions()
      if (!opts.ok) message.warning(`Không tải được danh sách nhà máy/bộ phận: ${opts.message}`)
    })()
    inFlight.current = run.finally(() => {
      inFlight.current = null
    })
    return inFlight.current
  }, [loadOptions, prefillFromOverview])

  // Lightweight: only the agent status/connection (no inventory). Used for agent events.
  const refreshOverview = useCallback(async (): Promise<void> => {
    const ov = await agent.getOverview()
    setOverview(ov)
    prefillFromOverview(ov)
  }, [prefillFromOverview])

  // Mount: load once. Event-driven: re-read the status when the agent connects/changes.
  // No polling timers. All subscriptions are cleaned up on unmount.
  useEffect(() => {
    let mounted = true
    sysapi
      .getMeta()
      .then((m) => {
        if (mounted) setAppVersion(m.appVersion)
      })
      .catch(() => {})
    loadAll().finally(() => {
      if (mounted) setLoading(false)
      sysapi.notifyLoaded()
    })
    const off = agent.onChanged(() => {
      void refreshOverview()
    })
    return () => {
      mounted = false
      off()
    }
  }, [loadAll, refreshOverview])

  const onRefresh = useCallback(async (): Promise<void> => {
    setRefreshing(true)
    try {
      await loadAll()
    } finally {
      setRefreshing(false)
    }
  }, [loadAll])

  // Register (submit the user info to the server via the agent). Payload/validation unchanged.
  const handleSubmit = useCallback(
    async (values: { username: string; factory?: string; part?: string }): Promise<void> => {
      if (submitting) return
      setSubmitting(true)
      try {
        const result = await agent.register(values)
        if (result.ok) {
          message.success('Đã đẩy thông tin thiết bị lên hệ thống thành công!')
          await refreshOverview()
        } else if (result.error.code === 'UNREACHABLE' || result.error.code === 'TIMEOUT') {
          message.error(`Không kết nối được agent: ${result.error.message}`)
        } else {
          message.error(result.error.message || 'Lưu thông tin thất bại.')
        }
      } finally {
        setSubmitting(false)
      }
    },
    [submitting, refreshOverview]
  )

  const handleSync = useCallback(async (): Promise<void> => {
    setSyncing(true)
    try {
      await refreshOverview()
      const result = await loadOptions()
      if (result.ok) message.success('Đồng bộ cấu hình từ máy chủ thành công!')
      else message.error(`Không đồng bộ được: ${result.message}`)
    } finally {
      setSyncing(false)
    }
  }, [loadOptions, refreshOverview])

  const handleRecover = useCallback(async (): Promise<void> => {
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
      await loadOptions()
      prefilled.current = true
      form.setFieldsValue({
        username: data.username || undefined,
        factory: data.factory ?? undefined,
        part: data.part ?? undefined
      })
      await refreshOverview()
      if (data.saved === false)
        message.warning('Đã lấy thông tin từ máy chủ nhưng chưa ghi được vào cấu hình cục bộ.')
      else message.success('Đã khôi phục thông tin đăng ký theo MAC. Kiểm tra lại rồi bấm Lưu.')
    } finally {
      setRecovering(false)
    }
  }, [form, loadOptions, refreshOverview])

  // Checkup: re-read everything once, check for an app update, then summarize.
  const handleCheckup = useCallback(async (): Promise<void> => {
    if (checking) return
    setChecking(true)
    try {
      await loadAll()
      await updater.check().catch(() => {})
      const [ov, upd] = await Promise.all([agent.getOverview(), updater.getStatus().catch(() => null)])
      setOverview(ov)
      const result = buildCheckup(ov, upd)
      setCheckup(result)
      const fails = result.items.filter((i) => i.level === 'fail').length
      const warns = result.items.filter((i) => i.level === 'warn').length
      if (fails) message.error(`Checkup: ${fails} lỗi, ${warns} cảnh báo`)
      else if (warns) message.warning(`Checkup: ${warns} cảnh báo`)
      else message.success('Checkup: mọi thứ hoạt động bình thường')
    } finally {
      setChecking(false)
    }
  }, [checking, loadAll])

  /* --------------------------------- derived -------------------------------- */

  const conn = connectionOf(overview)
  const agentUsable = overview?.api.ok === true
  const reg = overview?.api.ok ? overview.api.data.registration : null
  const deviceId = overview?.api.ok ? overview.api.data.device.id : null
  const nic = useMemo(() => defaultNic(staticInfo), [staticInfo])
  const factoryName = useMemo(
    () => factories.find((f) => f._id === reg?.factory)?.name || reg?.factory || null,
    [factories, reg]
  )
  const partName = useMemo(() => parts.find((p) => p._id === reg?.part)?.name || reg?.part || null, [parts, reg])

  const agentVersion = overview?.api.ok ? overview.api.data.agentVersion : null
  const backend = overview?.api.ok ? overview.api.data.backend : null

  const fields: Array<{ label: string; value?: string | null; mono?: boolean }> = [
    { label: 'Người dùng', value: reg?.username },
    { label: 'Nhà máy', value: factoryName },
    { label: 'Bộ phận', value: partName },
    { label: 'Tên máy', value: staticInfo?.osInfo?.hostname },
    { label: 'Device ID', value: deviceId, mono: true },
    { label: 'CPU', value: staticInfo?.cpu?.brand },
    { label: 'Windows', value: windowsLabel(staticInfo) },
    { label: 'IPv4', value: nic.ip4, mono: true },
    { label: 'MAC', value: nic.mac, mono: true },
    { label: 'Agent', value: agentVersion ? `v${agentVersion}` : null, mono: true },
    { label: 'Heartbeat', value: fmtTime(backend?.lastHeartbeatAt) }
  ]

  // Copy everything shown in the window as plain text for the administrator.
  const handleCopy = async (): Promise<void> => {
    const lines = [
      `ITTracking Tool v${appVersion ?? '?'}`,
      `Thời điểm: ${new Date().toLocaleString('vi-VN')}`,
      `Trạng thái: ${conn.label}${conn.detail ? ` (${conn.detail})` : ''}`,
      '',
      ...fields.map((f) => `${f.label}: ${f.value || '—'}`)
    ]
    if (backend?.lastError) lines.push(`Lỗi gần nhất: ${backend.lastError} (${fmtTime(backend.lastErrorAt) ?? '—'})`)
    if (checkup) {
      lines.push('', `Checkup (${fmtTime(checkup.at)}):`)
      for (const i of checkup.items) lines.push(`- [${LEVEL_MARK[i.level]}] ${i.label}: ${i.detail}`)
    }
    const text = lines.join('\n')
    try {
      await sysapi.copyText(text)
      message.success('Đã copy thông tin, dán gửi quản trị viên.')
    } catch {
      try {
        await navigator.clipboard.writeText(text)
        message.success('Đã copy thông tin, dán gửi quản trị viên.')
      } catch {
        message.error('Không copy được thông tin.')
      }
    }
  }

  /* ---------------------------------- view ---------------------------------- */

  return (
    <div className="ap-root">
      <div className="ap-topbar">
        <div className="ap-brand">
          <img src="logo192.png" width={18} height={18} alt="" />
          <span>ITTracking Tool</span>
          {appVersion && <span className="ap-version">v{appVersion}</span>}
        </div>
        <Space size={4}>
          <Tooltip title="Kiểm tra agent, máy chủ và bản cập nhật">
            <Button
              size="small"
              type="primary"
              ghost
              icon={<SafetyCertificateOutlined />}
              loading={checking}
              onClick={handleCheckup}
            >
              Checkup
            </Button>
          </Tooltip>
          <Tooltip title="Copy toàn bộ thông tin để gửi quản trị viên">
            <Button size="small" icon={<CopyOutlined />} onClick={handleCopy} aria-label="Copy info" />
          </Tooltip>
          <Tooltip title="Làm mới">
            <Button
              size="small"
              icon={<ReloadOutlined spin={refreshing} />}
              disabled={refreshing}
              onClick={onRefresh}
              aria-label="Làm mới"
            />
          </Tooltip>
        </Space>
      </div>

      <Card className="ap-card" size="small" variant="borderless">
        <div className="ap-conn">
          <Tag
            color={conn.color}
            icon={conn.ok ? <CheckCircleFilled /> : <CloseCircleFilled />}
            style={{ margin: 0 }}
          >
            {conn.label}
          </Tag>
          {conn.detail && (
            <Text type="secondary" className="ap-conn__detail" title={conn.detail}>
              {conn.detail}
            </Text>
          )}
        </div>

        <div className="ap-fields">
          {fields.map((f) => (
            <Field key={f.label} label={f.label} value={f.value} mono={f.mono} />
          ))}
        </div>
      </Card>

      {checkup && (
        <Card
          className="ap-card"
          size="small"
          variant="borderless"
          title={<span>Checkup · {fmtTime(checkup.at)}</span>}
          extra={
            <Button type="text" size="small" onClick={() => setCheckup(null)}>
              Ẩn
            </Button>
          }
        >
          <div className="ap-checks">
            {checkup.items.map((i) => (
              <div className="ap-check" key={i.label}>
                <LevelIcon level={i.level} />
                <span className="ap-check__label">{i.label}</span>
                <span className="ap-check__detail" title={i.detail}>
                  {i.detail}
                </span>
              </div>
            ))}
          </div>
        </Card>
      )}

      <Card
        className="ap-card"
        size="small"
        variant="borderless"
        title={
          <Space size={6}>
            <IdcardOutlined style={{ color: '#5dd39e' }} />
            <span>Đăng ký trạm làm việc</span>
          </Space>
        }
      >
        <Form
          form={form}
          layout="vertical"
          size="small"
          className="ap-form"
          onFinish={handleSubmit}
          disabled={submitting || loading}
        >
          <Form.Item label="Nhà máy (Factory)" name="factory">
            <Select
              placeholder="Chọn nhà máy"
              loading={loading}
              allowClear
              showSearch
              optionFilterProp="label"
              notFoundContent={loading ? 'Đang tải…' : 'Không có dữ liệu'}
              options={factories.map((f) => ({ value: f._id, label: f.name }))}
            />
          </Form.Item>
          <Form.Item label="Bộ phận (Part)" name="part">
            <Select
              placeholder="Chọn bộ phận"
              loading={loading}
              allowClear
              showSearch
              optionFilterProp="label"
              notFoundContent={loading ? 'Đang tải…' : 'Không có dữ liệu'}
              options={parts.map((p) => ({ value: p._id, label: p.name }))}
            />
          </Form.Item>
          <Form.Item
            label="Người sử dụng (USER)"
            name="username"
            rules={[
              { required: true, whitespace: true, message: 'Vui lòng nhập tên người dùng!' },
              { max: 100, message: 'Tối đa 100 ký tự' }
            ]}
          >
            <Input placeholder="Nhập tên người sử dụng thiết bị" />
          </Form.Item>
          <Button
            type="primary"
            htmlType="submit"
            block
            icon={<CloudUploadOutlined />}
            loading={submitting}
            disabled={!agentUsable}
            title={agentUsable ? undefined : 'Agent chưa sẵn sàng'}
          >
            {submitting ? 'Đang gửi…' : 'Lưu & Đẩy thông tin'}
          </Button>
        </Form>

        <div className="ap-actions">
          <Button size="small" block icon={<SyncOutlined spin={syncing} />} loading={syncing} onClick={handleSync}>
            Đồng bộ
          </Button>
          <Button
            size="small"
            block
            icon={<CloudDownloadOutlined />}
            loading={recovering}
            onClick={handleRecover}
            disabled={!agentUsable}
            title="Lấy lại thông tin đã đăng ký theo MAC (khi cài lại máy)"
          >
            Khôi phục
          </Button>
        </div>
      </Card>
    </div>
  )
}
