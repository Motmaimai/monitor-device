import { useSelector } from 'react-redux';
import { FileImageOutlined } from '@ant-design/icons';
import { Avatar } from 'antd';
import { selectAppSettings } from '@/redux/settings/selectors';
import { BASE_URL } from '@/config/serverApiConfig';
import SettingsImageUpload from '@/components/SettingsWorkspace/ImageUpload';
import useLanguage from '@/locale/useLanguage';
export default function AppSettingForm() {
  const t = useLanguage(),
    settings = useSelector(selectAppSettings);
  return (
    <>
      <div className="settings-current-logo">
        <Avatar
          shape="square"
          size={80}
          src={settings?.company_logo ? BASE_URL + settings.company_logo : undefined}
          icon={<FileImageOutlined />}
        />
        <div>
          <strong>{t('workspace_current_logo')}</strong>
          <span className="settings-muted">{t('workspace_logo_hint')}</span>
        </div>
      </div>
      <SettingsImageUpload maxMB={5} svg required />
    </>
  );
}
