import React from 'react';

import useLanguage from '@/locale/useLanguage';
import CrudModule from '@/modules/CrudModule/CrudModule';
import SoftwareCheckForm from '@/forms/SoftwareCheckForm';
export default function SoftwareCheck() {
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
    {
      title: translate('is_check'),
      dataIndex: 'is_check',
      render: (text) => {
        return text ? translate('is_check') : translate('not_check');
      },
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
  return (
    <CrudModule
      createForm={<SoftwareCheckForm />}
      updateForm={<SoftwareCheckForm isUpdateForm={true} />}
      config={config}
    />
  );
}
