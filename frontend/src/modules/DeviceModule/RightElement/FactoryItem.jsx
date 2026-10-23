import { useMemo } from 'react';
import { Tree } from 'antd';
import { useSearchParams } from 'react-router-dom';

import useLanguage from '@/locale/useLanguage';

const ALL = '__all__';

// Factory → part tree; selecting a node filters the device table through the URL.
export default function FactoryItem({ data }) {
  const [searchParams, setSearchParams] = useSearchParams();
  const translate = useLanguage();

  const treeData = useMemo(
    () => [
      { title: translate('all_devices'), key: ALL, type: 'all' },
      ...(data || []).map((factory) => ({
        title: `${factory.factory} (${factory.count})`,
        key: String(factory.id),
        type: 'factory',
        children: (factory.child || []).map((part) => ({
          title: `${part.part} (${part.count})`,
          key: `${factory.id}-${part.id}`,
          type: 'part',
        })),
      })),
    ],
    [data, translate]
  );

  const factory = searchParams.get('factory');
  const part = searchParams.get('part');
  const selectedKey = factory && part ? `${factory}-${part}` : factory || ALL;

  const onSelectItem = (keys, e) => {
    const items = searchParams.get('items');
    const keep = items ? { items } : {};
    const { type, key } = e.node;
    if (type === 'all') {
      setSearchParams(keep);
    } else if (type === 'factory') {
      setSearchParams({ ...keep, factory: key });
    } else {
      const [factoryId, partId] = key.split('-');
      setSearchParams({ ...keep, factory: factoryId, part: partId });
    }
  };

  return (
    <Tree
      defaultExpandAll
      blockNode
      showLine
      selectedKeys={[selectedKey]}
      onSelect={onSelectItem}
      treeData={treeData}
    />
  );
}
