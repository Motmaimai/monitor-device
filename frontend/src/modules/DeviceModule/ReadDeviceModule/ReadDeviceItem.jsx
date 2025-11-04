import { Tabs, Image, Row, Col, Card, Divider } from 'antd';
import useLanguage from '@/locale/useLanguage';
import SystemInfo from '@/components/System/SystemInfo';

export default function ReadDeviceItem({ config, selectedItem }) {
  const translate = useLanguage();
  return (
    <>
      <Row gutter={5}>
        <Col span={5}>
          <Card size="small" title={translate('username')} variant="borderless">
            {selectedItem?.info.username}
          </Card>
        </Col>
        <Col span={5}>
          <Card size="small" title={translate('server-connect')} variant="borderless">
            {selectedItem?.info.server}
          </Card>
        </Col>
        <Col span={5}>
          <Card size="small" title={translate('factory')} variant="borderless">
            {selectedItem?.info.factory.name}
          </Card>
        </Col>
        <Col span={5}>
          <Card size="small" title={translate('part')} variant="borderless">
            {selectedItem?.info.part.name}
          </Card>
        </Col>
        <Col span={4}>
          <Card size="small" title={translate('version')} variant="borderless">
            {selectedItem?.info.version}
          </Card>
        </Col>
      </Row>
      <Divider orientation="left">{translate('system-information')} </Divider>
      <SystemInfo systemInfo={selectedItem} />
    </>
  );
}
