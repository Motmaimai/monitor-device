import React from 'react';

import useLanguage from '@/locale/useLanguage';
import SoftwareDevicePanelModule from '@/modules/SoftwareDevicePanelModule';
export default function SoftwareDevice() {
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
    PANEL_TITLE: translate('software_check'),
    DATATABLE_TITLE: translate('software_check_list'),
    ADD_NEW_ENTITY: translate('add_new_software_check'),
    ENTITY_NAME: translate('software_check'),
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
  return <SoftwareDevicePanelModule />;
}
