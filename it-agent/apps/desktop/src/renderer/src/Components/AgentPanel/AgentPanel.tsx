import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  Alert,
  App,
  Button,
  Dropdown,
  Form,
  Input,
  Select,
  Tag,
  Tooltip,
  Switch,
  Modal
} from 'antd'
import {
  CloudUploadOutlined,
  CloudDownloadOutlined,
  SyncOutlined,
  CopyOutlined,
  MoreOutlined,
  ReloadOutlined,
  SafetyCertificateOutlined,
  CheckCircleFilled,
  ExclamationCircleFilled,
  CloseCircleFilled
} from '@ant-design/icons'
import type { StaticInfo, AgentOverview, AgentOption, AgentRegistration } from '@shared/ipc'
import { agent, sysapi, updater } from '../../lib/api'
import { readHardware, readMeta, readOptions, readOverview } from './panel-data'
import { operationGate } from './panel-requests'
import {
  defaultNic,
  windowsLabel,
  connectionOf,
  fmtTime,
  buildCheckup,
  LEVEL_MARK
} from './panel-model'
import type { CheckupResult } from './panel-model'
import './agent-panel.css'

type Operation = 'refresh' | 'save' | 'sync' | 'recover' | 'check'
type OptionSets = { factories: AgentOption[]; parts: AgentOption[] }
type Feedback = { type: 'success' | 'error' | 'warning' | 'info'; text: string }
function Field({
  label,
  value,
  copy = false,
  mono = false
}: {
  label: string
  value?: string | null
  copy?: boolean
  mono?: boolean
}): React.JSX.Element {
  const { message } = App.useApp()
  const copyValue = async (): Promise<void> => {
    if (!value) return
    try {
      if (!(await sysapi.copyText(value))) throw Error('Clipboard unavailable')
      void message.success(`Đã sao chép ${label.toLowerCase()}.`)
    } catch {
      void message.error('Không sao chép được thông tin. Vui lòng thử lại.')
    }
  }
  return (
    <div className="ap-field">
      <span className="ap-field__label">{label}</span>
      <Tooltip title={value || undefined} trigger={['hover', 'focus']}>
        <span
          tabIndex={value ? 0 : undefined}
          className={`ap-field__value${mono ? ' ap-field__value--mono' : ''}`}
          title={value || undefined}
        >
          {value || '—'}
        </span>
      </Tooltip>
      {copy && (
        <Tooltip title={`Sao chép ${label.toLowerCase()}`}>
          <Button
            size="small"
            type="text"
            icon={<CopyOutlined />}
            disabled={!value}
            aria-label={`Sao chép ${label.toLowerCase()}`}
            onClick={() => void copyValue()}
          />
        </Tooltip>
      )}
    </div>
  )
}
export default function AgentPanel(): React.JSX.Element {
  const [form] = Form.useForm<AgentRegistration>()
  const [staticInfo, setStaticInfo] = useState<StaticInfo | null>(null)
  const [overview, setOverview] = useState<AgentOverview | null>(null)
  const [usbTarget, setUsbTarget] = useState<boolean | null>(null)
  const [securityPassword, setSecurityPassword] = useState('')
  const [securityBusy, setSecurityBusy] = useState(false)
  const [securityError, setSecurityError] = useState('')
  const [factories, setFactories] = useState<AgentOption[]>([]),
    [parts, setParts] = useState<AgentOption[]>([])
  const [version, setVersion] = useState(''),
    [loading, setLoading] = useState(true)
  const [operation, setOperation] = useState<Operation | null>(null),
    [feedback, setFeedback] = useState<Feedback | null>(null)
  const [checkup, setCheckup] = useState<CheckupResult | null>(null)
  const mounted = useRef(false),
    prefilled = useRef(false),
    gate = useRef(operationGate())
  const notified = useRef(false)

  const applyOverview = useCallback(
    (next: AgentOverview): void => {
      if (!mounted.current) return
      setOverview(next)
      if (!prefilled.current && next.api.ok && !form.isFieldsTouched()) {
        prefilled.current = true
        const reg = next.api.data.registration
        form.setFieldsValue({
          username: reg.username ?? undefined,
          factory: reg.factory ?? undefined,
          part: reg.part ?? undefined
        })
      }
    },
    [form]
  )
  const refreshOverview = useCallback(async (): Promise<void> => {
    applyOverview(await readOverview())
  }, [applyOverview])
  const loadOptions = useCallback(async (): Promise<OptionSets> => {
    const [factory, part] = await readOptions()
    if (!factory.ok) throw Error(factory.error.message)
    if (!part.ok) throw Error(part.error.message)
    if (mounted.current) {
      setFactories(factory.data)
      setParts(part.data)
    }
    return { factories: factory.data, parts: part.data }
  }, [])
  const validateSelections = useCallback(
    (options: OptionSets): void => {
      if (!mounted.current) return
      // Preserve the original stale-option rule, but only after the entire read
      // succeeds. A failed sync must not erase either field in the user's draft.
      for (const [field, list] of [
        ['factory', options.factories],
        ['part', options.parts]
      ] as const) {
        const value = form.getFieldValue(field)
        if (value && !list.some((item) => item._id === value)) form.setFieldValue(field, undefined)
      }
    },
    [form]
  )
  const loadAll = useCallback(async (): Promise<void> => {
    const results = await Promise.allSettled([
      readHardware().then((value) => {
        if (mounted.current) setStaticInfo(value)
      }),
      refreshOverview(),
      loadOptions(),
      readMeta().then((value) => {
        if (mounted.current) setVersion(value.appVersion)
      })
    ])
    const failed = results.find((result) => result.status === 'rejected')
    if (failed?.status === 'rejected') throw failed.reason
    const options = results[2]
    if (options.status === 'fulfilled' && options.value) validateSelections(options.value)
  }, [refreshOverview, loadOptions, validateSelections])

  useEffect(() => {
    mounted.current = true
    const report = (error: unknown): void => {
      if (active && mounted.current)
        setFeedback({
          type: 'error',
          text:
            error instanceof Error ? error.message : 'Không tải được thông tin. Vui lòng làm mới.'
        })
    }
    // Hidden-window events are collapsed into one status read on reveal. No UI timers.
    let reading = false,
      dirty = false,
      active = true
    const updateStatus = async (): Promise<void> => {
      if (document.hidden) return
      dirty = true
      if (reading) return
      reading = true
      try {
        while (dirty && active && mounted.current && !document.hidden) {
          dirty = false
          await refreshOverview()
        }
      } catch (error) {
        report(error)
      } finally {
        reading = false
      }
    }
    void loadAll()
      .catch(report)
      .finally(() => {
        if (active && mounted.current) {
          setLoading(false)
          if (!notified.current) {
            notified.current = true
            sysapi.notifyLoaded()
          }
        }
      })
    const off = agent.onChanged(() => {
      void updateStatus()
    })
    const onVisibility = (): void => {
      if (!document.hidden) {
        void updateStatus()
      }
    }
    document.addEventListener('visibilitychange', onVisibility)
    return () => {
      active = false
      mounted.current = false
      off()
      document.removeEventListener('visibilitychange', onVisibility)
    }
  }, [loadAll, refreshOverview])

  const run = async (name: Operation, task: () => Promise<void>): Promise<void> => {
    if (!gate.current.enter()) return
    setOperation(name)
    setFeedback(null)
    try {
      await task()
    } catch (error) {
      if (mounted.current)
        setFeedback({
          type: 'error',
          text: error instanceof Error ? error.message : 'Thao tác thất bại. Vui lòng thử lại.'
        })
    } finally {
      gate.current.leave()
      if (mounted.current) setOperation(null)
    }
  }
  const save = (values: AgentRegistration): Promise<void> =>
    run('save', async () => {
      const result = await agent.register(values)
      if (!result.ok) throw Error(result.error.message || 'Lưu thông tin thất bại.')
      // Registration succeeded even if the subsequent status read is unavailable.
      await refreshOverview().catch(() => {})
      if (mounted.current)
        setFeedback({ type: 'success', text: 'Đã lưu và đẩy thông tin thiết bị lên hệ thống.' })
    })
  const sync = (): Promise<void> =>
    run('sync', async () => {
      const [, options] = await Promise.all([refreshOverview(), loadOptions()])
      validateSelections(options)
      if (mounted.current)
        setFeedback({
          type: 'success',
          text: 'Đã đồng bộ danh sách nhà máy, bộ phận và trạng thái agent.'
        })
    })
  const recover = (): Promise<void> =>
    run('recover', async () => {
      const result = await agent.recover()
      if (!result.ok) throw Error(result.error.message || 'Khôi phục thông tin thất bại.')
      if (!result.data.found) {
        if (mounted.current)
          setFeedback({
            type: 'info',
            text: `Chưa tìm thấy thông tin đăng ký cho máy này (MAC ${result.data.mac}).`
          })
        return
      }
      const data = result.data
      await loadOptions().catch(() => {})
      if (!mounted.current) return
      prefilled.current = true
      form.setFieldsValue({
        username: data.username || undefined,
        factory: data.factory ?? undefined,
        part: data.part ?? undefined
      })
      await refreshOverview().catch(() => {})
      if (mounted.current)
        setFeedback({
          type: data.saved === false ? 'warning' : 'success',
          text:
            data.saved === false
              ? 'Đã lấy thông tin từ máy chủ nhưng chưa ghi được cấu hình cục bộ.'
              : 'Đã khôi phục thông tin đăng ký theo MAC. Kiểm tra lại rồi bấm Lưu.'
        })
    })
  const check = (): Promise<void> =>
    run('check', async () => {
      await updater.check().catch(() => {})
      const [next, update] = await Promise.all([
        readOverview(),
        updater.getStatus().catch(() => null)
      ])
      applyOverview(next)
      if (mounted.current) setCheckup(buildCheckup(next, update))
    })

  const conn = connectionOf(overview),
    usable = overview?.api.ok === true
  const data = overview?.api.ok ? overview.api.data : null
  const reg = data?.registration,
    backend = data?.backend
  const nic = useMemo(() => defaultNic(staticInfo), [staticInfo])
  const factoryName = factories.find((item) => item._id === reg?.factory)?.name || reg?.factory
  const partName = parts.find((item) => item._id === reg?.part)?.name || reg?.part
  const technical = [
    { label: 'Device ID', value: data?.device.id },
    { label: 'MAC', value: nic.mac },
    { label: 'Máy chủ', value: backend?.server },
    { label: 'Phiên bản agent', value: data?.agentVersion },
    { label: 'UUID', value: staticInfo?.system?.uuid }
  ]
  const copyAll = async (): Promise<void> => {
    const text = [
      `IT Tracking Tool v${version || '?'}`,
      `Thời điểm: ${new Date().toLocaleString('vi-VN')}`,
      `Trạng thái: ${conn.label}`,
      `Tên máy: ${staticInfo?.osInfo?.hostname || '—'}`,
      `Người sử dụng: ${reg?.username || '—'}`,
      `Nhà máy: ${factoryName || '—'}`,
      `Bộ phận: ${partName || '—'}`,
      `Hệ điều hành: ${windowsLabel(staticInfo)}`,
      `CPU: ${staticInfo?.cpu?.brand || '—'}`,
      `IPv4: ${nic.ip4 || '—'}`,
      `Heartbeat: ${fmtTime(backend?.lastHeartbeatAt) || '—'}`,
      ...technical.map((item) => `${item.label}: ${item.value || '—'}`),
      ...(backend?.lastError
        ? [`Lỗi gần nhất: ${backend.lastError} (${fmtTime(backend.lastErrorAt) || '—'})`]
        : []),
      ...(checkup
        ? checkup.items.map((item) => `[${LEVEL_MARK[item.level]}] ${item.label}: ${item.detail}`)
        : [])
    ].join('\n')
    try {
      if (!(await sysapi.copyText(text))) throw Error('Clipboard unavailable')
      setFeedback({ type: 'success', text: 'Đã sao chép thông tin thiết bị.' })
    } catch {
      setFeedback({ type: 'error', text: 'Không sao chép được thông tin.' })
    }
  }
  const busy = loading || operation !== null
  return (
    <main className="ap-root" aria-busy={busy}>
      <Modal
        title={usbTarget ? 'Bật quản lý USB' : 'Tắt quản lý USB'}
        open={usbTarget !== null}
        confirmLoading={securityBusy}
        okText="Xác thực"
        okButtonProps={{ disabled: !securityPassword }}
        cancelText="Hủy"
        onCancel={() => {
          if (!securityBusy) {
            setUsbTarget(null)
            setSecurityPassword('')
          }
        }}
        onOk={async () => {
          if (usbTarget === null || !securityPassword) return
          setSecurityBusy(true)
          setSecurityError('')
          try {
            const result = await agent.setUsbManagement(usbTarget, securityPassword)
            if (!result.ok) {
              setSecurityError(result.error.message)
              return
            }
            setOverview(await agent.getOverview())
            setUsbTarget(null)
          } catch {
            setSecurityError('Không thể xác thực hoặc cập nhật quản lý USB.')
          } finally {
            setSecurityBusy(false)
            setSecurityPassword('')
          }
        }}
      >
        <p>
          Nhập Client Password được cấu hình tại Settings trên server. Cần kết nối server để xác
          thực.
        </p>
        <Input.Password
          autoComplete="off"
          value={securityPassword}
          onChange={(event) => setSecurityPassword(event.target.value)}
          aria-label="Mật khẩu quản lý USB"
        />
        {securityError && <Alert style={{ marginTop: 12 }} type="error" message={securityError} />}
      </Modal>
      <header className="ap-topbar">
        <div className="ap-brand">
          <img src="logo192.png" width={24} height={24} alt="" />
          <div>
            <h1>IT Tracking Tool</h1>
            <span className="ap-version">
              {version ? `Phiên bản ${version}` : loading ? 'Đang tải phiên bản…' : 'Phiên bản —'}
            </span>
          </div>
        </div>
        <Dropdown
          trigger={['click']}
          menu={{
            items: [
              {
                key: 'refresh',
                label: 'Làm mới thông tin',
                icon: <ReloadOutlined />,
                disabled: busy
              },
              {
                key: 'check',
                label: 'Kiểm tra kết nối và cập nhật',
                icon: <SafetyCertificateOutlined />,
                disabled: busy
              },
              { key: 'copy', label: 'Sao chép thông tin', icon: <CopyOutlined /> }
            ],
            onClick: ({ key }) => {
              if (key === 'refresh') void run('refresh', loadAll)
              else if (key === 'check') void check()
              else void copyAll()
            }
          }}
        >
          <Button size="small" type="text" icon={<MoreOutlined />} aria-label="Thao tác thiết bị" />
        </Dropdown>
      </header>
      <section className="ap-card" style={{ padding: 16 }} aria-label="Quản lý USB">
        <strong>Quản lý USB</strong>
        <Switch
          style={{ float: 'right' }}
          checked={
            overview?.api.ok ? overview.api.data.policies?.usbManagementEnabled === true : false
          }
          disabled={!overview?.api.ok || securityBusy}
          onChange={(value) => {
            setUsbTarget(value)
            setSecurityPassword('')
            setSecurityError('')
          }}
        />
        <p>Mặc định tắt. Khi bật, USB lưu trữ chưa được duyệt sẽ bị chặn.</p>
        {overview?.api.ok && overview.api.data.policies?.usbRestorePending && (
          <Alert
            type="warning"
            message="Một số USB chưa mở lại được. Agent sẽ thử lại; liên hệ IT nếu thiết bị vẫn bị chặn."
          />
        )}
      </section>
      <section className="ap-card" aria-labelledby="device-heading">
        <div className="ap-device-heading">
          <h2 id="device-heading">Thông tin thiết bị</h2>
          <Tag color={conn.color}>{conn.label}</Tag>
        </div>
        <div className="ap-identity">
          <Tooltip title={staticInfo?.osInfo?.hostname} trigger={['hover', 'focus']}>
            <strong tabIndex={0} title={staticInfo?.osInfo?.hostname}>
              {staticInfo?.osInfo?.hostname || 'Chưa xác định tên máy'}
            </strong>
          </Tooltip>
          <Tooltip title={reg?.username || undefined} trigger={['hover', 'focus']}>
            <span tabIndex={0} title={reg?.username || undefined}>
              {reg?.username || 'Chưa đăng ký người sử dụng'}
            </span>
          </Tooltip>
        </div>
        <Field label="Nhà máy" value={factoryName} />
        <Field label="Bộ phận" value={partName} />
        <Field label="Hệ điều hành" value={windowsLabel(staticInfo)} />
        <Field label="CPU" value={staticInfo?.cpu?.brand} />
        <Field label="IPv4" value={nic.ip4} mono />
        <Field label="Heartbeat cuối" value={fmtTime(backend?.lastHeartbeatAt)} />
        {backend?.lastError &&
          backend.lastErrorAt &&
          (!backend.lastSuccessAt ||
            Date.parse(backend.lastErrorAt) > Date.parse(backend.lastSuccessAt)) && (
            <p className="ap-server-error" title={backend.lastError}>
              Máy chủ: {backend.lastError}
            </p>
          )}
        <details className="ap-technical">
          <summary>Thông tin kỹ thuật</summary>
          <div>
            {technical.map((item) => (
              <Field key={item.label} label={item.label} value={item.value} mono copy />
            ))}
          </div>
        </details>
      </section>
      {checkup && (
        <section className="ap-card" aria-label="Kết quả kiểm tra">
          <div className="ap-device-heading">
            <h2>Kiểm tra · {fmtTime(checkup.at)}</h2>
            <Button size="small" type="text" onClick={() => setCheckup(null)}>
              Ẩn
            </Button>
          </div>
          {checkup.items.map((item) => (
            <div className="ap-check" key={item.label}>
              {item.level === 'ok' ? (
                <CheckCircleFilled className="ap-ok" />
              ) : item.level === 'warn' ? (
                <ExclamationCircleFilled className="ap-warn" />
              ) : (
                <CloseCircleFilled className="ap-fail" />
              )}
              <span>{item.label}</span>
              <span title={item.detail} tabIndex={0}>
                {item.detail}
              </span>
            </div>
          ))}
        </section>
      )}
      <section className="ap-card" aria-labelledby="registration-heading">
        <h2 id="registration-heading">Đăng ký trạm làm việc</h2>
        <Form
          form={form}
          layout="vertical"
          size="small"
          className="ap-form"
          disabled={busy}
          onFinish={save}
        >
          <div className="ap-selectors">
            <Form.Item name="factory" label="Nhà máy">
              <Select
                placeholder="Chọn nhà máy"
                allowClear
                showSearch
                optionFilterProp="label"
                loading={loading || operation === 'sync'}
                options={factories.map((item) => ({ value: item._id, label: item.name }))}
                notFoundContent="Chưa có danh sách nhà máy"
              />
            </Form.Item>
            <Form.Item name="part" label="Bộ phận">
              <Select
                placeholder="Chọn bộ phận"
                allowClear
                showSearch
                optionFilterProp="label"
                loading={loading || operation === 'sync'}
                options={parts.map((item) => ({ value: item._id, label: item.name }))}
                notFoundContent="Chưa có danh sách bộ phận"
              />
            </Form.Item>
          </div>
          <Form.Item
            name="username"
            label="Người sử dụng"
            rules={[
              { required: true, whitespace: true, message: 'Vui lòng nhập tên người dùng!' },
              { max: 100, message: 'Tối đa 100 ký tự' }
            ]}
          >
            <Input placeholder="Nhập tên người sử dụng thiết bị" autoComplete="off" />
          </Form.Item>
          <Button
            type="primary"
            htmlType="submit"
            block
            icon={<CloudUploadOutlined />}
            loading={operation === 'save'}
            disabled={busy || !usable}
          >
            Lưu & Đẩy thông tin
          </Button>
        </Form>
        <div className="ap-actions">
          <Button
            icon={<SyncOutlined />}
            loading={operation === 'sync'}
            disabled={busy}
            onClick={() => void sync()}
          >
            Đồng bộ
          </Button>
          <Tooltip title="Lấy lại thông tin đã đăng ký theo MAC; không xóa cấu hình">
            <Button
              icon={<CloudDownloadOutlined />}
              loading={operation === 'recover'}
              disabled={busy || !usable}
              onClick={() => void recover()}
            >
              Khôi phục
            </Button>
          </Tooltip>
        </div>
        {!loading && !usable && (
          <p className="ap-muted">
            Agent chưa sẵn sàng. Có thể nhập trước thông tin rồi đồng bộ lại.
          </p>
        )}
        {operation && (
          <p className="ap-progress" role="status">
            {
              {
                save: 'Đang lưu và đẩy thông tin…',
                sync: 'Đang đồng bộ cấu hình…',
                recover: 'Đang lấy lại thông tin đăng ký…',
                check: 'Đang kiểm tra…',
                refresh: 'Đang làm mới…'
              }[operation]
            }
          </p>
        )}
        {feedback && (
          <Alert
            className="ap-feedback"
            type={feedback.type}
            showIcon
            title={feedback.text}
            role={feedback.type === 'error' ? 'alert' : 'status'}
          />
        )}
      </section>
    </main>
  )
}
