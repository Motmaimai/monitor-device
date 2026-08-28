import React from 'react';

import useLanguage from '@/locale/useLanguage';
import CrudModule from '@/modules/CrudModule/CrudModule';
import UsbWhileListForm from '@/forms/UsbWhileListForm';

export default function UsbWhileList() {
  const translate = useLanguage();
  const entity = 'usb-while-list';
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
      title: translate('keywords'),
      dataIndex: 'keywords',
      render: (data) => {
        let text = [];
        if (!data) return '';
        data.forEach((element) => {
          text.push(`${element.tag}, `);
        });
        return text;
      },
    },
    {
      title: translate('excludes') || 'Excludes', // Cột mới hiển thị danh sách ngoại trừ
      dataIndex: 'excludes',
      render: (data) => {
        let text = [];
        if (!data) return '';
        data.forEach((element) => {
          text.push(`${element.tag}, `);
        });
        return text;
      },
    },
    {
      title: translate('note'),
      dataIndex: 'note',
    },
  ];

  const readColumns = [
    {
      title: translate('identify'),
      dataIndex: 'identify',
    },
  ];

  const Labels = {
    PANEL_TITLE: translate('usb_while_list'),
    DATATABLE_TITLE: translate('usb_while_list_list'),
    ADD_NEW_ENTITY: translate('add_new_usb_while_list'),
    ENTITY_NAME: translate('usb_while_list'),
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
      createForm={<UsbWhileListForm />}
      updateForm={<UsbWhileListForm isUpdateForm={true} />}
      // searchForm={<SoftwareCheckSearchForm />}
      config={config}
    />
  );
}