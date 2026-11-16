import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Card,
  Table,
  Tag,
  Button,
  Input,
  Segmented,
  Drawer,
  Descriptions,
  Modal,
  Space,
  Typography,
  message,
  Row,
  Col,
} from 'antd';
import {
  ReloadOutlined,
  SearchOutlined,
  UsbOutlined,
  CheckCircleOutlined,
  CloseCircleOutlined,
  StopOutlined,
} from '@ant-design/icons';
import { request } from '@/request';
import { PageHeader } from '@/components/Monitor';

const { Text, Paragraph } = Typography;
const ENTITY = 'usb-while-list';
const PAGE_SIZE = 20;

// Server decision (status) and agent reality (enforcement.state) are shown as
// two separate columns on purpose — "approved" is not "actually blocked/allowed".
const STATUS_META = {
  pending: { color: 'gold', label: 'Chờ duyệt' },
  approved: { color: 'green', label: 'Đã duyệt' },
  rejected: { color: 'red', label: 'Từ chối' },
  revoked: { color: 'volcano', label: 'Đã thu hồi' },
};
const ENFORCE_META = {
  DISCOVERED: { color: 'default', label: 'Chưa áp dụng' },
  APPLYING: { color: 'processing', label: 'Đang áp dụng' },
  APPLIED: { color: 'success', label: 'Đã áp dụng' },
  ENFORCEMENT_FAILED: { color: 'error', label: 'Lỗi áp dụng' },
};

const hex = (n) =>
  typeof n === 'number' && Number.isFinite(n) ? `0x${n.toString(16).toUpperCase().padStart(4, '0')}` : '—';

// The backend populates `device` with real computer info (username / MAC / IPv4 / hostname).
// Fall back gracefully if it is still a raw id (old data) or the device was removed.
const defaultNic = (device) => {
  const nics = Array.isArray(device?.networkInterfaces) ? device.networkInterfaces : [];
  return nics.find((n) => n?.default && n?.ip4) || nics.find((n) => n?.ip4 && !n?.internal) || {};
};
const deviceInfo = (device) => {
  if (!device || typeof device !== 'object') return { id: device || '', username: '', hostname: '', mac: '', ip4: '' };
  const nic = defaultNic(device);
  return {
    id: device._id || '',
    username: device.info?.username || '',
    hostname: device.osInfo?.hostname || '',
    mac: device.primaryMac || nic.mac || '',
    ip4: nic.ip4 || '',
  };
};
const computerLabel = (device) => {
  const i = deviceInfo(device);
  return i.username || i.hostname || i.ip4 || i.mac || i.id || '—';
};

function StatCard({ title, value, color }) {
  return (
    <Card size="small" variant="borderless" style={{ background: 'rgba(148,163,184,0.06)' }}>
      <Text type="secondary" style={{ fontSize: 12 }}>
        {title}
      </Text>
      <div style={{ fontSize: 26, fontWeight: 700, color: color || 'inherit' }}>{value ?? '—'}</div>
    </Card>
  );
}

