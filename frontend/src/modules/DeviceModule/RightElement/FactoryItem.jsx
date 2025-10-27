import { useState, useEffect, useRef } from 'react';
import { Form, Input, Row, Col, DatePicker, Collapse, Tree } from 'antd';

import useLanguage from '@/locale/useLanguage';
import { useDispatch, useSelector } from 'react-redux';
import { selectListAllItem } from '@/redux/monitor/selectors';
import { monitor } from '@/redux/monitor/actions';
import { request } from '@/request';

export default function FactoryItem() {
  const translate = useLanguage();
  const dispatch = useDispatch();
  const [showIcon, setShowIcon] = useState(false);
  const { result } = useSelector(selectListAllItem);
  const [treeData, setTreeData] = useState([]);

  const updateTreeData = (list, key, children) =>
    list.map((node) => {
      if (node.key === key) {
        return {
          ...node,
          children,
        };
      }
      if (node.children) {
        return {
          ...node,
          children: updateTreeData(node.children, key, children),
        };
      }
      return node;
    });

  const onLoadData = ({ key, children }) =>
    new Promise((resolve) => {
      if (children) {
        resolve();
        return;
      }
      setTimeout(() => {
        let url = `part/list/?page=1&items=100&factory=${key}`;
        request.get({ entity: url }).then((response) => {
          let items = response.result.map((res) => {
            return { title: res.name, key: res._id, isLeaf: true, type: 'part' };
          });
          setTreeData((origin) => updateTreeData(origin, key, items));
        });

        resolve();
      }, 1000);
    });

  const onSelectItem = (key, e) => {
    let type = e.node.type;
    let options;
    if (type == 'factory') {
      options = { page: 1, items: 10, factory: key };
    } else {
      options = { page: 1, items: 10, part: key };
    }
    dispatch(monitor.list({ entity: 'device', options }));
  };

  useEffect(() => {
    const items = result?.items.map((res) => {
      return {
        key: res._id,
        title: res.name,
        type: 'factory',
      };
    });
    setTreeData(items);
  }, [result]);

  useEffect(() => {
    dispatch(monitor.listAll({ entity: 'factory' }));
  }, []);

  return (
    <div className="device-factory-tree">
      <Tree
        loadData={onLoadData}
        showIcon={showIcon}
        showLine={true}
        treeData={treeData}
        onSelect={onSelectItem}
      />
    </div>
  );
}
