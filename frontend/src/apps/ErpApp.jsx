import { useEffect, useLayoutEffect, useState } from 'react';

import { Layout } from 'antd';

import { useAppContext } from '@/context/appContext';

import Navigation, { SIDER_WIDTH, SIDER_COLLAPSED_WIDTH } from '@/apps/components/Navigation';
import HeaderContent from '@/apps/components/HeaderContent';
import { useDispatch } from 'react-redux';
import { settingsAction } from '@/redux/settings/actions';

import AppRouter from '@/router/AppRouter';

import useIsMobile from '@/hooks/useIsMobile';
import { ConfigProvider } from 'antd';
import { applyCssTokens, getAntdTheme } from '@/style/theme';

export default function ErpCrmApp() {
  const { Content } = Layout;

  const { state: stateApp } = useAppContext();
  const { isNavMenuClose, theme } = stateApp;
  const [configTheme, setConfigTheme] = useState(() => getAntdTheme(theme));

  const isMobile = useIsMobile();

  const dispatch = useDispatch();

  useEffect(() => {
    setConfigTheme(getAntdTheme(theme));
    applyCssTokens(theme);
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
            <Content className="md-shell-content">
              <AppRouter />
            </Content>
          </Layout>
        ) : (
          <Layout style={{ marginLeft: isNavMenuClose ? SIDER_COLLAPSED_WIDTH : SIDER_WIDTH }}>
            <HeaderContent />
            <Content className="md-shell-content">
              <AppRouter />
            </Content>
          </Layout>
        )}
      </Layout>
    </ConfigProvider>
  );
}
