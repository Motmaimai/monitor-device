import useLanguage from '@/locale/useLanguage';
import DistributionList from './components/DistributionList';

export default function TopInstalledSoftware({ source }) {
  const translate = useLanguage();
  const { data, loading, error, reload } = source;

  return (
    <DistributionList
      title={translate('top_installed_software')}
      hint={translate('top_software_hint')}
      loading={loading && !data}
      error={error}
      onRetry={reload}
      max={data?.total}
      items={(data?.list || []).map((item) => ({ key: item.name, name: item.name, value: item.total }))}
    />
  );
}
