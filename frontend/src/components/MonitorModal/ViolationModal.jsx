import { useEffect, useMemo, useState } from 'react';
import { Modal, Table, Tag, Tooltip, Button, Popconfirm, Input, Space, Typography, message } from 'antd';
import {
  SafetyCertificateOutlined,
  WarningOutlined,
  CheckCircleOutlined,
} from '@ant-design/icons';
import useLanguage from '@/locale/useLanguage';
import { useMonitorContext } from '@/context/monitor';
import { request } from '@/request';

const { Text } = Typography;

// Nhãn + màu cho mức độ vi phạm (enum của SoftwareCheck giữ nguyên chính tả "_rick").
const RISK = {
  critical: { color: 'volcano', key: 'risk_critical' },
  high_rick: { color: 'red', key: 'risk_high' },
  medium_rick: { color: 'orange', key: 'risk_medium' },
  low_rick: { color: 'gold', key: 'risk_low' },
  undefined_rick: { color: 'default', key: 'risk_undefined' },
  none: { color: 'default', key: 'risk_none' },
};

export default function ViolationModal() {
  const translate = useLanguage();
  const { state, monitorContextAction } = useMonitorContext();
  const { violationModal } = state;
  const { modalViolation } = monitorContextAction;

  const [rows, setRows] = useState([]);
  const [deviceId, setDeviceId] = useState(null);
  const [deviceName, setDeviceName] = useState('');
  const [onChanged, setOnChanged] = useState(null);
  const [submitting, setSubmitting] = useState(null); // identify đang xử lý
  const [noteDraft, setNoteDraft] = useState('');

  useEffect(() => {
    if (violationModal.isOpen && violationModal.action?.data) {
      const data = violationModal.action.data;
      // Hỗ trợ cả payload mới ({deviceId, violations,...}) lẫn mảng cũ (nếu còn nơi gọi).
      if (Array.isArray(data)) {
        setRows(data);
        setDeviceId(null);
        setDeviceName('');
        setOnChanged(null);
      } else {
        setRows(data.violations || []);
        setDeviceId(data.deviceId || null);
        setDeviceName(data.deviceName || '');
        // lưu callback dưới dạng hàm (tránh bị React gọi như updater)
        setOnChanged(() => data.onChanged || null);
      }
    }
  }, [violationModal]);

  const handleClose = () => modalViolation.close();

  const counts = useMemo(() => {
    const licensed = rows.filter((r) => r.isLicensed).length;
    return { total: rows.length, licensed, violating: rows.length - licensed };
  }, [rows]);

  const applyResult = (result) => {
    if (Array.isArray(result)) setRows(result);
    if (typeof onChanged === 'function') onChanged();
  };

  const handleLicense = async (record, note) => {
    if (!deviceId) return;
    setSubmitting(record.identify);
    try {
      const res = await request.post({
        entity: `/device/license-software/${deviceId}`,
        jsonData: { identify: record.identify, softwareCheckId: record.softwareCheckId, appName: record.appName, note: note || '' },
      });
      if (res?.success) {
        applyResult(res.result);
        message.success(translate('license_saved'));
      } else {
        message.error(res?.message || translate('action_failed'));
      }
    } finally {
      setSubmitting(null);
      setNoteDraft('');
    }
  };

  const handleUnlicense = async (record) => {
    if (!deviceId) return;
    setSubmitting(record.identify);
    try {
      const res = await request.post({
        entity: `/device/unlicense-software/${deviceId}`,
        jsonData: { identify: record.identify, softwareCheckId: record.softwareCheckId },
      });
      if (res?.success) {
        applyResult(res.result);
        message.success(translate('license_removed'));
      } else {
        message.error(res?.message || translate('action_failed'));
      }
    } finally {
      setSubmitting(null);
    }
  };

  const columns = [
    {
      title: translate('app_name'),
      dataIndex: 'appName',
      key: 'appName',
      render: (name, record) => (
        <Space size={6}>
          {record.isLicensed && <SafetyCertificateOutlined style={{ color: '#52c41a' }} />}
          <Text strong>{name}</Text>
        </Space>
      ),
    },
    {
      title: translate('identify'),
      dataIndex: 'identify',
      key: 'identify',
      render: (v) => <Text type="secondary">{v}</Text>,
    },
    {
      title: 'Bằng chứng nhận diện',
      key: 'match',
      render: (_, record) => record.match ? (
        <Tooltip title={<div>
          <div>{record.match.evidence?.rawName}</div>
          <div>{record.match.evidence?.publisher}</div>
          <div>{record.match.evidence?.identifier}</div>
          <div>{record.match.evidence?.version}</div>
          <div>Độ tin cậy theo quy tắc; không phải xác suất hoặc chứng nhận bản quyền.</div>
        </div>}>
          <Tag color={record.match.confidence === 'HIGH' ? 'blue' : 'gold'}>
            {(record.match.matchedBy || []).join(' + ')}
          </Tag>
        </Tooltip>
      ) : '—',
    },
    {
      title: translate('level_violation'),
      dataIndex: 'levelViolation',
      key: 'levelViolation',
      align: 'center',
      render: (level) => {
        const meta = RISK[level] || RISK.none;
        return <Tag color={meta.color}>{translate(meta.key)}</Tag>;
      },
    },
    {
      title: translate('status'),
      key: 'status',
      align: 'center',
      render: (_, record) =>
        record.isLicensed ? (
          <Tooltip
            title={
              <div>
                <div>
                  {translate('licensed_by')}: {record.license?.approvedBy || '—'}
                </div>
                {record.license?.approvedAt && (
                  <div>
                    {translate('licensed_at')}:{' '}
                    {new Date(record.license.approvedAt).toLocaleString()}
                  </div>
                )}
                {record.license?.note && (
                  <div>
                    {translate('note')}: {record.license.note}
                  </div>
                )}
              </div>
            }
          >
            <Tag icon={<CheckCircleOutlined />} color="success">
              {translate('licensed')}
            </Tag>
          </Tooltip>
        ) : (
          <Tag icon={<WarningOutlined />} color="error">
            {translate('in_violation')}
          </Tag>
        ),
    },
    {
      title: translate('action'),
      key: 'action',
      align: 'center',
      render: (_, record) => {
        if (!deviceId) return null; // payload cũ không có deviceId → không cho thao tác
        const loading = submitting === record.identify;
        return record.isLicensed ? (
          <Popconfirm
            title={translate('confirm_remove_license')}
            okText={translate('remove_license')}
            okButtonProps={{ danger: true }}
            cancelText={translate('cancel')}
            onConfirm={() => handleUnlicense(record)}
          >
            <Button size="small" danger type="link" loading={loading}>
              {translate('remove_license')}
            </Button>
          </Popconfirm>
        ) : (
          <Popconfirm
            icon={<SafetyCertificateOutlined style={{ color: '#52c41a' }} />}
            title={translate('mark_licensed')}
            description={
              <div style={{ maxWidth: 260 }}>
                <div style={{ marginBottom: 6 }}>
                  {translate('confirm_mark_licensed').replace('{app}', record.appName)}
                </div>
                <Input
                  placeholder={translate('license_note_placeholder')}
                  value={noteDraft}
                  onChange={(e) => setNoteDraft(e.target.value)}
                  maxLength={200}
                />
              </div>
            }
            okText={translate('mark_licensed')}
            cancelText={translate('cancel')}
            onOpenChange={(open) => {
              if (open) setNoteDraft('');
            }}
            onConfirm={() => handleLicense(record, noteDraft)}
          >
            <Button size="small" type="primary" ghost loading={loading}>
              {translate('mark_licensed')}
            </Button>
          </Popconfirm>
        );
      },
    },
  ];

  return (
    <Modal
      width={880}
      title={
        <Space direction="vertical" size={0}>
          <span>{translate('list_software_violation')}</span>
          {deviceName && (
            <Text type="secondary" style={{ fontSize: 13, fontWeight: 400 }}>
              {deviceName}
            </Text>
          )}
        </Space>
      }
      open={violationModal.isOpen}
      onCancel={handleClose}
      footer={<Button onClick={handleClose}>{translate('close')}</Button>}
    >
      <Space style={{ marginBottom: 12 }} size={16} wrap>
        <Text>
          {translate('total')}: <Text strong>{counts.total}</Text>
        </Text>
        <Text type="danger">
          {translate('in_violation')}: <Text strong>{counts.violating}</Text>
        </Text>
        <Text style={{ color: '#52c41a' }}>
          {translate('licensed')}: <Text strong>{counts.licensed}</Text>
        </Text>
      </Space>
      <Table
        size="small"
        rowKey={(record) => record.identify || record.appName}
        dataSource={rows}
        columns={columns}
        pagination={{ pageSize: 10, hideOnSinglePage: true }}
        locale={{ emptyText: translate('no_violations') }}
        scroll={{ x: 'max-content' }}
      />
    </Modal>
  );
}
