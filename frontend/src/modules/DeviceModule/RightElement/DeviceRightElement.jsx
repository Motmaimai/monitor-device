import { useState, useEffect, useRef } from 'react';
import { Form, Input, Row, Col, DatePicker } from 'antd';

import useLanguage from '@/locale/useLanguage';
import FactoryItem from './FactoryItem';
import { BankOutlined } from '@ant-design/icons';

export default function DeviceRightElement() {
  const translate = useLanguage();

  return (
    <div className="device-right-element">
      <h3 className="device-right-title">
        <BankOutlined /> {translate('factory')}
      </h3>
      <FactoryItem />
    </div>
  );
}
