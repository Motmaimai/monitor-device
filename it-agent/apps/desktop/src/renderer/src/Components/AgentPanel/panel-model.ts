import type { StaticInfo, AgentOverview, UpdateStatus } from '@shared/ipc'
export function defaultNic(si: StaticInfo | null): { ip4?: string; mac?: string } {
  const nics = si?.networkInterfaces ?? []
  const nic =
    nics.find((n) => n.default && n.ip4) || nics.find((n) => n.ip4 && !n.internal) || nics[0]
  return { ip4: nic?.ip4, mac: nic?.mac }
}

export function windowsLabel(si: StaticInfo | null): string {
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
export function connectionOf(ov: AgentOverview | null): Conn {
  if (!ov) return { ok: false, color: 'default', label: 'Đang kiểm tra…' }
  if (ov.api.ok) {
    const backend = ov.api.data.backend
    const failed =
      !!backend.lastErrorAt &&
      (!backend.lastSuccessAt ||
        Date.parse(backend.lastErrorAt) > Date.parse(backend.lastSuccessAt))
    if (failed)
      return {
        ok: false,
        color: 'red',
        label: 'Lỗi kết nối máy chủ',
        detail: backend.lastError || undefined
      }
    const connected = ov.eventsConnected && !!backend.lastSuccessAt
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

export function fmtTime(iso?: string | null): string | null {
  if (!iso) return null
  const d = new Date(iso)
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleString('vi-VN')
}

export type CheckLevel = 'ok' | 'warn' | 'fail'
interface CheckItem {
  label: string
  level: CheckLevel
  detail: string
}
export interface CheckupResult {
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
      return {
        label,
        level: 'warn',
        detail: st.state === 'checking' ? 'Đang kiểm tra…' : 'Chưa kiểm tra'
      }
  }
}

/** Builds the checkup list from data already loaded; no extra requests. */
export function buildCheckup(ov: AgentOverview, upd: UpdateStatus | null): CheckupResult {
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

export const LEVEL_MARK: Record<CheckLevel, string> = { ok: 'OK', warn: 'CẢNH BÁO', fail: 'LỖI' }
