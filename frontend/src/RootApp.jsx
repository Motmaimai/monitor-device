import './style/app.css';

import { Suspense, lazy } from 'react';
import { BrowserRouter } from 'react-router-dom';
import { Provider } from 'react-redux';
import store from '@/redux/store';
import PageLoader from '@/components/PageLoader';
import { ConfigProvider, theme } from 'antd';

const IdurarOs = lazy(() => import('./apps/IdurarOs'));

export default function RoutApp() {
  return (
    <BrowserRouter>
      <ConfigProvider
        theme={{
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
          components: {
            Layout: {
              headerBg: '#161b22',
              bodyBg: '#0d1117',
              triggerBg: '#1890ff',
            },
            Menu: {
              colorBgContainer: '#0d1117',
              itemActiveBg: '#1890ff33',
              itemSelectedColor: '#1890ff',
              itemColor: '#d9d9d9',
            },
            Card: {
              colorBgContainer: '#161b22',
              boxShadow: '0 2px 8px rgba(0, 0, 0, 0.3), 0 0 0 1px rgba(255, 255, 255, 0.05)',
            },
            Tree: {
              directoryNodeSelectedBg: 'transparent',
              nodeSelectedBg: '#161b22',
              indentSize: 12,
              titleHeight: 30,
            },
          },
        }}
      >
        <Provider store={store}>
          <Suspense fallback={<PageLoader />}>
            <IdurarOs />
          </Suspense>
        </Provider>
      </ConfigProvider>
    </BrowserRouter>
  );
}
