import React, { useEffect, useRef, useState } from 'react';

import { Button, Card, DatePicker, Divider, Flex, Form, Tabs } from 'antd';

import { useDispatch, useSelector } from 'react-redux';

import useLanguage from '@/locale/useLanguage';
import { ProCard, ProTable } from '@ant-design/pro-components';
import { generate as uniqueId } from 'shortid';
import { selectListItems } from '@/redux/monitor/selectors';
import { monitor } from '@/redux/monitor/actions';
import { formatDatetime } from '@/utils/helpers';
import SystemInfo from '@/components/System/SystemInfo';
import ChangeInfo from '@/components/System/ChangeInfo';
const { RangePicker } = DatePicker;

export default function HistoryDeviceItem({ selectedItem }) {
  const translate = useLanguage();
  const entity = 'device-history';
  const { result: listResult, isLoading: listIsLoading } = useSelector(selectListItems);
  const { pagination, items: dataSource } = listResult;
  const [historyData, setHistoryData] = useState();
  const [options, setOptions] = useState();
  const dispatch = useDispatch();

  const columns = [
    {
      title: translate('update_time'),
      key: 'updated',
      dataIndex: 'updated',
      render: (text) => {
        return formatDatetime(text);
      },
    },
  ];

  const onSubmit = (value) => {
    const option = { ...options, ...value };
    setOptions(option);
  };

  const handelDataTableLoad = (pagination) => {
    const option = { ...options, page: pagination.current || 1, items: pagination.pageSize || 10 };
    setOptions(option);
  };

  useEffect(() => {
    const option = {
      page: pagination.current || 1,
      items: pagination.pageSize || 10,
      device: selectedItem._id,
    };
    setOptions(option);
  }, [selectedItem]);

  useEffect(() => {
    if (options) {
      dispatch(monitor.list({ entity, options }));
    }
  }, [options]);

  return (
    <Card
      title={translate('device_history')}
      bordered={false}
      style={{ width: '100%', margin: '10px 0px 10px 0px' }}
    >
      <Form layout="inline" onFinish={onSubmit}>
        <Form.Item
          label={translate('date')}
          name="created"
          rules={[
            {
              required: true,
              message: 'Please input!',
            },
          ]}
        >
          <RangePicker />
        </Form.Item>
        <Button type="primary" htmlType="submit">
          {translate('search')}
        </Button>
      </Form>
      <Divider>{translate('information')}</Divider>
      <ProCard split="vertical">
        <ProCard title={translate('date_history')} colSpan="300px" ghost>
          <ProTable
            columns={columns}
            dataSource={dataSource}
            rowKey="updated"
            options={false}
            pagination={pagination}
            onChange={handelDataTableLoad}
            search={false}
            onRow={(record) => {
              return {
                onClick: () => {
                  setHistoryData(record);
                },
              };
            }}
          />
        </ProCard>
        <ProCard
          title={`${translate('history')}  ${
            historyData != null ? formatDatetime(historyData.updated) : ''
          }`}
        >
          <DetailList selectedItem={historyData} />
        </ProCard>
      </ProCard>
      <Divider orientation="left" plain>
        {translate('change_info')}
      </Divider>
      <ChangeInfo device={selectedItem._id} />
    </Card>
  );
}

const DetailList = ({ selectedItem }) => {
  const translate = useLanguage();
  return (
    <>
      <SystemInfo systemInfo={selectedItem} />
    </>
  );
};
