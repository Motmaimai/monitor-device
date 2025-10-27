import { MonitorContextProvider } from '@/context/monitor';

import { Layout } from 'antd';

const { Content } = Layout;

export default function MonitorLayout({ children }) {
  return (
    <MonitorContextProvider>
      <Content
        className="blackBox shadow layoutPadding"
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
