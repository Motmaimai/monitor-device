import useLanguage from '@/locale/useLanguage';
import CrudModule from '@/modules/CrudModule/CrudModule';
import SoftwareCheckForm from '@/forms/SoftwareCheckForm';
import { Select, Switch } from 'antd';
import { useDispatch } from 'react-redux';
import { monitor } from '@/redux/monitor/actions';
import SoftwareCheckSearchForm from '@/forms/SoftwareCheckSearchForm';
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
      dataIndex: 'isCheck',
      render: (_, record) => {
        return <SwitchIsCheck data={record} />;
      },
    },
    {
      title: translate('level_violation'),
      dataIndex: 'levelViolation',
      render: (_, record) => {
        return <LevelViolation data={record} />;
      },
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
      title: 'Điều kiện nhận diện',
      key: 'evidenceRules',
      render: (_, record) => <div>
        {['publishers', 'identifiers', 'productUrls'].map((field) => record[field]?.length ? (
          <div key={field}>{field}: {record[field].map((v) => v.tag).join(', ')}</div>
        ) : null)}
        {(record.versionMin || record.versionMax) && <div>Version: {record.versionMin || '*'} – {record.versionMax || '*'}</div>}
      </div>,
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
      searchForm={<SoftwareCheckSearchForm />}
      config={config}
    />
  );
}

function SwitchIsCheck({ data }) {
  const dispatch = useDispatch();
  const onChange = (checked) => {
    dispatch(
      monitor.update({ entity: 'software-check', id: data._id, jsonData: { isCheck: checked } })
    );
  };
  return <Switch defaultChecked={data.isCheck} onChange={onChange} />;
}

function LevelViolation({ data }) {
  const translate = useLanguage();
  const dispatch = useDispatch();
  const onChange = (value) => {
    dispatch(
      monitor.update({
        entity: 'software-check',
        id: data._id,
        jsonData: { levelViolation: value },
      })
    );
  };
  return (
    <Select
      defaultValue={data.levelViolation}
      style={{ width: 120 }}
      onChange={onChange}
      options={[
        { value: 'none', label: translate('none') },
        { value: 'low_rick', label: translate('low_rick') },
        { value: 'medium_rick', label: translate('medium_rick') },
        { value: 'high_rick', label: translate('high_rick') },
        { value: 'critical', label: translate('critical') },
        { value: 'undefined_rick', label: translate('undefined_rick') },
      ]}
    />
  );
}
