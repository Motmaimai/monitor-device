import { useAppContext } from '@/context/appContext';
import { MonitorContextProvider } from '@/context/monitor';

import { Layout } from 'antd';

const { Content } = Layout;

export default function MonitorLayout({ children }) {
  const { state: stateApp } = useAppContext();
  const { theme } = stateApp;
  return (
    <MonitorContextProvider>
      <Content
        className={'shadow layoutPadding ' + (theme === 'LIGHT' ? 'whileBox' : 'blackBox')}
        style={{
          width: '100%',
          minHeight: '600px',
        }}
      >
        {children}
      </Content>
    </MonitorContextProvider>
  );
}
