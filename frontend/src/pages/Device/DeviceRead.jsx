import useLanguage from '@/locale/useLanguage';
import ReadDeviceModule from '@/modules/DeviceModule/ReadDeviceModule';

export default function DeviceRead() {
  const translate = useLanguage();

  const entity = 'device';
  const Labels = {
    PANEL_TITLE: translate('device'),
    DATATABLE_TITLE: translate('device_list'),
    ADD_NEW_ENTITY: translate('add_new_device'),
    ENTITY_NAME: translate('device'),
    CREATE_ENTITY: translate('save'),
    UPDATE_ENTITY: translate('update'),
  };

  const configPage = {
    entity,
    ...Labels,
  };
  return <ReadDeviceModule config={configPage} />;
}
