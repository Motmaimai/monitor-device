import { useDispatch, useSelector } from 'react-redux';
import SetingsSection from '../components/SetingsSection';
import UpdateSettingModule from '../components/UpdateSettingModule';
import CronSettingForm from './forms/CronSettingForm';
import useLanguage from '@/locale/useLanguage';

export default function CronSettingsModule({ config }) {
  const translate = useLanguage();

  return (
    <UpdateSettingModule config={config}>
      <SetingsSection title={translate('cron_setting')} description={translate('cron_setting')}>
        <CronSettingForm />
      </SetingsSection>
    </UpdateSettingModule>
  );
}
