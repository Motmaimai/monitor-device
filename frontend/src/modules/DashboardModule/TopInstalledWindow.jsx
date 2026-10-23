import useLanguage from '@/locale/useLanguage';
import DistributionList from './components/DistributionList';

// Grouped by the Windows licensing service version the agent reports, i.e. the OS build.
export default function TopInstalledWindow({ source }) {
  const translate = useLanguage();
  const { data, loading, error, reload } = source;

  return (
    <DistributionList
      title={translate('windows_builds')}
      hint={translate('windows_build_hint')}
      loading={loading && !data}
      error={error}
      onRetry={reload}
      max={data?.total}
      items={(data?.list || []).map((item) => ({
        key: String(item.windowsVersion),
        name: item.windowsVersion,
        value: item.total,
      }))}
    />
  );
}
