import { MonitorContextProvider } from '@/context/monitor';

import { Layout } from 'antd';

const { Content } = Layout;

export default function MonitorLayout({ children }) {
  return (
    <MonitorContextProvider>
      <Content
        className="whiteBox shadow layoutPadding"
        style={{
          margin: '30px auto',
          width: '100%',
          maxWidth: '1500px',
          minHeight: '600px',
        }}
      >
        {children}
      </Content>
    </MonitorContextProvider>
  );
}
