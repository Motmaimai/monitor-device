import React from 'react';

import useLanguage from '@/locale/useLanguage';
import CrudModule from '@/modules/CrudModule/CrudModule';
import PartForm from '@/forms/PartForm';

export default function Part() {
  const translate = useLanguage();
  const entity = 'part';
  const searchConfig = {
    displayLabels: ['name'],
    searchFields: 'name',
    outputValue: '_id',
  };

  const entityDisplayLabels = ['name'];

  const dataTableColumns = [
    {
      title: translate('factory'),
      dataIndex: ['factory', 'name'],
    },
    {
      title: translate('name'),
      dataIndex: 'name',
    },
  ];

  const readColumns = [
    {
      title: translate('title'),
      dataIndex: 'title',
    },
  ];

  const Labels = {
    PANEL_TITLE: translate('part'),
    DATATABLE_TITLE: translate('part_list'),
    ADD_NEW_ENTITY: translate('add_new_part'),
    ENTITY_NAME: translate('part'),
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
      createForm={<PartForm />}
      updateForm={<PartForm isUpdateForm={true} />}
      config={config}
    />
  );
}
