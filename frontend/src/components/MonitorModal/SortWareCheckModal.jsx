import { useCallback, useEffect, useState } from 'react';
import { Button, Form, Input, Modal, Row, Switch } from 'antd';

import useLanguage from '@/locale/useLanguage';
import { useMonitorContext } from '@/context/monitor';
import { request } from '@/request';
import { ProTable } from '@ant-design/pro-components';
import { formatDatetime } from '@/utils/helpers';
const { TextArea } = Input;

export default function SortWareCheckModal() {
  const translate = useLanguage();
  const { state, monitorContextAction } = useMonitorContext();
  const [loading, setLoading] = useState(true);
  const { softWareModal } = state;
  const { modalSoftWare } = monitorContextAction;
  const [dataSource, setDatasource] = useState([]);
  const [columns, setColumns] = useState([]);
  const [pagination, setPagination] = useState({});

  const getDeviceInfringingList = useCallback(
    (options = {}) => {
      const data = softWareModal.action?.data;

      setLoading(true);
      console.log('data : ', softWareModal.action);

      if (data) {
        request
          .list({ entity: 'device-infringing', options: { device: data._id, ...options } })
          .then((res) => {
            if (res.success) {
              setPagination(res.pagination);
              setDatasource(res.result);

              const columns = [
                {
                  title: translate('date'),
                  dataIndex: 'created',
                  render: (text) => {
                    return formatDatetime(text);
                  },
                },
                {
                  title: translate('infringing_software'),
                  dataIndex: 'infringingSoftware',
                },
                {
                  title: translate('confirm'),
                  width: 300,
                  dataIndex: 'note',
                  render: (_, record) => {
                    return (
                      <>
                        <Form
                          key={record._id}
                          initialValues={{
                            note: record.note,
                            confirm: record.confirm,
                          }}
                          name="basic"
                          layout="vertical"
                          onFinish={(value) => {
                            onFinish(record._id, value);
                          }}
                        >
                          <Form.Item
                            label={translate('note')}
                            name="note"
                            rules={[{ required: true, message: 'Please input your username!' }]}
                          >
                            <TextArea rows={2} placeholder="Input note" />
                          </Form.Item>

                          <div
                            style={{
                              display: 'flex',
                              justifyContent: 'space-between',
                              width: '100%',
                              alignItems: 'center',
                            }}
                          >
                            <Form.Item name="confirm" style={{ marginBottom: 0 }}>
                              <Switch
                                checkedChildren={translate('checked')}
                                unCheckedChildren={translate('Not checked')}
                              />
                            </Form.Item>
                            <Button type="primary" size="small" htmlType="submit">
                              {translate('confirm')}
                            </Button>
                          </div>
                        </Form>
                      </>
                    );
                  },
                },
              ];
              setColumns(columns);
              setLoading(false);
            }
          });
      } else {
        setLoading(false);
      }
    },
    [softWareModal]
  );

  const handelDataTableLoad = useCallback((pagination) => {
    const options = { page: pagination.current || 1, items: pagination.pageSize || 10 };
    getDeviceInfringingList(options);
  }, []);

  const handleCancel = () => {
    modalSoftWare.close();
  };

  const onFinish = (id, value) => {
    request.update({ entity: 'device-infringing', id, jsonData: value });
  };

  useEffect(() => {
    getDeviceInfringingList();
  }, [softWareModal]);

  return (
    <Modal
      width={1000}
      title={translate('soft_ware_check')}
      open={softWareModal.isOpen}
      onCancel={handleCancel}
      okButtonProps={{ style: { display: 'none' } }}
      cancelButtonProps={{ style: { display: 'none' } }}
    >
      <Row gutter={[5, 5]}>
        <ProTable
          style={{
            width: '100%',
          }}
          loading={loading}
          dataSource={dataSource}
          rowKey="_id"
          pagination={{
            page: pagination?.page || 1,
            pageSize: 10,
            total: pagination?.count || 0,
            pageSizeOptions: [20, 50, 100],
            showSizeChanger: true,
          }}
          columns={columns}
          search={false}
          dateFormatter="string"
          headerTitle={translate('list_of_infringing_software')}
          toolBarRender={() => []}
          onChange={handelDataTableLoad}
        />
      </Row>
    </Modal>
  );
}
