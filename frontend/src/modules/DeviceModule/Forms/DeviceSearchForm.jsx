import { useState, useEffect, useRef } from 'react';
import { Form, Input, Row, Col, DatePicker, Switch } from 'antd';

import useLanguage from '@/locale/useLanguage';
import AutoCompleteAsync from '@/components/AutoCompleteAsync';
import { useSelector } from 'react-redux';
import { selectAuth } from '@/redux/auth/selectors';
const { RangePicker } = DatePicker;

export default function DeviceSearchForm() {
  const { current: authCurrent } = useSelector(selectAuth);
  const [disableFactory, setDisableFactory] = useState(false);
  const [disablePart, setDisablePart] = useState(false);
  const translate = useLanguage();

  useEffect(() => {
    if (authCurrent.option) {
      authCurrent.option.forEach((element) => {
        if (element.key === 'part') setDisablePart(true);
        if (element.key === 'factory') setDisableFactory(true);
      });
    }
  }, [authCurrent]);

  return (
    <>
      <Row gutter={[12, 0]}>
        <Col className="gutter-row" span={6}>
          <Form.Item label={translate('ip4')} name="ip4">
            <Input placeholder={translate('id_address')} />
          </Form.Item>
        </Col>
        <Col className="gutter-row" span={6}>
          <Form.Item label={translate('mac')} name="mac">
            <Input placeholder={translate('mac')} />
          </Form.Item>
        </Col>
        <Col className="gutter-row" span={6}>
          <Form.Item label={translate('hostname')} name="hostname">
            <Input placeholder={translate('hostname')} />
          </Form.Item>
        </Col>
        <Col className="gutter-row" span={6}>
          <Form.Item label={translate('factory')} name="factory">
            <AutoCompleteAsync
              disabled={disableFactory}
              entity={'factory'}
              displayLabels={['name']}
              searchFields={'name'}
            />
          </Form.Item>
        </Col>
        <Col className="gutter-row" span={6}>
          <Form.Item label={translate('part')} name="part">
            <AutoCompleteAsync
              disabled={disablePart}
              entity={'part'}
              displayLabels={['name']}
              searchFields={'name'}
            />
          </Form.Item>
        </Col>
        <Col className="gutter-row" span={6}>
          <Form.Item label={translate('is_online')} name="isOnline">
            <Switch defaultChecked={false} />
          </Form.Item>
        </Col>
        <Col className="gutter-row" span={6}>
          <Form.Item label={translate('software_infringement')} name="softwareInfringement">
            <Switch defaultChecked={false} />
          </Form.Item>
        </Col>
      </Row>
    </>
  );
}
