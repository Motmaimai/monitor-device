import React, { useEffect, useState } from 'react';
import { Card, Progress, List, Space, Typography } from 'antd';
import useLanguage from '@/locale/useLanguage';

const { Text } = Typography;

export default function TopInstalledWindow({ data }) {
  const maxValue = data.total || 0;
  const translate = useLanguage();

  return (
    <>
      <Card
        title={translate('top_installed_software')}
        style={{
          borderRadius: 8,
          boxShadow: '0 2px 8px rgba(0,0,0,0.06)',
        }}
      >
        <List
          size="small"
          dataSource={data.list}
          itemLayout="horizontal"
          renderItem={(item, index) => (
            <List.Item>
              <Space direction="vertical" style={{ width: '100%' }} size={4}>
                <Space
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                  }}
                >
                  <Text strong>
                    {index + 1}. {item.windowsVersion}
                  </Text>
                  <Text type="secondary">{item.total} devices</Text>
                </Space>

                <Progress percent={Math.round((item.total / maxValue) * 100)} showInfo={false} />
              </Space>
            </List.Item>
          )}
        />
      </Card>
    </>
  );
}
