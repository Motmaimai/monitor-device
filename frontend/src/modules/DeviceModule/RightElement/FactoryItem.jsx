import { useState, useEffect, useRef } from 'react';
import { Tree } from 'antd';

import useLanguage from '@/locale/useLanguage';
import { useDispatch } from 'react-redux';
import { CarryOutOutlined } from '@ant-design/icons';
import { useMonitorContext } from '@/context/monitor';

export default function FactoryItem({ data }) {
  const { monitorContextAction } = useMonitorContext();
  const { optionSearch } = monitorContextAction;

  const translate = useLanguage();
  const dispatch = useDispatch();
  const [showIcon, setShowIcon] = useState(false);
  const [treeData, setTreeData] = useState([]);

  const onSelectItem = (key, e) => {
    let type = e.node.type;

    let options;
    if (type == 'factory') {
      options = { page: 1, items: 10, factory: key[0] };
    } else {
      let array = key[0].split('-');
      options = { page: 1, items: 10, factory: array[0], part: array[1] };
    }
    optionSearch.set(options);
  };

  useEffect(() => {
    if (Array.isArray(data)) {
      let array = [];
      data.forEach((element) => {
        let item = {
          title: `${element.factory} - (${element.count})`,
          key: element.id,
          type: 'factory',
          icon: <CarryOutOutlined />,
          children: [],
        };

        if (Array.isArray(element.child)) {
          element.child.forEach((e) => {
            item.children.push({
              title: `${e.part} - (${e.count})`,
              key: `${element.id}-${e.id}`,
              type: 'part',
            });
          });
        }
        array.push(item);
      });
      setTreeData(array);
    }
  }, [data]);

  return (
    <div className="device-factory-tree">
      <Tree
        defaultExpandAll
        showLine={true}
        showIcon={showIcon}
        onSelect={onSelectItem}
        treeData={treeData}
      />
    </div>
  );
}
