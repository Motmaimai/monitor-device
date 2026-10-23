import { useEffect, useState } from 'react';

import { Button, DatePicker, Form, Table } from 'antd';
import { ClearOutlined, SearchOutlined } from '@ant-design/icons';

import { useDispatch, useSelector } from 'react-redux';

import useLanguage from '@/locale/useLanguage';
import { selectListItems } from '@/redux/monitor/selectors';
import { monitor } from '@/redux/monitor/actions';
import { formatDateTime } from '@/utils/format';
import SystemInfo from '@/components/System/SystemInfo';
import ChangeInfo from '@/components/System/ChangeInfo';
import { Panel } from '@/components/Monitor';
const { RangePicker } = DatePicker;

const PAGE_SIZE = 20;

export default function HistoryDeviceItem({ selectedItem }) {
  const translate = useLanguage();
  const entity = 'device-history';
  const { result: listResult, isLoading } = useSelector(selectListItems);
  const { pagination, items: dataSource } = listResult;
  const [historyData, setHistoryData] = useState();
  const [options, setOptions] = useState();
  const dispatch = useDispatch();
  const [form] = Form.useForm();

  const columns = [
    {
      title: translate('update_time'),
      key: 'updated',
      dataIndex: 'updated',
      render: (text) => <span className="md-num">{formatDateTime(text)}</span>,
    },
  ];

  // device-history/list expects created=[startMs, endMs]; whole days in local time.
  const onSubmit = ({ created }) => {
    const next = { ...options, page: 1 };
    if (created?.length === 2) {
      next.created = [created[0].startOf('day').valueOf(), created[1].endOf('day').valueOf()];
    } else {
      delete next.created;
    }
    setOptions(next);
  };

  const onClear = () => {
    form.resetFields();
    const next = { ...options, page: 1 };
    delete next.created;
    setOptions(next);
  };

  const handelDataTableLoad = (nextPagination) => {
    setOptions({ ...options, page: nextPagination.current || 1, items: nextPagination.pageSize || PAGE_SIZE });
  };

  useEffect(() => {
    setHistoryData(undefined);
    setOptions({ page: 1, items: PAGE_SIZE, device: selectedItem._id });
  }, [selectedItem]);

  useEffect(() => {
    if (options) {
      dispatch(monitor.list({ entity, options }));
    }
  }, [options, dispatch]);

  return (
    <>
      <div className="md-section">
        <Panel
          title={translate('device_history')}
          hint={translate('history_hint')}
          extra={
            <Form form={form} layout="inline" onFinish={onSubmit}>
              <Form.Item name="created" style={{ marginInlineEnd: 8 }}>
                <RangePicker format="DD/MM/YYYY" />
              </Form.Item>
              <Button type="primary" htmlType="submit" icon={<SearchOutlined />} style={{ marginInlineEnd: 8 }}>
                {translate('search')}
              </Button>
              <Button onClick={onClear} icon={<ClearOutlined />}>
                {translate('clear')}
              </Button>
            </Form>
          }
          flush
        >
          <div className="md-history">
            <div className="md-history__list">
              <Table
                className="md-table"
                size="small"
                columns={columns}
                dataSource={dataSource}
                rowKey={(record) => record._id || record.updated}
                loading={isLoading}
                pagination={{ ...pagination, simple: true, pageSize: options?.items || PAGE_SIZE }}
                onChange={handelDataTableLoad}
                rowClassName={(record) =>
                  historyData && (record._id || record.updated) === (historyData._id || historyData.updated)
                    ? 'ant-table-row-selected'
                    : ''
                }
                onRow={(record) => ({
                  onClick: () => setHistoryData(record),
                  style: { cursor: 'pointer' },
                })}
              />
            </div>
            <div className="md-history__detail">
              {historyData ? (
                <>
                  <div className="md-panel__hint" style={{ marginBottom: 8 }}>
                    {translate('snapshot_of')} {formatDateTime(historyData.updated)}
                  </div>
                  <SystemInfo systemInfo={historyData} position="top" />
                </>
              ) : (
                <div className="md-state">{translate('select_snapshot')}</div>
              )}
            </div>
          </div>
        </Panel>
      </div>

      <Panel title={translate('change_info')} hint={translate('change_info_hint')}>
        <ChangeInfo device={selectedItem._id} />
      </Panel>
    </>
  );
}
