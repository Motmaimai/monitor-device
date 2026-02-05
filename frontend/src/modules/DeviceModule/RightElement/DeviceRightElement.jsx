import { useState, useEffect, useRef } from 'react';

import useLanguage from '@/locale/useLanguage';
import FactoryItem from './FactoryItem';
import { BankOutlined } from '@ant-design/icons';
import { request } from '@/request';
import AdditionalNote from './AdditionalNote';

export default function DeviceRightElement() {
  const translate = useLanguage();
  const [total, setTotal] = useState(0);
  const [reportData, setReportData] = useState({});

  const getReportData = async () => {
    await request.get({ entity: 'device/summary-report' }).then((result) => {
      if (result.success) {
        setReportData(result.result);
      }
    });
  };

  useEffect(() => {
    if (Array.isArray(reportData)) {
      setTotal(reportData.reduce((sum, item) => sum + (item.count || 0), 0));
    }
  }, [reportData]);

  useEffect(() => {
    getReportData();
  }, []);

  return (
    <div className="device-right-element">
      <h3 className="device-right-title">
        <BankOutlined /> {translate('factory')} ({total})
      </h3>
      <FactoryItem data={reportData} />
      <AdditionalNote />
    </div>
  );
}
