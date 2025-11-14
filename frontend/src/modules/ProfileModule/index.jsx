import { useAppContext } from '@/context/appContext';
import Profile from './components/Profile';
import ProfileLayout from '@/layout/ProfileLayout';
import { Layout } from 'antd';
import { Content } from 'antd/lib/layout/layout';

export default function ProfileModule({ config }) {
  const { state: stateApp } = useAppContext();
  const { theme } = stateApp;
  return (
    <ProfileLayout>
      <Layout className="site-layout">
        <Content
          className={'shadow   ' + (theme === 'LIGHT' ? 'whileBox' : 'blackBox')}
          style={{
            padding: '50px 40px',
            margin: '100px auto',
            width: '100%',
          }}
        >
          <Profile config={config} />
        </Content>
      </Layout>
    </ProfileLayout>
  );
}
