import {
  SettingOutlined,
  FileImageOutlined,
  DesktopOutlined,
  CalendarOutlined,
  UserOutlined,
  MailOutlined,
} from '@ant-design/icons';
import { Link, useSearchParams } from 'react-router-dom';
import SettingsWorkspace from '@/components/SettingsWorkspace';
import GeneralSettings from './GeneralSettings';
import CompanyLogoSettings from './CompanyLogoSettings';
import ToolClientSettings from './ToolClientSettings';
import CronSettings from './CronSetting';
import EmailSettings from './EmailSettings';
import { useSelector } from 'react-redux';
import { selectCurrentAdmin } from '@/redux/auth/selectors';
import useLanguage from '@/locale/useLanguage';
export default function Settings() {
  const t = useLanguage();
  const [params, setParams] = useSearchParams();
  const admin = useSelector(selectCurrentAdmin);
  const sections = [
    {
      key: 'general',
      label: t('General Settings'),
      description: t('workspace_general_description'),
      icon: <SettingOutlined />,
      content: <GeneralSettings />,
    },
    {
      key: 'branding',
      label: t('Company Logo'),
      description: t('workspace_logo_description'),
      icon: <FileImageOutlined />,
      content: <CompanyLogoSettings />,
    },
    {
      key: 'client',
      label: t('Client Settings'),
      description: t('workspace_client_description'),
      icon: <DesktopOutlined />,
      content: <ToolClientSettings />,
    },
    {
      key: 'backup',
      label: t('workspace_backup_label'),
      description: t('workspace_backup_description'),
      icon: <CalendarOutlined />,
      content: <CronSettings />,
    },
  ];
  if (['admin', 'staffAdmin'].includes(admin?.role))
    sections.push({
      key: 'email',
      label: 'Email notifications',
      description: 'SMTP & SoftwareCheck alerts',
      icon: <MailOutlined />,
      content: <EmailSettings />,
    });
  const active = sections.find((section) => section.key === params.get('tab')) || sections[0];
  return (
    <SettingsWorkspace
      title={t('app_settings')}
      subtitle={t('workspace_settings_subtitle')}
      icon={<SettingOutlined />}
      sections={sections}
      active={active.key}
      onChange={(tab) => setParams({ tab })}
      footer={
        <Link to="/profile">
          <UserOutlined /> {t('profile_settings')}
        </Link>
      }
    >
      <div key={active.key}>{active.content}</div>
    </SettingsWorkspace>
  );
}
