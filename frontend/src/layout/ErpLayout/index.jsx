import { useAppContext } from '@/context/appContext';
import { ErpContextProvider } from '@/context/erp';

import { Layout } from 'antd';

const { Content } = Layout;

export default function ErpLayout({ children }) {
  const { state: stateApp } = useAppContext();
  const { theme } = stateApp;
  return (
    <ErpContextProvider>
      <Content
        className={'shadow layoutPadding  ' + (theme === 'LIGHT' ? 'whileBox' : 'blackBox')}
        style={{
          width: '100%',
          minHeight: '600px',
        }}
      >
        {children}
      </Content>
    </ErpContextProvider>
  );
}
