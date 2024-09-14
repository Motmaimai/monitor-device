import React from 'react';

import useLanguage from '@/locale/useLanguage';
import CrudModule from '@/modules/CrudModule/CrudModule';
import FactoryForm from '@/forms/FactoryForm';

export default function FactoryVersion() {
  const translate = useLanguage();
  const entity = 'factory';
  const searchConfig = {
    displayLabels: ['name'],
    searchFields: 'name',
    outputValue: '_id',
  };

  const entityDisplayLabels = ['name'];

  const dataTableColumns = [
    {
      title: translate('name'),
      dataIndex: 'name',
    },
  ];

  const readColumns = [
    {
      title: translate('name'),
      dataIndex: 'name',
    },
  ];

  const Labels = {
    PANEL_TITLE: translate('factory'),
    DATATABLE_TITLE: translate('factory_list'),
    ADD_NEW_ENTITY: translate('add_new_factory'),
    ENTITY_NAME: translate('factory'),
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
      createForm={<FactoryForm />}
      updateForm={<FactoryForm isUpdateForm={true} />}
      config={config}
    />
  );
}
