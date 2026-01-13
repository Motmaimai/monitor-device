import React, { useEffect, useState } from 'react';
import { Card, Tag, List, Space, Typography, Progress } from 'antd';
import { FileExcelOutlined } from '@ant-design/icons';
import useLanguage from '@/locale/useLanguage';
const { Text } = Typography;

export default function TopInstalledOffice({ data }) {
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
          renderItem={(item) => (
            <List.Item>
              <Space direction="vertical" style={{ width: '100%' }} size={4}>
                <Space
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                  }}
                >
                  <Text strong>
                    <span>
                      <FileExcelOutlined style={{ marginRight: 8 }} />
                      {item.officeName}
                      {/KMS/i.test(item.officeName) && (
                        <Tag color="red" style={{ marginLeft: 8 }}>
                          KMS
                        </Tag>
                      )}
                    </span>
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
