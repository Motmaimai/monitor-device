
import './App.css';
import { ConfigProvider, Layout, Menu, theme } from 'antd';
import { useEffect, useState } from 'react';
import Home from './Components/Home/Home';
import Config from './Components/Config/Config';
const { Footer, Sider, Content } = Layout;
const { ipcRenderer } = window.require('electron');
function App() {
  const [selectedMenuItemKey, setSelectedMenuItemKey] = useState('1');
  const handleMenuChange = (selectedKey) => {
    setSelectedMenuItemKey(selectedKey);
  };

  useEffect(() => {
    ipcRenderer.send('async-operation-complete');
  }, []);

  return (
    <Layout
      className="site-layout"
    >
        <ConfigProvider 
          theme={{
          algorithm: [theme.darkAlgorithm, theme.compactAlgorithm], 
          token: {
            colorPrimary: "#1890ff",
            colorSuccess: "#52c41a",
            colorWarning: "#faad14",
            colorError: "#f5222d",
            colorInfo: "#13c2c2",

            colorBgBase: "#0d1117",
            colorTextBase: "#d9d9d9",
            colorBorder: "#30363d",
            borderRadius: 0,

            fontSize: 14,
            fontFamily: "'Inter', 'Roboto', sans-serif",

          },
          components: {
            Layout: {
              colorBgHeader: "#161b22",
              colorBgBody: "#0d1117",
              colorBgTrigger: "#1890ff",
            },
            Menu: {
              colorBgContainer: "#0d1117",
              colorItemBgActive: "#1890ff33",
              colorItemTextSelected: "#1890ff",
              colorItemText: "#d9d9d9",
            },
            Card: {
              colorBgContainer: "#161b22",
              boxShadow:
                "0 2px 8px rgba(0, 0, 0, 0.3), 0 0 0 1px rgba(255, 255, 255, 0.05)",
            },
            Button: {
              colorPrimary: "#0d1117",
              colorPrimaryHover: "#30363d",
              colorPrimaryActive: "#30363d",
              borderRadius: 5
            },
          },
        }}
        >
        <Content
          style={{
            overflow: 'initial',
          }}
        ><div >
            {selectedMenuItemKey === '1' ?
              <Home />
              :
              selectedMenuItemKey === '2' ?
                <Config />
                :
                null}
          </div>
        </Content>
        <Footer
          className='footer'
          style={{
            textAlign: 'center',
          }}
        >
          Monitor - IT Team Tracking Tool Viewer {new Date().getFullYear()} Made With ❤ By IT Team
        </Footer>

      </ConfigProvider>
    </Layout>
  );
}

export default App;
