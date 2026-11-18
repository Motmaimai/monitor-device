import { useProfileContext } from '@/context/profileContext';
import { EditOutlined, LockOutlined, UserOutlined } from '@ant-design/icons';
import { Avatar, Button, Space, Tag } from 'antd';
import { useSelector } from 'react-redux';
import { selectCurrentAdmin } from '@/redux/auth/selectors';
import useLanguage from '@/locale/useLanguage';
import { BASE_URL } from '@/config/serverApiConfig';
export default function AdminInfo() {
  const t = useLanguage(),
    user = useSelector(selectCurrentAdmin);
  const { profileContextAction } = useProfileContext();
  const fullname =
    [user?.name, user?.surname].filter(Boolean).join(' ') || user?.username || t('user');
  return (
    <section className="settings-panel">
      <div className="settings-panel-heading">
        <div>
          <h2>{t('workspace_personal_information')}</h2>
          <p>{t('workspace_account_description')}</p>
        </div>
        <Button
          type="primary"
          icon={<EditOutlined />}
          onClick={() => profileContextAction.updatePanel.open()}
        >
          {t('edit')}
        </Button>
      </div>
      <div className="profile-identity">
        <Avatar
          size={88}
          src={user?.photo ? BASE_URL + user.photo : undefined}
          icon={!fullname ? <UserOutlined /> : undefined}
          style={{ background: 'var(--md-info-soft)', color: 'var(--md-primary)', fontSize: 30 }}
        >
          {fullname.slice(0, 1).toUpperCase()}
        </Avatar>
        <div>
          <h2>{fullname}</h2>
          <p>{user?.email || '-'}</p>
          <Tag color="blue">{user?.role || '-'}</Tag>
        </div>
      </div>
      <div className="settings-panel-body">
        <div className="profile-fields">
          {[
            ['first_name', user?.name],
            ['last_name', user?.surname],
            ['email', user?.email],
            ['username', user?.username],
          ].map(([label, value]) => (
            <div className="profile-field" key={label}>
              <span>{t(label)}</span>
              <strong>{value || '-'}</strong>
            </div>
          ))}
        </div>
      </div>
      <div className="settings-form-footer">
        <span className="settings-form-hint">
          <LockOutlined /> {t('workspace_role_managed')}
        </span>
        <Space>
          <Button icon={<LockOutlined />} onClick={() => profileContextAction.modal.open()}>
            {t('Update Password')}
          </Button>
        </Space>
      </div>
    </section>
  );
}
