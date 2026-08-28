import { useState, useEffect } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Button, Drawer, Layout, Menu } from 'antd';

import { useAppContext } from '@/context/appContext';

import useLanguage from '@/locale/useLanguage';
import logoIcon from '@/style/images/logo.png';
import { useNavigate } from 'react-router-dom';

import {
  SettingOutlined,
  DashboardOutlined,
  TeamOutlined,
  MenuOutlined,
  WindowsOutlined,
  ApartmentOutlined,
  ProjectOutlined,
  ProductOutlined,
  SnippetsOutlined,
  HddOutlined,
} from '@ant-design/icons';
import { useSelector } from 'react-redux';
import { selectAuth } from '@/redux/auth/selectors';

const { Sider } = Layout;

export default function Navigation() {
  return (
    <>
      <div className="sidebar-wraper">
        <Sidebar collapsible={true} />
      </div>
      <MobileSidebar />
    </>
  );
}

function Sidebar({ collapsible }) {
  let location = useLocation();

  const { current } = useSelector(selectAuth);
  const { state: stateApp, appContextAction } = useAppContext();
  const { isNavMenuClose } = stateApp;
  const { navMenu } = appContextAction;
  const [showLogoApp, setLogoApp] = useState(isNavMenuClose);
  const [currentPath, setCurrentPath] = useState(location.pathname);
  const [companyLogo, setCompanyLogo] = useState(logoIcon);

  const translate = useLanguage();
  const navigate = useNavigate();

  const trackerItems = [
    {
      key: 'device',
      icon: <ApartmentOutlined />,
      label: <Link to={'/device'}>{translate('device')}</Link>,
    },
    {
      key: 'software-device',
      icon: <WindowsOutlined />,
      label: <Link to={'/software-device'}>{translate('software-device')}</Link>,
    },
    {
      key: 'office-device',
      icon: <ProjectOutlined />,
      label: <Link to={'/office-device'}>{translate('office-device')}</Link>,
    },
    {
      key: 'windows-device',
      icon: <ProductOutlined />,
      label: <Link to={'/windows-device'}>{translate('windows-device')}</Link>,
    },
  ];

  const adminItems = [
    {
      key: 'dashboard',
      icon: <DashboardOutlined />,
      label: <Link to={'/'}>{translate('dashboard')}</Link>,
    },
    {
      key: 'device',
      icon: <ApartmentOutlined />,
      label: <Link to={'/device'}>{translate('device')}</Link>,
    },
    {
      key: 'software-device',
      icon: <WindowsOutlined />,
      label: <Link to={'/software-device'}>{translate('software-device')}</Link>,
    },
    {
      key: 'service-device',
      icon: <HddOutlined />,
      label: <Link to={'/service-device'}>{translate('service-device')}</Link>,
    },
    {
      key: 'office-device',
      icon: <ProjectOutlined />,
      label: <Link to={'/office-device'}>{translate('office-device')}</Link>,
    },
    {
      key: 'windows-device',
      icon: <ProductOutlined />,
      label: <Link to={'/windows-device'}>{translate('windows-device')}</Link>,
    },
    {
      key: 'admin',
      icon: <TeamOutlined />,
      label: <Link to={'/admin'}>{translate('admin')}</Link>,
    },
    {
      label: translate('Settings'),
      key: 'settings',
      icon: <SettingOutlined />,
      children: [
        {
          key: 'softwareCheck',
          label: <Link to={'/software-check'}>{translate('software_check')}</Link>,
        },
        {
          key: 'usbWhileList',
          label: <Link to={'/usb-while-list'}>{translate('usb_while_list')}</Link>,
        },
        {
          key: 'toolVersion',
          label: <Link to={'/tool-version'}>{translate('tool_version')}</Link>,
        },
        {
          key: 'factory',
          label: <Link to={'/factory'}>{translate('factory')}</Link>,
        },
        {
          key: 'part',
          label: <Link to={'/part'}>{translate('part')}</Link>,
        },
      ],
    },
    {
      key: 'audit-log',
      icon: <SnippetsOutlined />,
      label: <Link to={'/audit-log'}>{translate('audit-log')}</Link>,
    },
  ];

  useEffect(() => {
    if (location) if (currentPath !== location.pathname) setCurrentPath(location.pathname);
  }, [location, currentPath]);

  useEffect(() => {
    if (isNavMenuClose) {
      setLogoApp(isNavMenuClose);
    }
    const timer = setTimeout(() => {
      if (!isNavMenuClose) {
        setLogoApp(isNavMenuClose);
      }
    }, 200);
    return () => clearTimeout(timer);
  }, [isNavMenuClose]);
  const onCollapse = () => {
    navMenu.collapse();
  };

  return (
    <Sider
      collapsible={collapsible}
      collapsed={collapsible ? isNavMenuClose : collapsible}
      onCollapse={onCollapse}
      className="navigation"
      style={{
        overflow: 'auto',
        height: '100vh',
        position: 'fixed',
        left: '20px',
        top: '20px',
        bottom: '20px',
        borderRadius: '8px',
        boxShadow: '0px 0px 20px 3px rgba(150, 190, 238, 0.15)',
      }}
      theme={'light'}
    >
      <div className="logo" onClick={() => navigate('/')} style={{ cursor: 'pointer' }}>
        <img src={companyLogo} alt="Logo" style={{ width: '100%' }} />
      </div>
      <Menu
        items={current.role === 'tracker' ? trackerItems : adminItems}
        mode="inline"
        theme={'light'}
      />
    </Sider>
  );
}

function MobileSidebar() {
  const [visible, setVisible] = useState(false);
  const showDrawer = () => {
    setVisible(true);
  };
  const onClose = () => {
    setVisible(false);
  };
  return (
    <>
      <Button
        type="text"
        size="large"
        onClick={showDrawer}
        className="mobile-sidebar-btn"
        style={{ marginLeft: 25 }}
      >
        <MenuOutlined style={{ fontSize: 18 }} />
      </Button>
      <Drawer
        width={200}
        placement="left"
        closable={false}
        onClose={onClose}
        open={visible}
        rootClassName="mobile-sidebar-wraper"
      >
        <Sidebar collapsible={false} />
      </Drawer>
    </>
  );
}
