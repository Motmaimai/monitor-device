import { SettingOutlined, FileImageOutlined, MergeCellsOutlined } from '@ant-design/icons';

import TabsContent from '@/components/TabsContent/TabsContent';

import CompanyLogoSettings from './CompanyLogoSettings';
import GeneralSettings from './GeneralSettings';

import useLanguage from '@/locale/useLanguage';
import ToolClientSettings from './ToolClientSettings';

export default function Settings() {
  const translate = useLanguage();
  const content = [
    {
      label: translate('General Settings'),
      icon: <SettingOutlined />,
      children: <GeneralSettings />,
    },
    {
      label: translate('Company Logo'),
      icon: <FileImageOutlined />,
      children: <CompanyLogoSettings />,
    },
    {
      label: translate('Client Settings'),
      icon: <MergeCellsOutlined />,
      children: <ToolClientSettings />,
    },
  ];

  const pageTitle = translate('Settings');

  return <TabsContent content={content} pageTitle={pageTitle} />;
}
