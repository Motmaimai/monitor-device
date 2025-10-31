import React, { useEffect, useState } from 'react';
import { Button, Image, Input, List, Space, Table } from 'antd';
import { request } from '@/request';
import useLanguage from '@/locale/useLanguage';
import { SearchOutlined } from '@ant-design/icons';
import { Link } from 'react-router-dom';
import iconSoftware from '@/utils/iconSoftware';
import defaultIcon from '@/style/images/softwareIcons/default.png';

export default function SoftwareList() {
  const translate = useLanguage();
  const [dataSource, setDataSource] = useState();
  const [searchText, setSearchText] = useState('');
  const [searchedColumn, setSearchedColumn] = useState('');

  useEffect(() => {
    request.get({ entity: 'device/software-device' }).then((res) => {
      const data = res.result.map((x, i) => {
        return {
          ...x,
          key: i,
        };
      });
      setDataSource(data);
    });
  }, []);

  const getColumnSearchProps = (dataIndex) => ({
    filterDropdown: ({ setSelectedKeys, selectedKeys, confirm, clearFilters }) => (
      <div style={{ padding: 8 }}>
        <Input
          id="search-input"
          placeholder={`${translate('search')} ${dataIndex}`}
          value={selectedKeys[0]}
          onChange={(e) => setSelectedKeys(e.target.value ? [e.target.value] : [])}
          onPressEnter={() => handleSearch(selectedKeys, confirm, dataIndex)}
          style={{ marginBottom: 8, display: 'block' }}
        />
        <Space>
          <Button
            type="primary"
            onClick={() => handleSearch(selectedKeys, confirm, dataIndex)}
            icon={<SearchOutlined />}
            size="small"
            style={{ width: 90 }}
          >
            {translate('search')}
          </Button>
          <Button onClick={() => handleReset(clearFilters)} size="small" style={{ width: 90 }}>
            {translate('reset')}
          </Button>
        </Space>
      </div>
    ),
    filterIcon: (filtered) => (
      <SearchOutlined style={{ color: filtered ? '#1890ff' : undefined }} />
    ),
    onFilter: (value, record) =>
      record[dataIndex].toString().toLowerCase().includes(value.toLowerCase()),
    onFilterDropdownOpenChange: (visible) => {
      if (visible) {
        setTimeout(() => document.getElementById('search-input').select(), 100);
      }
    },
    render: (text) => text.toUpperCase(),
  });

  const handleSearch = (selectedKeys, confirm, dataIndex) => {
    confirm();
    setSearchText(selectedKeys[0]);
    setSearchedColumn(dataIndex);
  };

  const handleReset = (clearFilters) => {
    clearFilters();
    setSearchText('');
  };

  const columns = [
    {
      title: translate('icon'),
      dataIndex: 'icon',
      key: 'icon',
      width: 50,
      render: (_, record) => {
        console.log(record);

        const icon = iconSoftware.find((x) =>
          record.name.includes(x.appName.toLocaleLowerCase())
        )?.icon;
        if (icon) {
          return <Image preview={false} width={50} src={icon} />;
        } else {
          return <Image preview={false} width={50} src={defaultIcon} />;
        }
      },
    },
    {
      title: translate('name'),
      dataIndex: 'name',
      ...getColumnSearchProps('name'),
    },
    {
      title: translate('samples'),
      dataIndex: 'samples',
      key: 'samples',
      render: (record) => {
        let html = [];
        record.forEach((element) => {
          html.push(<p style={{ margin: '0px' }}>{element}</p>);
        });
        return <>{html}</>;
      },
    },
    {
      title: translate('count'),
      dataIndex: 'count',
      key: 'count',
    },
  ];

  return (
    <>
      <Table
        columns={columns}
        dataSource={dataSource}
        pagination={{
          defaultPageSize: 20,
          showSizeChanger: true,
          pageSizeOptions: ['20', '50', '100'],
        }}
        expandable={{
          expandedRowRender: (record) => (
            <>
              <List
                size="small"
                dataSource={record.devices}
                renderItem={(item) => (
                  <List.Item>
                    <Link to={`/device/read/${item.deviceId}`}>{item.hostname}</Link>
                  </List.Item>
                )}
              />
            </>
          ),
          rowExpandable: (record) => record.name !== 'Not Expandable',
        }}
      />
    </>
  );
}
