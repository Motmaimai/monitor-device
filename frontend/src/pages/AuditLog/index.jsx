import React from 'react';

import useLanguage from '@/locale/useLanguage';
import CrudModule from '@/modules/CrudModule/CrudModule';
import { formatDatetime } from '@/utils/helpers';

export default function AuditLog() {
  const translate = useLanguage();
  const entity = 'audit-log';
  const searchConfig = {
    displayLabels: ['name'],
    searchFields: 'name',
    outputValue: '_id',
  };

  const entityDisplayLabels = ['name'];

  const dataTableColumns = [
    {
      title: translate('timestamp'),
      dataIndex: 'timestamp',
      render: (text) => {
        return formatDatetime(text);
      },
    },
    {
      title: translate('user'),
      children: [
        {
          title: translate('name'),
          dataIndex: ['user', 'name'],
        },
        {
          title: translate('username'),
          dataIndex: ['user', 'username'],
        },
        {
          title: translate('role'),
          dataIndex: ['user', 'role'],
        },
      ],
    },
    {
      title: translate('request'),
      children: [
        {
          title: translate('method'),
          dataIndex: ['request', 'method'],
        },
        {
          title: translate('path'),
          dataIndex: ['request', 'path'],
        },
        {
          title: translate('ip'),
          dataIndex: ['request', 'ip'],
        },
        {
          title: translate('userAgent'),
          dataIndex: ['request', 'userAgent'],
        },
      ],
    },
  ];

  const readColumns = [];

  const Labels = {
    PANEL_TITLE: translate('audit_log'),
    DATATABLE_TITLE: translate('audit_log_list'),
    // ADD_NEW_ENTITY: translate('add_new_audit_log'),
    ENTITY_NAME: translate('audit_log'),
    CREATE_ENTITY: translate('save'),
    UPDATE_ENTITY: translate('update'),
  };

  const configPage = {
    entity,
    ...Labels,
    actionButton: false,
  };

  const config = {
    ...configPage,
    readColumns,
    dataTableColumns,
    searchConfig,
    entityDisplayLabels,
  };

  return <CrudModule config={config} />;
}
