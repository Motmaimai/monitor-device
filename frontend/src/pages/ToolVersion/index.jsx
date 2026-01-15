import React from 'react';

import useLanguage from '@/locale/useLanguage';
import CrudModule from '@/modules/CrudModule/CrudModule';
import ToolVersionForm from '@/forms/ToolVersionForm';
import { BASE_URL } from '@/config/serverApiConfig';
import { Button } from 'antd';
import { DownloadOutlined } from '@ant-design/icons';

export default function ToolVersion() {
  const translate = useLanguage();
  const entity = 'tool-version';
  const searchConfig = {
    displayLabels: ['title'],
    searchFields: 'title',
    outputValue: '_id',
  };

  const entityDisplayLabels = ['title'];

  const dataTableColumns = [
    {
      title: translate('title'),
      dataIndex: 'title',
    },
    {
      title: translate('version'),
      dataIndex: 'version',
    },
    {
      title: translate('note'),
      dataIndex: 'note',
    },
    {
      title: translate('file'),
      dataIndex: 'file',
      render: (data) => {
        return {
          props: {
            style: {
              width: '60px',
            },
          },
          children: (
            <Button
              onClick={() => {
                window.open(`${BASE_URL}${data}`, '_blank');
              }}
              type="primary"
              icon={<DownloadOutlined />}
            >
              {translate('download')}
            </Button>
          ),
        };
      },
    },
    {
      title: translate('windows'),
      dataIndex: 'windows',
    },
  ];

  const readColumns = [
    {
      title: translate('title'),
      dataIndex: 'title',
    },
  ];

  const Labels = {
    PANEL_TITLE: translate('tool_version'),
    DATATABLE_TITLE: translate('tool_version_list'),
    ADD_NEW_ENTITY: translate('add_new_tool_version'),
    ENTITY_NAME: translate('tool_version'),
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
      createForm={<ToolVersionForm />}
      updateForm={<ToolVersionForm isUpdateForm={true} />}
      config={config}
      withUpload={true}
    />
  );
}
