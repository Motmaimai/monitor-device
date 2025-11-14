import { useEffect, useLayoutEffect, useState } from 'react';

import { Layout } from 'antd';

import { useAppContext } from '@/context/appContext';

import Navigation from '@/apps/components/Navigation';
import HeaderContent from '@/apps/components/HeaderContent';
import { FloatButton } from 'antd';
import { useDispatch } from 'react-redux';
import { settingsAction } from '@/redux/settings/actions';

import AppRouter from '@/router/AppRouter';

import useIsMobile from '@/hooks/useIsMobile';
import { QuestionCircleOutlined } from '@ant-design/icons';
import { ConfigProvider, theme } from 'antd';
const lightTheme = {
  algorithm: [theme.defaultAlgorithm, theme.compactAlgorithm],
  // token: {
  //   colorPrimary: '#e71515ff',
  //   colorBgBase: '#0d1117',
  //   colorTextBase: '#d9d9d9',
  //   colorBorder: '#30363d',
  // },
  components: {
    Layout: {
      headerBg: '#ffffff',
      bodyBg: '#cccccc',
      triggerBg: '#dddddd',
    },
  },
};

const darkTheme = {
  algorithm: [theme.darkAlgorithm, theme.compactAlgorithm],
  token: {
    colorPrimary: '#1890ff',
    colorSuccess: '#52c41a',
    colorWarning: '#faad14',
    colorError: '#f5222d',
    colorInfo: '#13c2c2',

    colorBgBase: '#0d1117',
    colorTextBase: '#d9d9d9',
    colorBorder: '#30363d',
    borderRadius: 8,

    fontSize: 14,
    fontFamily: "'Inter', 'Roboto', sans-serif",
  },
};
export default function ErpCrmApp() {
  const { Content } = Layout;

  const { state: stateApp } = useAppContext();
  const { isNavMenuClose, theme } = stateApp;
  const [configTheme, setConfigTheme] = useState(lightTheme);

  const isMobile = useIsMobile();

  const dispatch = useDispatch();

  useEffect(() => {
    setConfigTheme(theme === 'LIGHT' ? lightTheme : darkTheme);
  }, [theme]);

  useLayoutEffect(() => {
    dispatch(settingsAction.list({ entity: 'setting' }));
  }, []);

  return (
    <ConfigProvider theme={configTheme}>
      <Layout hasSider>
        <Navigation />

        {isMobile ? (
          <Layout style={{ marginLeft: 0 }}>
            <HeaderContent />
            <Content
              style={{
                overflow: 'initial',
                width: '100%',
                padding: '0 25px',
                maxWidth: 'none',
              }}
            >
              <AppRouter />
            </Content>
            <FloatButton.Group shape="circle">
              <FloatButton badge={{ count: 12 }} icon={<QuestionCircleOutlined />} />
            </FloatButton.Group>
          </Layout>
        ) : (
          <Layout style={{ marginLeft: isNavMenuClose ? 100 : 220 }}>
            <HeaderContent />
            <Content
              style={{
                overflow: 'initial',
                width: '100%',
                padding: '0 25px',
              }}
            >
              <AppRouter />
            </Content>
          </Layout>
        )}
      </Layout>
    </ConfigProvider>
  );
}
