import { useState } from 'react';
import { Modal, Table, Tag } from 'antd';
import useLanguage from '@/locale/useLanguage';
import DistributionList from './components/DistributionList';

export default function TopInstalledOffice({ source }) {
  const translate = useLanguage();
  const { data, loading, error, reload } = source;
  const [selectedOffice, setSelectedOffice] = useState(null);

  const deviceColumns = [
    { title: translate('hostname'), dataIndex: 'hostname', render: (text) => text || '—' },
    {
      title: translate('ip4'),
      dataIndex: 'ip4',
      render: (ip) => <span className="md-mono">{ip || '—'}</span>,
    },
    { title: translate('username'), dataIndex: 'username', render: (text) => text || '—' },
    {
      title: `${translate('factory')} / ${translate('part')}`,
      key: 'factoryPart',
      render: (_, record) => `${record.factory || '—'} / ${record.part || '—'}`,
    },
    {
      title: translate('office_key'),
      dataIndex: 'last5Key',
      render: (key) => (key ? <span className="md-mono">…{key}</span> : '—'),
    },
  ];

  const items = (data?.list || []).map((item) => ({
    key: item.officeName,
    name: (
      <>
        {item.officeName}
        {/KMS/i.test(item.officeName) && (
          <Tag color="error" style={{ marginInlineStart: 6 }}>
            KMS
          </Tag>
        )}
      </>
    ),
    value: item.total,
    raw: item,
  }));

  return (
    <>
      <DistributionList
        title={translate('top_installed_office')}
        hint={translate('click_row_for_devices')}
        loading={loading && !data}
        error={error}
        onRetry={reload}
        max={data?.total}
        items={items}
        onSelect={(item) => setSelectedOffice(item.raw)}
      />
      <Modal
        title={`${translate('devices_with')}: ${selectedOffice?.officeName || ''}`}
        open={Boolean(selectedOffice)}
        onCancel={() => setSelectedOffice(null)}
        footer={null}
        width={860}
      >
        <Table
          className="md-table"
          dataSource={selectedOffice?.devices || []}
          columns={deviceColumns}
          rowKey={(row) => `${row.deviceId}-${row.last5Key || ''}`}
          pagination={{ pageSize: 20 }}
          size="small"
        />
      </Modal>
    </>
  );
}
