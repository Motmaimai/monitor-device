import React from 'react';

import useLanguage from '@/locale/useLanguage';
import OfficeDevicePanelModule from '@/modules/OfficeDevicePanelModule';
export default function OfficeDevice() {
  const translate = useLanguage();
  const entity = 'software-check';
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
    PANEL_TITLE: translate('office_device'),
    DATATABLE_TITLE: translate('office_device_list'),
    ADD_NEW_ENTITY: translate('add_new_office_device'),
    ENTITY_NAME: translate('office_device'),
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
  return <OfficeDevicePanelModule />;
}
