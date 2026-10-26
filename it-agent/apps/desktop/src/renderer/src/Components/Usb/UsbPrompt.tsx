import { useEffect, useState } from 'react'
import { Modal, Descriptions, Typography, message } from 'antd'
import { UsbOutlined, WarningOutlined } from '@ant-design/icons'
import type { UsbPromptInfo } from '@shared/ipc'
import { agent } from '../../lib/api'

const { Paragraph, Text } = Typography

/**
 * Prompt shown when the agent reports an unauthorized USB device. The device is
 * ALREADY blocked by the agent; this only lets the user ask for approval. Choosing
 * "Không cho phép" simply closes the prompt — the device stays blocked either way.
 * The renderer can never change enforcement.
 */
export default function UsbPrompt(): React.JSX.Element {
  const [info, setInfo] = useState<UsbPromptInfo | null>(null)
  const [submitting, setSubmitting] = useState(false)

  useEffect(() => {
    // onUsbPrompt may be absent if the preload is older than this renderer.
    return agent.onUsbPrompt?.((next) => setInfo(next))
  }, [])

  const close = (): void => {
    if (!submitting) setInfo(null)
  }

  const sendRequest = async (): Promise<void> => {
    if (!info) return
    setSubmitting(true)
    try {
      const res = await agent.requestUsb(info.usbId)
      if (res.ok) {
        message.success('Đã gửi yêu cầu. Thiết bị vẫn bị chặn cho tới khi quản trị viên phê duyệt.')
        setInfo(null)
      } else {
        message.error(res.error.message || 'Gửi yêu cầu thất bại.')
      }
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <Modal
      open={!!info}
      title={
        <span>
          <WarningOutlined style={{ color: '#faad14', marginRight: 8 }} />
          Thiết bị USB chưa được cấp quyền
        </span>
      }
      onCancel={close}
      okText="Gửi yêu cầu đăng ký"
      cancelText="Không cho phép"
      confirmLoading={submitting}
      onOk={sendRequest}
      maskClosable={false}
    >
      {info && (
        <>
          <Paragraph type="secondary">
            Phát hiện thiết bị USB chưa được cấp quyền sử dụng trên máy tính này. Thiết bị đang bị chặn.
            Bạn có muốn gửi yêu cầu đăng ký sử dụng không?
          </Paragraph>
          <Descriptions column={1} size="small" bordered>
            <Descriptions.Item label={<span><UsbOutlined /> Thiết bị</span>}>
              <Text strong>{info.name}</Text>
            </Descriptions.Item>
            <Descriptions.Item label="Nhà sản xuất">{info.manufacturer || '—'}</Descriptions.Item>
            <Descriptions.Item label="Serial Number">{info.serial || '— (không có)'}</Descriptions.Item>
            <Descriptions.Item label="Máy tính">{info.computer || '—'}</Descriptions.Item>
          </Descriptions>
        </>
      )}
    </Modal>
  )
}
