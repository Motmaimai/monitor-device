import { useEffect, useState } from 'react';
import { Col, Collapse, Row } from 'antd';

import { generate as uniqueId } from 'shortid';
import useLanguage from '@/locale/useLanguage';
import { request } from '@/request';
import InfoCardItem from './InfoCardItem';
import CpuCardItem from './CpuCardItem';
import MemoryCardItem from './MemoryCardItem';
import { SwapOutlined } from '@ant-design/icons';
import { formatDatetime } from '@/utils/helpers';
import ProgramCardItem from './ProgramCardItem';
import OsInfoCardItem from './OsInfoCardItem';
import DiskLayoutCardItem from './DiskLayoutCardItem';
import NetworkInterfacesCardItem from './NetworkInterfacesCardItem';

export default function ChangeInfo({ device }) {
  const translate = useLanguage();
  const [items, setItems] = useState([]);

  useEffect(() => {
    if (device != undefined) {
      let url = `device-history/check-change-detail/${device}`;
      request.get({ entity: url }).then((response) => {
        const result = Array.isArray(response?.result) ? response.result : [];
        let items = [];
        result.forEach((element, index) => {
          let key = Object.keys(element.diff || {});
          let itemsNest = [];
          key.forEach((k, i) => {
            itemsNest.push({
              key: `${k}-${i}-${uniqueId()}`,
              label: `${k}`,
              children: (
                <>
                  <OldNewHtml type={k} data={element.diff[k]} />
                </>
              ),
            });
          });

          items.push({
            key: index,
            label: `${formatDatetime(element.first)} - ${formatDatetime(element.last)}`,
            children: (
              <Collapse
                style={{
                  background: 'none',
                }}
                bordered={false}
                items={itemsNest}
              />
            ),
          });
        });
        setItems(items);
      });
    }
  }, [device]);

  if (!items.length) return <div className="md-state">{translate('no_changes_detected')}</div>;

  return (
    <Collapse
      style={{
        background: 'none',
      }}
      bordered={false}
      items={items}
    />
  );
}

function OldNewHtml({ type, data }) {
  const translate = useLanguage();
  const [oldHtml, setOldHtml] = useState([]);
  const [newHtml, setNewHtml] = useState([]);

  useEffect(() => {
    if (type == 'info') {
      setOldHtml(<InfoCardItem data={data.old} />);
      setNewHtml(<InfoCardItem data={data.new} />);
    }
    if (type == 'cpu') {
      setOldHtml(<CpuCardItem data={data.old} />);
      setNewHtml(<CpuCardItem data={data.new} />);
    }
    if (type == 'mem') {
      setOldHtml(<MemoryCardItem data={data.old} />);
      setNewHtml(<MemoryCardItem data={data.new} />);
    }
    if (type == 'program') {
      setOldHtml(<ProgramCardItem data={data.old} />);
      setNewHtml(<ProgramCardItem data={data.new} />);
    }
    if (type == 'osInfo') {
      setOldHtml(<OsInfoCardItem data={data.old} />);
      setNewHtml(<OsInfoCardItem data={data.new} />);
    }
    if (type == 'diskLayout') {
      setOldHtml(<DiskLayoutCardItem data={data.old} />);
      setNewHtml(<DiskLayoutCardItem data={data.new} />);
    }
    if (type == 'networkInterfaces') {
      setOldHtml(<NetworkInterfacesCardItem data={data.old} />);
      setNewHtml(<NetworkInterfacesCardItem data={data.new} />);
    }
  }, [type, data]);

  return (
    <Row gutter={5}>
      <Col span={11}>
        <h3>{translate('old')}</h3>
        {oldHtml}
      </Col>
      <Col
        span={2}
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
        }}
      >
        <SwapOutlined
          style={{
            width: '100%',
            fontSize: '30px',
            display: 'block',
            margin: '0 auto',
          }}
        />
      </Col>
      <Col span={11}>
        <h3>{translate('new')}</h3>
        {newHtml}
      </Col>
    </Row>
  );
}
