import { useEffect, useMemo, useState } from 'react';
import { Modal } from 'antd';
import { SettingsDraftContext } from './draft';
import { Link } from 'react-router-dom';
import { ArrowLeftOutlined, RightOutlined } from '@ant-design/icons';
import useLanguage from '@/locale/useLanguage';
import './style.css';
export default function SettingsWorkspace({
  title,
  subtitle,
  icon,
  sections,
  active,
  onChange,
  children,
  footer,
}) {
  const t = useLanguage();
  const [dirty, setDirty] = useState(false);
  const draft = useMemo(() => ({ setDirty }), []);
  useEffect(() => {
    if (!dirty) return;
    const handler = (event) => {
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', handler);
    return () => window.removeEventListener('beforeunload', handler);
  }, [dirty]);
  const select = (key) => {
    if (key === active) return;
    const change = () => {
      setDirty(false);
      onChange(key);
    };
    if (dirty)
      Modal.confirm({
        title: t('workspace_unsaved_title'),
        content: t('workspace_unsaved_description'),
        okText: t('workspace_discard'),
        cancelText: t('workspace_keep_editing'),
        onOk: change,
      });
    else change();
  };
  return (
    <SettingsDraftContext.Provider value={draft}>
      <div className="settings-workspace">
        <header className="settings-workspace-header">
          <div className="settings-workspace-heading">
            <span className="settings-workspace-icon">{icon}</span>
            <div>
              <span className="settings-eyebrow">{t('workspace_preferences')}</span>
              <h1>{title}</h1>
              <p>{subtitle}</p>
            </div>
          </div>
          <Link className="settings-back-link" to="/">
            <ArrowLeftOutlined /> {t('workspace_dashboard')}
          </Link>
        </header>
        <div className="settings-workspace-layout">
          <aside className="settings-sidebar">
            <div className="settings-sidebar-label">{t('workspace_navigation')}</div>
            <nav aria-label={title}>
              {sections.map((section) => (
                <button
                  key={section.key}
                  type="button"
                  className={`settings-nav-item ${active === section.key ? 'is-active' : ''}`}
                  aria-current={active === section.key ? 'page' : undefined}
                  onClick={() => select(section.key)}
                >
                  <span className="settings-nav-icon">{section.icon}</span>
                  <span>
                    <strong>{section.label}</strong>
                    <small>{section.description}</small>
                  </span>
                  <RightOutlined className="settings-nav-chevron" />
                </button>
              ))}
            </nav>
            {footer && <div className="settings-sidebar-footer">{footer}</div>}
          </aside>
          <div className="settings-workspace-content">{children}</div>
        </div>
      </div>
    </SettingsDraftContext.Provider>
  );
}
