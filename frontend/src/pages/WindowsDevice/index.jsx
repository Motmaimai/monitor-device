import React from 'react';

import useLanguage from '@/locale/useLanguage';
import WindowsDevicePanelModule from '@/modules/WindowsDevicePanelModule';
export default function WindowsDevice() {
  const translate = useLanguage();
  const entity = 'windows-check';
  const searchConfig = {
    displayLabels: ['identify'],
    searchFields: 'identify',
    outputValue: '_id',
  };

  const entityDisplayLabels = ['identify'];

  const dataTableColumns = [
    {
      title: translate('identify'),
      dataIndex: 'identify',
    },
  ];

  const readColumns = [
    {
      title: translate('identify'),
      dataIndex: 'identify',
    },
  ];

  const Labels = {
    PANEL_TITLE: translate('windows_device'),
    DATATABLE_TITLE: translate('windows_device_list'),
    ADD_NEW_ENTITY: translate('add_new_windows_device'),
    ENTITY_NAME: translate('windows_device'),
    CREATE_ENTITY: translate('save'),
    UPDATE_ENTITY: translate('update'),
  };

  const configPage = {
    entity,
    ...Labels,
  };
  const config = {
    ...configPage,
    readColumns,
    dataTableColumns,
    searchConfig,
    entityDisplayLabels,
  };
  return <WindowsDevicePanelModule />;
}