export default function UsbWhileList() {
  const [overview, setOverview] = useState(null);
  const [rows, setRows] = useState([]);
  const [pagination, setPagination] = useState({ current: 1, pageSize: PAGE_SIZE, total: 0 });
  const [loading, setLoading] = useState(false);
  const [statusFilter, setStatusFilter] = useState('pending');
  const [q, setQ] = useState('');
  const [detail, setDetail] = useState(null); // selected row for the drawer
  const [acting, setActing] = useState(false);

  const loadOverview = useCallback(() => {
    request.get({ entity: `${ENTITY}/overview` }).then((res) => {
      if (res?.success) setOverview(res.result);
    });
  }, []);

  const loadRows = useCallback(
    (page = 1) => {
      setLoading(true);
      const options = { page, items: PAGE_SIZE };
      if (statusFilter !== 'all') options.status = statusFilter;
      if (q.trim()) options.name = q.trim();
      request
        .list({ entity: ENTITY, options })
        .then((res) => {
          // list returns 203 + result:[] when empty; always reflect the server result
          // so switching to an empty filter clears the table instead of keeping stale rows.
          setRows(Array.isArray(res?.result) ? res.result : []);
          setPagination({
            current: res?.pagination?.page || page,
            pageSize: PAGE_SIZE,
            total: res?.pagination?.count || 0,
          });
        })
        .finally(() => setLoading(false));
    },
    [statusFilter, q]
  );

  useEffect(() => {
    loadOverview();
  }, [loadOverview]);
  useEffect(() => {
    loadRows(1);
  }, [loadRows]);

  const refresh = () => {
    loadOverview();
    loadRows(pagination.current);
    if (detail) {
      // refresh the open drawer row from the server
      request.get({ entity: `${ENTITY}/read/${detail._id}` }).then((res) => {
        if (res?.success) setDetail(res.result);
      });
    }
  };

  // approve / reject / revoke share a confirm + reason modal
  const act = (row, action) => {
    const titles = {
      approve: 'Phê duyệt thiết bị USB',
      reject: 'Từ chối yêu cầu',
      revoke: 'Thu hồi quyền đã cấp',
      restore: 'Khôi phục quyền truy cập',
    };
    // "restore" re-approves a previously revoked device (undo an accidental revoke).
    const endpoint = action === 'restore' ? 'approve' : action;
    const isGrant = action === 'approve' || action === 'restore';
    let reason = '';
    Modal.confirm({
      title: titles[action],
      icon: null,
      content: (
        <div>
          <Paragraph type="secondary" style={{ marginBottom: 8 }}>
            {row.name} — SN: {row.serialNumber || '—'} — Máy: {computerLabel(row.device)}
          </Paragraph>
          {isGrant && (
            <Paragraph type="warning" style={{ fontSize: 12 }}>
              Phê duyệt chỉ là quyết định trên máy chủ. Thiết bị chỉ thực sự dùng được khi agent áp
              dụng chính sách thành công (trạng thái “Đã áp dụng”).
            </Paragraph>
          )}
          {isGrant && (row.identityConfidence && row.identityConfidence !== 'VERIFIED') && (
            <Paragraph type="danger" style={{ fontSize: 12 }}>
              ⚠ Thiết bị này KHÔNG có định danh vật lý chắc chắn (thiếu serial thật). Theo chính sách
              bảo mật (strict), agent sẽ KHÔNG cho phép ở runtime dù được duyệt — vì không thể phân
              biệt với các USB khác cùng model. Chỉ USB có serial thật mới cấp phép được theo thiết bị.
            </Paragraph>
          )}
          <Input.TextArea
            rows={3}
            placeholder="Lý do (tùy chọn)"
            maxLength={500}
            onChange={(e) => {
              reason = e.target.value;
            }}
          />
        </div>
      ),
      okText: titles[action],
      okButtonProps: { danger: !isGrant },
      cancelText: 'Hủy',
      onOk: async () => {
        setActing(true);
        try {
          const res = await request.post({ entity: `${ENTITY}/${endpoint}/${row._id}`, jsonData: { reason } });
          if (res?.success) {
            message.success(res.message || 'Thành công');
            refresh();
          } else {
            message.error(res?.message || 'Thao tác thất bại');
            throw new Error(res?.message);
          }
        } finally {
          setActing(false);
        }
      },
    });
  };

  const columns = useMemo(
    () => [
      {
        title: 'Thiết bị',
        dataIndex: 'name',
        render: (name, r) => (
          <Space direction="vertical" size={0}>
            <Text strong>{name || `USB ${hex(r.vendorId)}:${hex(r.productId)}`}</Text>
            <Text type="secondary" style={{ fontSize: 12 }}>
              {r.manufacturerName || r.productName || '—'}
            </Text>
          </Space>
        ),
      },
      { title: 'VID:PID', render: (_, r) => `${hex(r.vendorId)}:${hex(r.productId)}` },
      { title: 'Serial', dataIndex: 'serialNumber', render: (v) => v || '—' },
      {
        title: 'Định danh',
        dataIndex: 'identityConfidence',
        render: (v) => {
          const conf = v || '—';
          const map = {
            VERIFIED: { color: 'green', label: 'Chắc chắn' },
            AMBIGUOUS: { color: 'orange', label: 'Không chắc (thiếu serial)' },
            UNSUPPORTED: { color: 'red', label: 'Không hỗ trợ' },
          };
          const m = map[conf];
          return m ? <Tag color={m.color} title={conf}>{m.label}</Tag> : <Text type="secondary">—</Text>;
        },
      },
      {
        title: 'Máy tính',
        render: (_, r) => {
          const i = deviceInfo(r.device);
          return (
            <Space direction="vertical" size={0}>
              <Text strong>{i.username || i.hostname || <Text code>{i.id || '—'}</Text>}</Text>
              <Text type="secondary" style={{ fontSize: 12 }}>
                {[i.ip4, i.mac].filter(Boolean).join(' · ') || (i.hostname && i.username ? i.hostname : '—')}
              </Text>
            </Space>
          );
        },
      },
      { title: 'Người yêu cầu', render: (_, r) => r.requestedBy || r.requestedBySource || '—' },
      {
        title: 'Trạng thái (server)',
        dataIndex: 'status',
        render: (s) => {
          const m = STATUS_META[s] || { color: 'default', label: s };
          return <Tag color={m.color}>{m.label}</Tag>;
        },
      },
      {
        title: 'Enforcement (agent)',
        render: (_, r) => {
          const m = ENFORCE_META[r.enforcement?.state] || ENFORCE_META.DISCOVERED;
          return <Tag color={m.color}>{m.label}</Tag>;
        },
      },
      {
        title: '',
        fixed: 'right',
        render: (_, r) => (
          <Button size="small" onClick={() => setDetail(r)}>
            Chi tiết
          </Button>
        ),
      },
    ],
    []
  );

  return (
    <>
      <PageHeader
        title="USB Control — Quản lý & phê duyệt thiết bị USB"
        actions={
          <Button icon={<ReloadOutlined />} onClick={refresh} loading={loading}>
            Làm mới
          </Button>
        }
      />

      <Row gutter={[12, 12]} style={{ marginBottom: 16 }}>
        <Col xs={12} md={8} xl={4}>
          <StatCard title="Chờ duyệt" value={overview?.pending} color="#d4a017" />
        </Col>
        <Col xs={12} md={8} xl={4}>
          <StatCard title="Đã duyệt" value={overview?.approved} color="#52c41a" />
        </Col>
        <Col xs={12} md={8} xl={4}>
          <StatCard title="Từ chối" value={overview?.rejected} />
        </Col>
        <Col xs={12} md={8} xl={4}>
          <StatCard title="Đã thu hồi" value={overview?.revoked} />
        </Col>
        <Col xs={12} md={8} xl={4}>
          <StatCard title="Lỗi enforcement" value={overview?.enforcementFailed} color="#ff4d4f" />
        </Col>
        <Col xs={12} md={8} xl={4}>
          <StatCard title="Duyệt nhưng chưa áp dụng" value={overview?.approvedNotApplied} color="#d4a017" />
        </Col>
      </Row>

      <Card variant="borderless">
        <Space style={{ marginBottom: 12, flexWrap: 'wrap' }}>
          <Segmented
            value={statusFilter}
            onChange={setStatusFilter}
            options={[
              { label: 'Chờ duyệt', value: 'pending' },
              { label: 'Đã duyệt', value: 'approved' },
              { label: 'Từ chối', value: 'rejected' },
              { label: 'Thu hồi', value: 'revoked' },
              { label: 'Tất cả', value: 'all' },
            ]}
          />
          <Input
            allowClear
            prefix={<SearchOutlined />}
            placeholder="Tìm theo tên thiết bị"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            onPressEnter={() => loadRows(1)}
            style={{ width: 240 }}
          />
        </Space>
        <Table
          size="small"
          rowKey="_id"
          loading={loading}
          dataSource={rows}
          columns={columns}
          scroll={{ x: 'max-content' }}
          locale={{ emptyText: 'Không có thiết bị USB nào' }}
          pagination={{
            ...pagination,
            showSizeChanger: false,
            onChange: (page) => loadRows(page),
          }}
        />
      </Card>

      <Drawer
        width={520}
        open={!!detail}
        onClose={() => setDetail(null)}
        title={
          <Space>
            <UsbOutlined />
            {detail?.name || 'Chi tiết thiết bị USB'}
          </Space>
        }
        extra={
          detail && (
            <Space>
              {detail.status === 'pending' && (
                <>
                  <Button
                    type="primary"
                    icon={<CheckCircleOutlined />}
                    loading={acting}
                    onClick={() => act(detail, 'approve')}
                  >
                    Duyệt
                  </Button>
                  <Button danger icon={<CloseCircleOutlined />} loading={acting} onClick={() => act(detail, 'reject')}>
                    Từ chối
                  </Button>
                </>
              )}
              {detail.status === 'approved' && (
                <Button danger icon={<StopOutlined />} loading={acting} onClick={() => act(detail, 'revoke')}>
                  Thu hồi
                </Button>
              )}
              {detail.status === 'revoked' && (
                <Button
                  type="primary"
                  icon={<CheckCircleOutlined />}
                  loading={acting}
                  onClick={() => act(detail, 'restore')}
                >
                  Khôi phục quyền
                </Button>
              )}
            </Space>
          )
        }
      >
        {detail && (
          <Descriptions column={1} size="small" bordered>
            <Descriptions.Item label="Tên thiết bị">{detail.name || '—'}</Descriptions.Item>
            <Descriptions.Item label="Nhà sản xuất">{detail.manufacturerName || '—'}</Descriptions.Item>
            <Descriptions.Item label="Sản phẩm">{detail.productName || '—'}</Descriptions.Item>
            <Descriptions.Item label="Vendor ID (VID)">{hex(detail.vendorId)}</Descriptions.Item>
            <Descriptions.Item label="Product ID (PID)">{hex(detail.productId)}</Descriptions.Item>
            <Descriptions.Item label="Serial Number">{detail.serialNumber || '— (không có / không tin cậy)'}</Descriptions.Item>
            <Descriptions.Item label="USB ID (định danh)">
              <Text code>{detail.usbId}</Text>
            </Descriptions.Item>
            <Descriptions.Item label="Người dùng (Windows)">
              {deviceInfo(detail.device).username || '—'}
            </Descriptions.Item>
            <Descriptions.Item label="Tên máy (hostname)">
              {deviceInfo(detail.device).hostname || '—'}
            </Descriptions.Item>
            <Descriptions.Item label="Địa chỉ IP (IPv4)">
              {deviceInfo(detail.device).ip4 || '—'}
            </Descriptions.Item>
            <Descriptions.Item label="MAC">{deviceInfo(detail.device).mac || '—'}</Descriptions.Item>
            <Descriptions.Item label="Device ID">
              <Text code>{deviceInfo(detail.device).id || '—'}</Text>
            </Descriptions.Item>
            <Descriptions.Item label="Người yêu cầu">
              {detail.requestedBy || '—'}{' '}
              {detail.requestedBySource && <Tag>{detail.requestedBySource}</Tag>}
            </Descriptions.Item>
            <Descriptions.Item label="Thời điểm yêu cầu">
              {detail.requestedAt ? new Date(detail.requestedAt).toLocaleString() : '—'}
            </Descriptions.Item>
            <Descriptions.Item label="Trạng thái (server)">
              <Tag color={(STATUS_META[detail.status] || {}).color}>
                {(STATUS_META[detail.status] || {}).label || detail.status}
              </Tag>
            </Descriptions.Item>
            <Descriptions.Item label="Enforcement (agent)">
              <Tag color={(ENFORCE_META[detail.enforcement?.state] || ENFORCE_META.DISCOVERED).color}>
                {(ENFORCE_META[detail.enforcement?.state] || ENFORCE_META.DISCOVERED).label}
              </Tag>
            </Descriptions.Item>
            <Descriptions.Item label="Đồng bộ gần nhất">
              {detail.enforcement?.lastSyncAt ? new Date(detail.enforcement.lastSyncAt).toLocaleString() : '—'}
            </Descriptions.Item>
            {detail.enforcement?.error && (
              <Descriptions.Item label="Lỗi enforcement">
                <Text type="danger">{detail.enforcement.error}</Text>
              </Descriptions.Item>
            )}
            <Descriptions.Item label="Người quyết định">{detail.decidedByName || '—'}</Descriptions.Item>
            <Descriptions.Item label="Thời điểm quyết định">
              {detail.decidedAt ? new Date(detail.decidedAt).toLocaleString() : '—'}
            </Descriptions.Item>
            <Descriptions.Item label="Lý do">{detail.decisionReason || '—'}</Descriptions.Item>
          </Descriptions>
        )}
      </Drawer>
    </>
  );
}
