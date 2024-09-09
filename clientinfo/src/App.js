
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

    <Layout hasSider>
      
      <Sider
        className='sider'
        style={{
          overflow: 'auto',
          position: 'fixed',
          left: 0,
          top: 0,
          bottom: 0,

        }}
      >
        <div className="demo-logo-vertical" align="center" ><img style={{ marginBottom: '10px', marginTop: '20px' }} align="center" src='logo192.png' width={60} alt='logo' /></div>
        {selectedMenuItemKey !== null ? (
          <Menu
            className='custom-menu'
            mode="vertical"
            theme='dark'
            defaultSelectedKeys={selectedMenuItemKey}
            onSelect={(e) => handleMenuChange(e.key)}
            selectedKeys={selectedMenuItemKey}
          >
            <Menu.Item key="1">
              <span >
                <img style={{ marginBottom: '-7px' }} src='menuIcons/home.png' height={25} width={25}>
                </img>
              </span>
            </Menu.Item>

            <Menu.Item key="2">
              <span >
                <img style={{ marginBottom: '-7px' }} src='menuIcons/system-info.png' height={25} width={25}>
                </img>
              </span>
            </Menu.Item>
          </Menu>
        ) : null}
      </Sider>
      <Layout
        className="site-layout"
        style={{
          marginLeft: 65,
          // background: 'white',

        }}
      >
        {/* <Header
          style={{
            position: 'fixed',
            padding: 0,
            background: 'black',
          }}
        /> */}
        <Content
          style={{
            overflow: 'initial',
            height: '485px'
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
    </Layout>
  );
}

export default App;
