import { MonitorContextProvider } from '@/context/monitor';

import { Layout } from 'antd';

const { Content } = Layout;

export default function MonitorLayout({ children }) {
  return (
    <MonitorContextProvider>
      <Content className="md-layout-panel">
        {children}
      </Content>
    </MonitorContextProvider>
  );
}
