import { useEffect, useState } from 'react';
import { Button, Col, Form, Input, Modal, Row, Space, Switch, Tag } from 'antd';

import useLanguage from '@/locale/useLanguage';
import { useMonitorContext } from '@/context/monitor';
import { request } from '@/request';
import { ProTable } from '@ant-design/pro-components';
const { TextArea } = Input;

export default function SortWareCheckModal() {
  const translate = useLanguage();
  const { state, monitorContextAction } = useMonitorContext();
  const [loading, setLoading] = useState(true);
  const { softWareModal } = state;
  const { modalSoftWare } = monitorContextAction;
  const [dataSource, setDatasource] = useState([]);
  const [columns, setColumns] = useState([]);

  useEffect(() => {
    setLoading(true);
    const data = softWareModal.action?.data;

    if (data) {
      const options = {
        device: data._id,
        items: 100,
      };
      request.get({ entity: 'device-infringing/list', options }).then((res) => {
        if (res.success) {
          setDatasource(res.result);
          setLoading(false);

          const columns = [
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
                          Submit
                        </Button>
                      </div>
                    </Form>
                  </>
                );
              },
            },
          ];
          setColumns(columns);
        }
      });
    }
  }, [softWareModal]);

  const handleOk = () => {
    modalSoftWare.close();
  };
  const handleCancel = () => {
    modalSoftWare.close();
  };

  const onFinish = (id, value) => {
    request.update({ entity: 'device-infringing', id, jsonData: value });
  };

  return (
    <Modal
      width={1000}
      title={translate('soft_ware_check')}
      open={softWareModal.isOpen}
      onOk={handleOk}
      onCancel={handleCancel}
    >
      <Row gutter={[5, 5]}>
        <ProTable
          style={{
            width: '100%',
          }}
          loading={loading}
          dataSource={dataSource}
          rowKey="key"
          pagination={{
            showQuickJumper: true,
          }}
          columns={columns}
          search={false}
          dateFormatter="string"
          headerTitle={translate('list_of_infringing_software')}
          toolBarRender={() => []}
        />
      </Row>
    </Modal>
  );
}
