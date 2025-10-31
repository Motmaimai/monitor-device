import { useDispatch, useSelector } from 'react-redux';
import SetingsSection from '../components/SetingsSection';
import UpdateSettingModule from '../components/UpdateSettingModule';
import ClientToolSettingForm from './forms/ClientToolSettingForm';
import useLanguage from '@/locale/useLanguage';

export default function ToolClientSettingsModule({ config }) {
  const translate = useLanguage();

  return (
    <UpdateSettingModule config={config}>
      <SetingsSection
        title={translate('client-password')}
        description={translate('client-password')}
      >
        <ClientToolSettingForm />
      </SetingsSection>
    </UpdateSettingModule>
  );
}
