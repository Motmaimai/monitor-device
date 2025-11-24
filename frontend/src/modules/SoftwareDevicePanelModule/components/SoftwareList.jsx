import React, { useEffect, useState } from 'react';
import { Button, Card, Col, Form, Image, Input, List, Row, Space } from 'antd';
import { request } from '@/request';
import useLanguage from '@/locale/useLanguage';
import { generate as uniqueId } from 'shortid';
import {
  ClearOutlined,
  DownloadOutlined,
  FileExcelOutlined,
  SearchOutlined,
  WindowsOutlined,
} from '@ant-design/icons';
import { Link } from 'react-router-dom';
import iconSoftware from '@/utils/iconSoftware';
import defaultIcon from '@/style/images/softwareIcons/default.png';
import { ProTable } from '@ant-design/pro-components';
import AutoCompleteAsync from '@/components/AutoCompleteAsync';
import { useSelector } from 'react-redux';
import { selectAuth } from '@/redux/auth/selectors';
import * as XLSX from 'xlsx';

export default function SoftwareList() {
  const { current: authCurrent } = useSelector(selectAuth);
  const translate = useLanguage();
  const [dataSource, setDataSource] = useState();
  const [totalSortWare, setTotalSortWare] = useState(0);
  const [totalDevice, setTotalDevice] = useState(0);
  const [options, setOptions] = useState({});
  const [loading, setLoading] = useState(true);
  const [form] = Form.useForm();
  const [disableFactory, setDisableFactory] = useState(false);
  const [disablePart, setDisablePart] = useState(false);

  const getData = () => {
    request.get({ entity: 'device/software-device' }).then((res) => {
      const data = res.result.map((x, i) => {
        return {
          ...x,
          key: i,
        };
      });
      setDataSource(data);
      setLoading(false);
    });
  };

  const handelExportExcel = () => {
    const data = dataSource.map((x) => {
      const ip = (x.devices || []).map((d) => `${d.hostname} - ${d.ip4}`).join('\n');

      return {
        name: x.name,
        publisher: x.publisher,
        identifiers: (x.identifiers || []).join(', '),
        samples: (x.samples || []).join(', '),
        devices: ip,
        count: (x.devices || []).length,
      };
    });

    const ws = XLSX.utils.json_to_sheet(data);
    const wb = XLSX.utils.book_new();

    // --- STYLE HEADER ---
    const headerCells = ['A1', 'B1', 'C1', 'D1', 'E1'];
    headerCells.forEach((cell) => {
      if (ws[cell]) {
        ws[cell].s = {
          font: { bold: true, color: { rgb: 'FFFFFF' }, sz: 12 },
          fill: { fgColor: { rgb: '4F81BD' } },
          alignment: { horizontal: 'center', vertical: 'center' },
          border: {
            top: { style: 'thin', color: { rgb: '000000' } },
            bottom: { style: 'thin', color: { rgb: '000000' } },
            left: { style: 'thin', color: { rgb: '000000' } },
            right: { style: 'thin', color: { rgb: '000000' } },
          },
        };
      }
    });

    // Auto width
    const columnWidths = [{ wch: 30 }, { wch: 25 }, { wch: 40 }, { wch: 40 }, { wch: 10 }];
    ws['!cols'] = columnWidths;

    XLSX.utils.book_append_sheet(wb, ws, 'software');
    XLSX.writeFile(wb, 'software.xlsx');
  };

  const onSubmit = (fieldsValue) => {
    if (fieldsValue?.factory || fieldsValue?.part) {
      setOptions(fieldsValue);
    }
    if (fieldsValue.name) {
      let data = dataSource.filter((x) => x.name.includes(fieldsValue.name));
      setDataSource(data);
    }
  };

  const handleChange = (e) => {
    if (e.target.value) {
      let data = dataSource.filter((x) => x.name.includes(e.target.value));
      setDataSource(data);
    } else {
      getData();
    }
  };

  const handleSelected = (value, key) => {
    if (key == 'part') {
      setOptions({ ...options, part: value });
    } else if (key == 'factory') {
      setOptions({ ...options, factory: value });
    }
  };

  const columns = [
    {
      title: translate('icon'),
      dataIndex: 'icon',
      key: 'hide',
      width: 50,
      render: (_, record) => {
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
    },
    {
      title: translate('publisher'),
      dataIndex: 'publisher',
    },
    {
      title: translate('samples'),
      dataIndex: 'samples',
      key: 'samples',
      render: (record) => {
        let html = [];
        record.forEach((element) => {
          html.push(
            <p key={`${uniqueId()}`} style={{ margin: '0px' }}>
              {element + '\n'}
            </p>
          );
        });
        return <>{html}</>;
      },
    },
    {
      title: translate('count'),
      dataIndex: 'count',
      key: 'count',
    },
    {
      title: translate('devices'),
      dataIndex: 'devices',
      hidden: true,
    },
  ];

  useEffect(() => {
    if (options?.factory || options?.part) {
      setLoading(true);
      request.get({ entity: 'device/software-device', options: options }).then((res) => {
        const data = res.result.map((x, i) => {
          return {
            ...x,
            key: i,
          };
        });
        setDataSource(data);
        setLoading(false);
      });
    }
  }, [options]);

  useEffect(() => {
    if (authCurrent.option.length > 0) {
      let option = {};
      authCurrent.option.forEach((element) => {
        form.setFieldValue(element.key, element.value);
        if (element.key === 'part') {
          setDisablePart(true);
          option.part = element.value;
        }
        if (element.key === 'factory') {
          setDisableFactory(true);
          option.factory = element.value;
        }
      });
      setOptions(option);
    } else {
      getData();
    }
  }, [authCurrent]);

  useEffect(() => {
    if (dataSource) {
      const totalCount = dataSource.reduce((sum, item) => sum + (item.count || 0), 0);
      setTotalDevice(totalCount);
      setTotalSortWare(dataSource.length);
    }
  }, [dataSource]);
  return (
    <>
      <Card title={translate('search')}>
        <Row gutter={[5, 5]}>
          <Form style={{ width: '100%' }} form={form} layout="inline" onFinish={onSubmit}>
            <Col className="gutter-row" span={8}>
              <Form.Item label={translate('app_name')} name="name">
                <Input placeholder={translate('app_name')} onChange={handleChange} />
              </Form.Item>
            </Col>
            <Col className="gutter-row" span={6}>
              <Form.Item label={translate('factory')} name="factory">
                <AutoCompleteAsync
                  disabled={disableFactory}
                  entity={'factory'}
                  displayLabels={['name']}
                  searchFields={'name'}
                  onChange={(value) => {
                    handleSelected(value, 'factory');
                  }}
                />
              </Form.Item>
            </Col>
            <Col className="gutter-row" span={6}>
              <Form.Item label={translate('part')} name="part">
                <AutoCompleteAsync
                  disabled={disablePart}
                  entity={'part'}
                  displayLabels={['name']}
                  searchFields={'name'}
                  onChange={(value) => {
                    handleSelected(value, 'part');
                  }}
                />
              </Form.Item>
            </Col>
            <Col className="gutter-row" span={4}>
              <div style={{ textAlign: 'right' }}>
                <Space size="small">
                  <Button
                    onClick={() => {
                      form.resetFields();
                      setOptions({});
                      onSubmit();
                    }}
                    icon={<ClearOutlined />}
                  >
                    {translate('clear')}
                  </Button>
                  <Button type="primary" htmlType="submit" icon={<SearchOutlined />}>
                    {translate('search')}
                  </Button>
                </Space>
              </div>
            </Col>
          </Form>
        </Row>
      </Card>
      <br />
      <ProTable
        loading={loading}
        columns={columns}
        search={false}
        dataSource={dataSource}
        pagination={{
          defaultPageSize: 20,
          showSizeChanger: true,
          pageSizeOptions: ['20', '50', '100'],
        }}
        toolBarRender={() => [
          // eslint-disable-next-line react/jsx-key
          <Button icon={<DownloadOutlined />}>
            {translate('number_of_installations_on_device')} - {totalDevice}
          </Button>,
          // eslint-disable-next-line react/jsx-key
          <Button icon={<WindowsOutlined />}>
            {translate('sort_ware')} - {totalSortWare}
          </Button>,
          // eslint-disable-next-line react/jsx-key
          <Button onClick={handelExportExcel}>
            <FileExcelOutlined />
            {translate('export_excel')}
          </Button>,
        ]}
        expandable={{
          expandedRowRender: (record) => (
            <>
              <List
                size="small"
                dataSource={record.devices}
                renderItem={(item) => (
                  <List.Item>
                    <Link to={`/device/read/${item.deviceId}`}>
                      {item?.hostname} - {item?.ip4} : {item?.factory} - {item?.part}
                    </Link>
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
