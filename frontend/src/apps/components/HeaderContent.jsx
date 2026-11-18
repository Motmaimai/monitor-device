import { useSelector } from 'react-redux';
import { Link, useNavigate } from 'react-router-dom';
import { Avatar, Dropdown, Layout, Switch, Tag, Tooltip } from 'antd';
import {
  SettingOutlined,
  LogoutOutlined,
  AppstoreOutlined,
  UserOutlined,
  SafetyOutlined,
} from '@ant-design/icons';
import { selectCurrentAdmin } from '@/redux/auth/selectors';
import { BASE_URL } from '@/config/serverApiConfig';
import useLanguage from '@/locale/useLanguage';
import SelectLanguage from '@/components/SelectLanguage';
import { useAppContext } from '@/context/appContext';
import '@/components/SettingsWorkspace/style.css';
export default function HeaderContent() {
  const user = useSelector(selectCurrentAdmin),
    navigate = useNavigate();
  const { appContextAction, state } = useAppContext(),
    t = useLanguage();
  const photo = user?.photo ? BASE_URL + user.photo : undefined;
  const fullname =
    [user?.name, user?.surname].filter(Boolean).join(' ') || user?.username || t('user');
  const avatar = (
    <Avatar
      src={photo}
      size={36}
      style={{ background: 'var(--md-info-soft)', color: 'var(--md-primary)' }}
    >
      {fullname.slice(0, 1).toUpperCase()}
    </Avatar>
  );
  const items = [
    {
      key: 'identity',
      disabled: true,
      label: (
        <div className="settings-account-summary">
          {avatar}
          <div>
            <strong>{fullname}</strong>
            <small>{user?.email}</small>
            <Tag>{user?.role}</Tag>
          </div>
        </div>
      ),
    },
    { type: 'divider' },
    {
      key: 'profile',
      icon: <UserOutlined />,
      label: <Link to="/profile">{t('profile_settings')}</Link>,
    },
    {
      key: 'security',
      icon: <SafetyOutlined />,
      label: <Link to="/profile?tab=security">{t('workspace_security')}</Link>,
    },
    {
      key: 'settings',
      icon: <SettingOutlined />,
      label: <Link to="/settings">{t('app_settings')}</Link>,
    },
    { type: 'divider' },
    {
      key: 'logout',
      danger: true,
      icon: <LogoutOutlined />,
      label: <Link to="/logout">{t('logout')}</Link>,
    },
  ];
  return (
    <Layout.Header className="header-menu">
      <div className="header-left">
        <Switch
          checkedChildren={t('light')}
          unCheckedChildren={t('dark')}
          checked={state.theme === 'LIGHT'}
          onChange={(light) =>
            light ? appContextAction.theme.light() : appContextAction.theme.dark()
          }
        />
      </div>
      <div className="header-right">
        <SelectLanguage />
        <Tooltip title={t('app_settings')}>
          <button
            className="settings-avatar-trigger"
            type="button"
            aria-label={t('app_settings')}
            onClick={() => navigate('/settings')}
          >
            <Avatar icon={<AppstoreOutlined />} size={36} />
          </button>
        </Tooltip>
        <Dropdown
          menu={{ items }}
          trigger={['click']}
          placement="bottomRight"
          overlayClassName="settings-account-dropdown"
        >
          <button
            className="settings-avatar-trigger"
            type="button"
            aria-label={t('profile_settings')}
          >
            {avatar}
          </button>
        </Dropdown>
      </div>
    </Layout.Header>
  );
}
