import { useAppContext } from '@/context/appContext';
import { Tabs, Row, Col } from 'antd';

const SettingsLayout = ({ children }) => {
  const { state: stateApp } = useAppContext();
  const { theme } = stateApp;
  return (
    <Col className="gutter-row" order={0}>
      <div
        className={'shadow  ' + (theme === 'LIGHT' ? 'whileBox' : 'blackBox')}
        style={{ minHeight: '480px' }}
      >
        <div className="pad40">{children}</div>
      </div>
    </Col>
  );
};

const TopCard = ({ pageTitle }) => {
  const { state: stateApp } = useAppContext();
  const { theme } = stateApp;
  return (
    <div
      className={'shadow  ' + (theme === 'LIGHT' ? 'whileBox' : 'blackBox')}
      style={{
        fontSize: 13,
        height: '70px',
        minHeight: 'auto',
        marginBottom: '24px',
      }}
    >
      <div className="pad20 strong" style={{ textAlign: 'center', justifyContent: 'center' }}>
        <h2 style={{ marginBottom: 0, marginTop: 0 }}>{pageTitle}</h2>
      </div>
    </div>
  );
};

const RightMenu = ({ children, pageTitle }) => {
  const { state: stateApp } = useAppContext();
  const { theme } = stateApp;
  return (
    <Col
      className="gutter-row"
      xs={{ span: 24 }}
      sm={{ span: 24 }}
      md={{ span: 7 }}
      lg={{ span: 6 }}
      order={1}
    >
      <TopCard pageTitle={pageTitle} />
      <div className={'shadow  ' + (theme === 'LIGHT' ? 'whileBox' : 'blackBox')}>
        <div className="pad25" style={{ width: '100%', paddingBottom: 0 }}>
          {children}
        </div>
      </div>
    </Col>
  );
};

export default function TabsContent({ content, pageTitle }) {
  const items = content.map((item, index) => {
    return {
      key: item.key ? item.key : index + '_' + item.label.replace(/ /g, '_'),
      label: (
        <>
          {item.icon} <span style={{ paddingRight: 30 }}>{item.label}</span>
        </>
      ),
      children: <SettingsLayout>{item.children}</SettingsLayout>,
    };
  });

  const renderTabBar = (props, DefaultTabBar) => (
    <RightMenu pageTitle={pageTitle}>
      <DefaultTabBar {...props} />
    </RightMenu>
  );

  return (
    <Row gutter={[24, 24]} className="tabContent">
      <Tabs
        style={{
          width: '100%',
        }}
        tabPosition="right"
        hideAdd={true}
        items={items}
        renderTabBar={renderTabBar}
      />
    </Row>
  );
}
