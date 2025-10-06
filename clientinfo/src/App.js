
import './App.css';
import { Layout, Menu } from 'antd';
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
        Monitor - System Information Viewer {new Date().getFullYear()} Made With ❤ By IT Team
      </Footer>
    </Layout>
  );
}

export default App;
