import { Button, Skeleton, Tooltip } from 'antd';
import { ReloadOutlined } from '@ant-design/icons';
import useLanguage from '@/locale/useLanguage';
import { isDeviceOnline } from '@/utils/deviceStatus';
import { formatDateTime, formatRelative, EMPTY } from '@/utils/format';

/*
  Building blocks for monitoring screens. Styling lives in style/partials/monitor.css (md-*).
  Tones: success | warning | danger | info | neutral.
*/

export function PageHeader({ title, subtitle, actions, meta }) {
  return (
    <div className="md-page-header">
      <div>
        <h1 className="md-page-header__title">{title}</h1>
        {subtitle && <p className="md-page-header__subtitle">{subtitle}</p>}
      </div>
      <div className="md-page-header__actions">
        {meta && <span className="md-page-header__meta">{meta}</span>}
        {actions}
      </div>
    </div>
  );
}

export function Panel({ title, hint, extra, children, flush = false, className = '', bodyClassName = '' }) {
  return (
    <section className={`md-panel ${className}`}>
      {(title || extra) && (
        <header className="md-panel__header">
          <div>
            {title && <h2 className="md-panel__title">{title}</h2>}
            {hint && <div className="md-panel__hint">{hint}</div>}
          </div>
          {extra}
        </header>
      )}
      <div className={`${flush ? 'md-panel__body--flush' : 'md-panel__body'} ${bodyClassName}`}>{children}</div>
    </section>
  );
}

/** A KPI. `value` null/undefined renders "—" (unknown), never 0. */
export function StatTile({ label, value, unit, hint, tone = 'neutral', onClick, loading }) {
  const Tag = onClick ? 'button' : 'div';
  const missing = value === null || value === undefined || value === '';
  return (
    <Tag type={onClick ? 'button' : undefined} className={`md-stat md-stat--${tone}`} onClick={onClick}>
      <span className="md-stat__label">{label}</span>
      {loading ? (
        <Skeleton.Input active size="small" style={{ width: 64, height: 30 }} />
      ) : (
        <span className="md-stat__value">
          {missing ? <span className="md-empty-value">{EMPTY}</span> : value}
          {!missing && unit && <span className="md-stat__unit">{unit}</span>}
        </span>
      )}
      {hint && <span className="md-stat__hint">{hint}</span>}
    </Tag>
  );
}

export function StatusBadge({ tone = 'neutral', plain = false, children, title }) {
  return (
    <span className={`md-status md-status--${tone}${plain ? ' md-status--plain' : ''}`} title={title}>
      {children}
    </span>
  );
}

/** Online/offline with the heartbeat age, using the shared online rule. */
export function DeviceStatus({ isOnline, lastSeen, showLastSeen = true }) {
  const translate = useLanguage();
  const online = isDeviceOnline(isOnline, lastSeen);
  return (
    <div className="md-cell-stack">
      <StatusBadge tone={online ? 'success' : 'neutral'} plain title={formatDateTime(lastSeen)}>
        {online ? translate('online') : translate('offline')}
      </StatusBadge>
      {showLastSeen && <span className="md-faint">{formatRelative(lastSeen)}</span>}
    </div>
  );
}

/** Loading / error / empty handling around a block of content. */
export function DataState({ loading, error, empty, emptyText, onRetry, rows = 3, children }) {
  const translate = useLanguage();
  if (loading && !children) return <Skeleton active paragraph={{ rows }} title={false} />;
  if (error) {
    return (
      <div className="md-state" role="alert">
        <span>
          {translate('could_not_load_data')}: {error}
        </span>
        {onRetry && (
          <Button size="small" icon={<ReloadOutlined />} onClick={onRetry}>
            {translate('retry')}
          </Button>
        )}
      </div>
    );
  }
  if (loading) return <Skeleton active paragraph={{ rows }} title={false} />;
  if (empty) return <div className="md-state">{emptyText || translate('no_data_collected')}</div>;
  return children;
}

/** Horizontal stacked bar; segments with value 0 are skipped. */
export function Meter({ segments, label }) {
  const total = segments.reduce((sum, s) => sum + (s.value || 0), 0);
  return (
    <div className="md-meter" role="img" aria-label={label}>
      {total > 0 &&
        segments
          .filter((s) => s.value > 0)
          .map((s) => (
            <Tooltip key={s.key} title={`${s.label}: ${s.value}`}>
              <div className={`md-meter__seg--${s.tone}`} style={{ width: `${(s.value / total) * 100}%` }} />
            </Tooltip>
          ))}
    </div>
  );
}

export function Legend({ items }) {
  return (
    <div className="md-legend">
      {items.map((item) => (
        <span className="md-legend__item" key={item.key}>
          <span className={`md-legend__swatch md-meter__seg--${item.tone}`} />
          {item.label}
          <strong className="md-num">{item.value}</strong>
        </span>
      ))}
    </div>
  );
}

/**
 * Ranked list with a share bar. `max` is the denominator for the bar (e.g. fleet size), so bars
 * are comparable across lists. `onSelect(item)` makes rows clickable.
 */
export function RankedList({ items, max, onSelect, valueSuffix = '' }) {
  return (
    <ol className="md-ranked">
      {items.map((item) => {
        const share = max > 0 ? Math.min(100, (item.value / max) * 100) : 0;
        const clickable = Boolean(onSelect);
        return (
          <li
            key={item.key}
            className={`md-ranked__item${clickable ? ' md-ranked__item--action' : ''}`}
            onClick={clickable ? () => onSelect(item) : undefined}
            onKeyDown={clickable ? (e) => e.key === 'Enter' && onSelect(item) : undefined}
            tabIndex={clickable ? 0 : undefined}
            role={clickable ? 'button' : undefined}
          >
            <span className="md-ranked__name" title={typeof item.name === 'string' ? item.name : undefined}>
              {item.name}
            </span>
            <span className="md-ranked__value">
              {item.value}
              {valueSuffix}
              {max > 0 && <span className="md-faint"> · {share.toFixed(0)}%</span>}
            </span>
            <div className="md-meter">
              <div className="md-meter__seg--primary" style={{ width: `${share}%` }} />
            </div>
          </li>
        );
      })}
    </ol>
  );
}

export function RefreshButton({ onClick, loading }) {
  const translate = useLanguage();
  return (
    <Button icon={<ReloadOutlined />} onClick={onClick} loading={loading}>
      {translate('refresh')}
    </Button>
  );
}

export function UpdatedAt({ value }) {
  const translate = useLanguage();
  if (!value) return null;
  return (
    <span className="md-page-header__meta">
      {translate('updated')} {formatDateTime(value)}
    </span>
  );
}
