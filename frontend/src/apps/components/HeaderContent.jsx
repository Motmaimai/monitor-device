import { useState, useEffect } from 'react';
import { useSelector } from 'react-redux';
import { Link } from 'react-router-dom';
import { Avatar, Badge, Dropdown, Layout, Switch } from 'antd';

import { SettingOutlined, LogoutOutlined, AppstoreOutlined } from '@ant-design/icons';

import { checkImage } from '@/request';

import { selectCurrentAdmin } from '@/redux/auth/selectors';

import { useNavigate } from 'react-router-dom';

import { BASE_URL } from '@/config/serverApiConfig';

import useLanguage from '@/locale/useLanguage';
import SelectLanguage from '@/components/SelectLanguage';
import { useAppContext } from '@/context/appContext';

export default function HeaderContent() {
  const currentAdmin = useSelector(selectCurrentAdmin);
  const { appContextAction, state: stateApp } = useAppContext();
  const { theme } = appContextAction;
  const { theme: themeState } = stateApp;
  const { Header } = Layout;

  const translate = useLanguage();

  const [hasPhotoprofile, setHasPhotoprofile] = useState(false);

  const handleSwitchTheme = (checked) => {
    if (checked) {
      theme.light();
    } else {
      theme.dark();
    }
  };

  useEffect(() => {
    async function fetchData() {
      const result = await checkImage(BASE_URL + currentAdmin?.photo);
      setHasPhotoprofile(result);
    }
    fetchData();
    return () => {
      return false;
    };
  }, []);

  const srcImgProfile = hasPhotoprofile ? BASE_URL + currentAdmin?.photo : null;

  const ProfileDropdown = () => {
    const navigate = useNavigate();
    return (
      <div className="profileDropdown" onClick={() => navigate('/profile')}>
        <Avatar
          size="large"
          className="last"
          src={srcImgProfile}
          style={{ color: '#f56a00', backgroundColor: !hasPhotoprofile ? '#fde3cf' : '#f9fafc' }}
        >
          {currentAdmin?.name.charAt(0).toUpperCase()}
        </Avatar>
        <div className="profileDropdownInfo">
          <p>
            {currentAdmin?.name} {currentAdmin?.surname}
          </p>
          <p>{currentAdmin?.email}</p>
        </div>
      </div>
    );
  };

  const DropdownMenu = ({ text }) => {
    return <span style={{}}>{text}</span>;
  };

  const items = [
    {
      label: <ProfileDropdown className="headerDropDownMenu" />,
      key: 'ProfileDropdown',
    },
    {
      type: 'divider',
    },
    {
      icon: <SettingOutlined />,
      key: 'settingProfile',
      label: (
        <Link to={'/profile'}>
          <DropdownMenu text={translate('profile_settings')} />
        </Link>
      ),
    },
    {
      icon: <SettingOutlined />,
      key: 'settingApp',
      label: <Link to={'/settings'}>{translate('app_settings')}</Link>,
    },

    {
      type: 'divider',
    },

    {
      icon: <LogoutOutlined />,
      key: 'logout',
      label: <Link to={'/logout'}>{translate('logout')}</Link>,
    },
  ];
  return (
    <Header className="header-menu">
      <div className="header-left">
        <Switch
          checkedChildren={translate('light')}
          unCheckedChildren={translate('dark')}
          defaultChecked={themeState === 'LIGHT'}
          onChange={handleSwitchTheme}
        />
      </div>

      <div className="header-right">
        <SelectLanguage />
        <Avatar icon={<AppstoreOutlined />} onClick={() => {}} size="large" />
        <Dropdown
          menu={{
            items,
          }}
          trigger={['click']}
          placement="bottomRight"
          stye={{ width: '280px' }}
        >
          <Badge dot>
            <Avatar
              className="last"
              src={srcImgProfile}
              style={{
                color: '#f56a00',
                backgroundColor: !hasPhotoprofile ? '#fde3cf' : '#f9fafc',
                float: 'right',
              }}
              size="large"
            >
              {currentAdmin?.name.charAt(0).toUpperCase()}
            </Avatar>
          </Badge>
        </Dropdown>
      </div>
    </Header>
  );
}
