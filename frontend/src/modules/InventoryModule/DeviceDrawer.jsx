import { useMemo, useState } from 'react';
import { Drawer, Empty, Input, List } from 'antd';
import { SearchOutlined } from '@ant-design/icons';
import useLanguage from '@/locale/useLanguage';

/**
 * Right-side drawer that lists every device attached to one inventory group
 * (software / service / office / windows). The caller provides how to render a
 * single device row and how to produce its searchable text, so the drawer stays
 * generic and never invents fields it was not given.
 */
export default function DeviceDrawer({ open, onClose, title, subtitle, devices, renderDevice, searchText }) {
  const translate = useLanguage();
  const [needle, setNeedle] = useState('');

  const filtered = useMemo(() => {
    const list = Array.isArray(devices) ? devices : [];
    const q = needle.trim().toLowerCase();
    if (!q) return list;
    return list.filter((item) => (searchText ? searchText(item) : '').toLowerCase().includes(q));
  }, [devices, needle, searchText]);

  return (
    <Drawer
      title={title}
      placement="right"
      width={Math.min(520, typeof window !== 'undefined' ? window.innerWidth - 24 : 520)}
      open={open}
      onClose={onClose}
      destroyOnClose
    >
      {subtitle && <div className="md-faint" style={{ marginBottom: 10 }}>{subtitle}</div>}
      <Input
        allowClear
        prefix={<SearchOutlined />}
        placeholder={translate('search')}
        value={needle}
        onChange={(e) => setNeedle(e.target.value)}
        style={{ marginBottom: 12 }}
      />
      {filtered.length === 0 ? (
        <Empty description={translate('no_data_collected')} />
      ) : (
        <List
          size="small"
          dataSource={filtered}
          renderItem={(item) => <List.Item>{renderDevice(item)}</List.Item>}
          pagination={filtered.length > 50 ? { pageSize: 50, size: 'small' } : false}
        />
      )}
    </Drawer>
  );
}
