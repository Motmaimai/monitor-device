import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  UserOutlined,
  SafetyOutlined,
  SettingOutlined,
  LockOutlined,
  LogoutOutlined,
} from '@ant-design/icons';
import { Button } from 'antd';
import { useProfileContext } from '@/context/profileContext';
import ProfileLayout from '@/layout/ProfileLayout';
import SettingsWorkspace from '@/components/SettingsWorkspace';
import Profile from './components/Profile';
import useLanguage from '@/locale/useLanguage';
function ProfileWorkspace({ config }) {
  const navigate = useNavigate();
  const t = useLanguage(),
    [params, setParams] = useSearchParams();
  const { profileContextAction } = useProfileContext();
  const active = params.get('tab') === 'security' ? 'security' : 'account';
  const sections = [
    {
      key: 'account',
      label: t('workspace_account'),
      description: t('workspace_account_description'),
      icon: <UserOutlined />,
    },
    {
      key: 'security',
      label: t('workspace_security'),
      description: t('workspace_security_description'),
      icon: <SafetyOutlined />,
    },
  ];
  return (
    <SettingsWorkspace
      title={t('profile_settings')}
      subtitle={t('workspace_profile_subtitle')}
      icon={<UserOutlined />}
      sections={sections}
      active={active}
      onChange={(tab) => {
        profileContextAction.updatePanel.close();
        setParams({ tab });
      }}
      footer={
        <Link to="/settings">
          <SettingOutlined /> {t('app_settings')}
        </Link>
      }
    >
      {active === 'account' ? (
        <Profile config={config} />
      ) : (
        <>
          <section className="settings-panel">
            <div className="settings-panel-heading">
              <div>
                <h2>{t('workspace_security')}</h2>
                <p>{t('workspace_security_description')}</p>
              </div>
            </div>
            <div className="settings-panel-body">
              <div className="profile-security-card">
                <span className="profile-security-icon">
                  <LockOutlined />
                </span>
                <div>
                  <h3>{t('Update Password')}</h3>
                  <p>{t('workspace_password_hint')}</p>
                  <Button
                    type="primary"
                    icon={<LockOutlined />}
                    onClick={() => profileContextAction.modal.open()}
                  >
                    {t('Update Password')}
                  </Button>
                </div>
              </div>
            </div>
          </section>
          <section className="settings-panel">
            <div className="settings-panel-body">
              <div className="profile-security-card">
                <span className="profile-security-icon">
                  <LogoutOutlined />
                </span>
                <div>
                  <h3>{t('workspace_session')}</h3>
                  <p>{t('workspace_session_hint')}</p>
                  <Button icon={<LogoutOutlined />} onClick={() => navigate('/logout')}>
                    {t('logout')}
                  </Button>
                </div>
              </div>
            </div>
          </section>
          <Profile config={config} passwordOnly />
        </>
      )}
    </SettingsWorkspace>
  );
}
export default function ProfileModule({ config }) {
  return (
    <ProfileLayout>
      <ProfileWorkspace config={config} />
    </ProfileLayout>
  );
}
