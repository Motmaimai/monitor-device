import React from 'react';
import { Tag, Space, Card } from 'antd';
import {
  ApiOutlined,
  CheckCircleOutlined,
  CloseCircleOutlined,
  DisconnectOutlined,
  WindowsOutlined,
} from '@ant-design/icons';
import useLanguage from '@/locale/useLanguage';
import './style.css';

export default function AdditionalNote() {
  const translate = useLanguage();
  return (
    <Card
      size="small"
      title={translate('additional_note')}
      style={{ marginRight: 10, marginTop: 10 }}
    >
      <Space wrap>
        <div>
          <Tag color="green">
            <WindowsOutlined />
          </Tag>
          {translate('no_change_window')}
        </div>
        <div>
          <Tag color="red">
            <WindowsOutlined />
          </Tag>
          {translate('change_window')}
        </div>
        <div>
          <Tag color="green">
            <ApiOutlined />
          </Tag>
          {translate('online')}
        </div>
        <div>
          <Tag color="red">
            <DisconnectOutlined />
          </Tag>
          {translate('offline')}
        </div>
        <div>
          <Tag color="green">
            <CheckCircleOutlined />
          </Tag>
          {translate('no_violate')}
        </div>
        <div>
          <Tag color="red">
            <CloseCircleOutlined />
          </Tag>
          {translate('violate')}
        </div>
      </Space>
    </Card>
  );
}
