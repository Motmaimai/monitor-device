import { Tabs, Image, Row, Col, Card, Divider } from 'antd';
import useLanguage from '@/locale/useLanguage';
import SystemInfo from '@/components/System/SystemInfo';
import { useEffect, useState } from 'react';

export default function ReadDeviceItem({ config, selectedItem }) {
  const [network, setNetwork] = useState({});

  useEffect(() => {
    if (selectedItem) {
      const data = selectedItem.networkInterfaces.find((x) => {
        return x.default;
      });

      setNetwork(data);
    }
  }, [selectedItem]);

  const translate = useLanguage();
  return (
    <>
      <Row gutter={5}>
        <Col span={3}>
          <Card size="small" title={translate('ip4')} variant="borderless">
            {network.ip4}
          </Card>
        </Col>
        <Col span={3}>
          <Card size="small" title={translate('mac')} variant="borderless">
            {network?.mac?.toUpperCase()}
          </Card>
        </Col>
        <Col span={3}>
          <Card size="small" title={translate('username')} variant="borderless">
            {selectedItem?.info?.username}
          </Card>
        </Col>
        <Col span={3}>
          <Card size="small" title={translate('server-connect')} variant="borderless">
            {selectedItem?.info?.server}
          </Card>
        </Col>
        <Col span={3}>
          <Card size="small" title={translate('factory')} variant="borderless">
            {selectedItem?.info?.factory?.name}
          </Card>
        </Col>
        <Col span={3}>
          <Card size="small" title={translate('part')} variant="borderless">
            {selectedItem?.info?.part?.name}
          </Card>
        </Col>
        <Col span={4}>
          <Card size="small" title={translate('version')} variant="borderless">
            {selectedItem?.info?.version}
          </Card>
        </Col>
      </Row>
      <Divider orientation="left">{translate('system-information')} </Divider>
      <SystemInfo systemInfo={selectedItem} />
    </>
  );
}
