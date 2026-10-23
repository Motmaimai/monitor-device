import { Button } from 'antd';
import { DownloadOutlined } from '@ant-design/icons';
import useLanguage from '@/locale/useLanguage';
import { DOWNLOAD_BASE_URL } from '@/config/serverApiConfig';
import { Panel, StatusBadge } from '@/components/Monitor';
import { formatDateTime, formatRelative, EMPTY } from '@/utils/format';

const DeviceHeaderCard = ({ device }) => {
  const entity = 'device';
  const translate = useLanguage();

  const handleDownload = () => {
    window.open(`${DOWNLOAD_BASE_URL}${entity}/${entity}-${device._id}.pdf`, '_blank');
  };

  return (
    <Panel>
      <div className="md-page-header" style={{ marginBottom: 12 }}>
        <div>
          <h2 className="md-page-header__title">{device.name || EMPTY}</h2>
          <p className="md-page-header__subtitle">
            {device.username || EMPTY} · {device.factory || EMPTY} / {device.part || EMPTY}
          </p>
        </div>
        <div className="md-page-header__actions">
          <StatusBadge tone={device.online ? 'success' : 'neutral'}>
            {device.online ? translate('online') : translate('offline')}
          </StatusBadge>
          <StatusBadge tone={device.violation ? 'danger' : 'success'}>
            {device.violation ? translate('violation') : translate('no_violation')}
          </StatusBadge>
          {device.changed && <StatusBadge tone="info">{translate('change_window')}</StatusBadge>}
          <Button icon={<DownloadOutlined />} onClick={handleDownload}>
            {translate('download_pdf')}
          </Button>
        </div>
      </div>
      <dl className="md-kv">
        <dt>{translate('ip4')}</dt>
        <dd className="md-mono">{device.ip || EMPTY}</dd>
        <dt>{translate('mac')}</dt>
        <dd className="md-mono">{device.mac ? device.mac.toUpperCase() : EMPTY}</dd>
        <dt>{translate('windows')}</dt>
        <dd>{device.os || EMPTY}</dd>
        <dt>{translate('model')}</dt>
        <dd>{device.model || EMPTY}</dd>
        <dt>{translate('version')}</dt>
        <dd className="md-mono">{device.version || EMPTY}</dd>
        <dt>{translate('last_heartbeat')}</dt>
        <dd>
          {formatDateTime(device.lastSeen)} <span className="md-faint">({formatRelative(device.lastSeen)})</span>
        </dd>
        <dt>{translate('last_inventory_upload')}</dt>
        <dd>{formatDateTime(device.updated)}</dd>
      </dl>
    </Panel>
  );
};

export default DeviceHeaderCard;
