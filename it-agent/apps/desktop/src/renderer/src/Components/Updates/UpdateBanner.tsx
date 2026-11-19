import { useEffect, useRef, useState } from 'react'
import { Alert, Button, Progress } from 'antd'
import { DownloadOutlined, ExportOutlined, ReloadOutlined } from '@ant-design/icons'
import type { UpdateStatus } from '@shared/ipc'
import { sysapi, updater } from '../../lib/api'

export default function UpdateBanner(): React.JSX.Element | null {
  const [status, setStatus] = useState<UpdateStatus | null>(null)
  const initialStatus = useRef<Promise<UpdateStatus> | null>(null)
  const receivedEvent = useRef(false)

  useEffect(() => {
    let active = true
    initialStatus.current ??= updater.getStatus()
    initialStatus.current
      .then((value) => {
        if (active && !receivedEvent.current) setStatus(value)
      })
      .catch(() => {})
    const off = updater.onStatus((value) => {
      receivedEvent.current = true
      if (active) setStatus(value)
    })
    return () => {
      active = false
      off()
    }
  }, [])

  if (!status) return null
  const { state, version } = status
  const label = version ? `v${version}` : ''

  if (state === 'error') {
    return (
      <Alert
        className="update-banner"
        type="error"
        showIcon
        closable
        message="Không kiểm tra được bản cập nhật"
        description={status.error ?? 'Có lỗi khi kiểm tra bản cập nhật.'}
      />
    )
  }

  // Platforms that can detect an update but not install one, currently macOS.
  // Showing the usual progress bar here would sit at zero forever, because
  // nothing is downloading and nothing is going to.
  if (state === 'available' && status.manualDownload) {
    return (
      <Alert
        className="update-banner"
        type="info"
        showIcon
        closable
        icon={<DownloadOutlined />}
        message={`Có bản cập nhật ${label}`}
        description="Nền tảng này chưa hỗ trợ cài đặt tự động. Tải phiên bản mới từ trang phát hành."
        action={
          <Button
            size="small"
            type="primary"
            icon={<ExportOutlined />}
            onClick={() => {
              sysapi.openExternal(status.releaseUrl).catch(() => {})
            }}
          >
            Mở trang phát hành
          </Button>
        }
      />
    )
  }

  if (state === 'available' || state === 'downloading') {
    return (
      <Alert
        className="update-banner"
        type="info"
        showIcon
        icon={<DownloadOutlined />}
        message={`Đang tải bản cập nhật ${label}`}
        description={<Progress percent={status.percent} size="small" status="active" />}
      />
    )
  }

  if (state === 'downloaded') {
    return (
      <Alert
        className="update-banner"
        type="success"
        showIcon
        message={`Bản cập nhật ${label} đã sẵn sàng`}
        description="Khởi động lại IT Tracking Tool để áp dụng phiên bản mới."
        action={
          <Button
            size="small"
            type="primary"
            icon={<ReloadOutlined />}
            onClick={() => updater.installNow()}
          >
            Khởi động lại và cài đặt
          </Button>
        }
      />
    )
  }

  return null
}
