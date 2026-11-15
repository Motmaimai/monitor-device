import { Link } from 'react-router-dom';
import { Space } from 'antd';
import { EMPTY } from '@/utils/format';

/**
 * One device line shared by every inventory page: a link to the device monitor
 * page plus its location/user context. `extra` lets a page append page-specific,
 * server-provided facts (a service status, an office key, a windows diagnostic)
 * without this component ever inventing them.
 */
export function DeviceLine({ item, extra }) {
  const loc = [item?.factory, item?.part].filter(Boolean).join(' / ');
  return (
    <div className="md-inv-device">
      <Space size={6} wrap style={{ minWidth: 0 }}>
        <Link to={`/device/monitor/${item?.deviceId}`} className="md-inv-device__link">
          <strong>{item?.hostname || EMPTY}</strong>
          {item?.ip4 ? <span className="md-faint"> · {item.ip4}</span> : null}
        </Link>
        {loc ? <span className="md-faint">{loc}</span> : null}
        {item?.username ? <span className="md-faint">· {item.username}</span> : null}
      </Space>
      {extra ? <span className="md-inv-device__extra">{extra}</span> : null}
    </div>
  );
}
